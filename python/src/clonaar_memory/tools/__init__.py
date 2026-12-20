"""Memory tools for AI assistants, worded against tool-calling evals on real models.

The same tools as the TypeScript package ``@clonaar/tools``: ``save_memories``,
``recall_my_memories``, ``ask_about_people``, ``list_people`` and ``list_my_memories``, with the
same words for the model, the same input checks and the same results.

    from clonaar_memory.filter import Filter, AnthropicModel
    from clonaar_memory.tools import InMemoryStore, memory_tools

    store = InMemoryStore()  # or SqliteStore("memories.db"), or your own database
    store.add_person("sam", "Sam")
    store.share("sam", "ravi")
    tools = memory_tools("Acme", store=store, filter=Filter(AnthropicModel("claude-haiku-5-5")))

    response = client.messages.create(
        model="claude-sonnet-5-5",
        max_tokens=1024,
        system=tools.instructions,
        tools=tools.anthropic(),
        messages=messages,
    )
    # for each tool_use block:
    result = tools.call(block.name, block.input, "ravi")  # who is asking: from your own sign-in

Without a store, ``memory_tools`` gives only what the model reads (``offer`` picks the tools), for
an app that runs the tools itself.
"""

from __future__ import annotations

import asyncio
import copy
import inspect
import json
import logging
from collections.abc import Sequence
from dataclasses import dataclass, field
from datetime import datetime
from importlib.resources import files
from typing import Any, Literal, TypeAlias

from ._rules import timestamp
from ._stores import InMemoryStore, Snapshot, SqliteStore
from ._types import (
    FactToSave,
    FoundPerson,
    MemoryStore,
    NotAvailable,
    OwnFact,
    Person,
    PersonLookup,
    Placement,
    SaveOutcome,
    Unchecked,
)
from ._validate import validate

_DATA: dict[str, Any] = json.loads(
    files(__package__ or "clonaar_memory.tools").joinpath("texts.json").read_text("utf-8")
)
_log = logging.getLogger("clonaar_memory.tools")

ToolKey: TypeAlias = Literal["save", "recall", "ask", "listPeople", "listMemories"]

TOOL_NAMES: dict[str, str] = dict(_DATA["names"])
"""Each tool's name as the model sees it, by key."""

LIMITS: dict[str, int] = dict(_DATA["limits"])

DEFAULT_MAX_PEOPLE = 6
DEFAULT_MAX_FACTS = 5

_ORDER: tuple[ToolKey, ...] = ("save", "recall", "ask", "listPeople", "listMemories")
_TITLES: dict[str, str] = {
    "save": "Save memories",
    "recall": "Recall my memories",
    "ask": "Ask about people",
    "listPeople": "List people",
    "listMemories": "List my memories",
}
_METHODS: dict[ToolKey, str] = {
    "save": "save",
    "recall": "recall",
    "ask": "find_people",
    "listPeople": "list_people",
    "listMemories": "list_memories",
}


def _fill(text: str, app_name: str, max_people: int) -> str:
    return text.replace("{app}", app_name).replace("{max_people}", str(max_people))


def answering_rules(name: str) -> str:
    """How to answer from what ``name`` shared. Sent with every answer about them."""
    text: str = _DATA["answering_rules"]
    return text.replace("{name}", name)


_EARLIER_FACTS = 100
"""How many of the user's newest facts a new one is compared with, in one model request."""


async def _resolve(value: Any) -> Any:
    return await value if inspect.isawaitable(value) else value


@dataclass(frozen=True)
class ToolDefinition:
    """A tool as every provider describes it."""

    name: str
    title: str
    description: str
    input_schema: dict[str, Any]
    read_only: bool


@dataclass(frozen=True)
class ToolResult:
    """What a tool returned. ``value`` is plain JSON: send it back as the tool's result."""

    is_error: bool
    value: dict[str, Any]


@dataclass(frozen=True)
class MemoryTools:
    """The tools you offer, the instructions that go with them, and (with a store) a way to run
    them."""

    instructions: str
    definitions: tuple[ToolDefinition, ...]
    store: Any = field(default=None, repr=False, compare=False)
    filter: Any = field(default=None, repr=False, compare=False)
    app_name: str = field(default="", repr=False, compare=False)
    max_facts: int = field(default=DEFAULT_MAX_FACTS, repr=False, compare=False)

    def anthropic(self) -> list[dict[str, Any]]:
        """``tools`` for the Anthropic Messages API."""
        return [
            {"name": t.name, "description": t.description, "input_schema": t.input_schema}
            for t in self.definitions
        ]

    def openai(self) -> list[dict[str, Any]]:
        """``tools`` for OpenAI Chat Completions."""
        return [
            {
                "type": "function",
                "function": {
                    "name": t.name,
                    "description": t.description,
                    "parameters": t.input_schema,
                },
            }
            for t in self.definitions
        ]

    def openai_responses(self) -> list[dict[str, Any]]:
        """``tools`` for the OpenAI Responses API."""
        return [
            {
                "type": "function",
                "name": t.name,
                "description": t.description,
                "parameters": t.input_schema,
                "strict": False,
            }
            for t in self.definitions
        ]

    # --- Running a tool call ---

    def call(self, name: str, tool_input: Any, context: Any) -> ToolResult:
        """Runs one tool call with a plain (not ``async``) store and filter. Never raises for a bad
        call: a failure comes back with ``is_error=True``. ``context`` is whatever your store reads,
        such as the user's id; take it from your own sign-in, never from the model."""
        if self._is_async():
            raise TypeError("This store or filter is async: use `await tools.acall(...)`.")
        running = self._run(name, tool_input, context, parallel=False)
        try:
            running.send(None)
        except StopIteration as done:
            result: ToolResult = done.value
            return result
        running.close()
        raise TypeError("The store returned something to await: use `await tools.acall(...)`.")

    async def acall(self, name: str, tool_input: Any, context: Any) -> ToolResult:
        """Runs one tool call; the store's methods and the filter may be plain or ``async``. The
        people in one question are looked up side by side."""
        return await self._run(name, tool_input, context, parallel=True)

    def _is_async(self) -> bool:
        methods = [getattr(self.store, method, None) for method in _METHODS.values()]
        for method in ("place_many", "relate_many", "select_relevant"):
            methods.append(getattr(self.filter, method, None))
        return any(inspect.iscoroutinefunction(method) for method in methods if method)

    async def _run(self, name: str, tool_input: Any, context: Any, *, parallel: bool) -> ToolResult:
        if self.store is None:
            raise TypeError("memory_tools was built without a store: pass store= to run tools.")
        definition = next((d for d in self.definitions if d.name == name), None)
        if definition is None:
            return ToolResult(True, {"error": "unknown_tool", "detail": f"No tool named {name}."})
        problem = validate(definition.input_schema, tool_input)
        if problem:
            return ToolResult(True, {"error": "invalid_input", "detail": problem})
        record: dict[str, Any] = tool_input or {}
        key = next(k for k in _ORDER if TOOL_NAMES[k] == name)
        try:
            return ToolResult(False, await self._dispatch(key, record, context, parallel))
        except Exception:
            _log.exception("The memory tool %s failed.", name)
            return ToolResult(True, {"error": "internal", "detail": "Something went wrong."})

    async def _dispatch(
        self, key: ToolKey, record: dict[str, Any], context: Any, parallel: bool
    ) -> dict[str, Any]:
        if key == "save":
            return await self._save(context, record["statements"])
        if key == "ask":
            return await self._ask(context, record["people"], record["question"], parallel)
        if key == "recall":
            facts = await _resolve(self.store.recall(context, record["question"]))
            return {"memories": [{"text": f["text"], "placement": f["placement"]} for f in facts]}
        if key == "listPeople":
            people = await _resolve(self.store.list_people(context))
            return {"people": [{"id": p["id"], "name": p["name"]} for p in people]}
        facts = await _resolve(self.store.list_memories(context, record.get("placement")))
        memories = []
        for fact in facts:
            memory: dict[str, Any] = {"text": fact["text"], "placement": fact["placement"]}
            saved_at = fact.get("saved_at")
            if saved_at:
                memory["savedAt"] = (
                    timestamp(saved_at) if isinstance(saved_at, datetime) else saved_at
                )
            memories.append(memory)
        return {"memories": memories}

    async def _save(self, context: Any, statements: list[str]) -> dict[str, Any]:
        if self.filter is not None:
            decisions = await _resolve(self.filter.place_many(statements))
            placements = [decision.placement for decision in decisions]
        else:
            placements = ["private"] * len(statements)
        placed = [
            FactToSave(text=text, placement=placement)
            for text, placement in zip(statements, placements, strict=True)
            if placement != "never_store"
        ]
        relations = await self._relate_to_earlier(context, [f["text"] for f in placed])
        keep: list[FactToSave] = []
        # Where each fact the user already had is kept; None for the facts sent to the store.
        kept_as: list[str | None] = []
        for fact, relation in zip(placed, relations, strict=True):
            if relation is not None and relation[0] == "same":
                earlier = relation[1]
                # Said again in other words. A stricter verdict must not be lost: a fact kept
                # shared that now reads as private is replaced by the new, private one.
                if not (fact["placement"] == "private" and earlier["placement"] == "shared"):
                    kept_as.append(earlier["placement"])
                    continue
                keep.append(FactToSave(**fact, replaces=earlier["text"]))
            elif relation is not None:
                keep.append(FactToSave(**fact, replaces=relation[1]))
            else:
                keep.append(fact)
            kept_as.append(None)
        outcomes = list(await _resolve(self.store.save(context, keep))) if keep else []
        if len(outcomes) != len(keep):
            raise RuntimeError(
                f"store.save returned {len(outcomes)} outcomes for {len(keep)} facts."
            )
        results: list[dict[str, Any]] = []
        kept = iter(zip(keep, outcomes, strict=True))
        already = iter(kept_as)
        for text, placement in zip(statements, placements, strict=True):
            if placement == "never_store":
                results.append({"statement": text, "saved": False, "reason": "must not be stored"})
                continue
            kept_placement = next(already)
            if kept_placement is not None:
                results.append(
                    {
                        "statement": text,
                        "saved": True,
                        "placement": kept_placement,
                        "alreadySaved": True,
                    }
                )
                continue
            fact, outcome = next(kept)
            entry: dict[str, Any] = {
                "statement": text,
                "saved": True,
                "placement": outcome.get("placement", fact["placement"])
                if outcome["status"] == "already"
                else fact["placement"],
            }
            if outcome["status"] == "already":
                entry["alreadySaved"] = True
            elif outcome.get("replaced"):
                entry["replaced"] = outcome["replaced"]
            results.append(entry)
        return {"results": results}

    async def _relate_to_earlier(
        self, context: Any, texts: list[str]
    ) -> list[tuple[str, Any] | None]:
        """How each fact relates to the user's newest earlier ones: ``("same", earlier_fact)``,
        ``("replaces", earlier_text)`` or ``None``. Needs the filter and ``list_memories``; any
        failure means ``None``, so every fact is saved as it was before this check existed."""
        none: list[tuple[str, Any] | None] = [None] * len(texts)
        relate = getattr(self.filter, "relate_many", None)
        listing = getattr(self.store, "list_memories", None)
        if relate is None or listing is None or not texts:
            return none
        try:
            earlier = list(await _resolve(listing(context)))[:_EARLIER_FACTS]
            if not earlier:
                return none
            relations = list(await _resolve(relate(texts, [f["text"] for f in earlier])))
        except Exception:
            return none
        out: list[tuple[str, Any] | None] = []
        for index in range(len(texts)):
            relation = relations[index] if index < len(relations) else None
            kind = getattr(relation, "relation", None)
            at = getattr(relation, "earlier", None)
            if not isinstance(at, int) or not 0 <= at < len(earlier):
                out.append(None)
            elif kind == "same":
                out.append(("same", earlier[at]))
            elif kind == "updates":
                out.append(("replaces", earlier[at]["text"]))
            else:
                out.append(None)
        return out

    async def _ask(
        self, context: Any, people: list[str], question: str, parallel: bool
    ) -> dict[str, Any]:
        lookups = list(await _resolve(self.store.find_people(context, people)))
        if len(lookups) != len(people):
            raise RuntimeError(
                f"store.find_people returned {len(lookups)} answers for {len(people)} people."
            )

        def could_not_check(name: str) -> str:
            return (
                f"{self.app_name} could not check what {name} shared just now. "
                "Say so; it does not mean they shared nothing."
            )

        async def answer(person: str, lookup: PersonLookup) -> dict[str, Any]:
            if lookup["status"] == "not_available":
                return {"person": person, "available": False}
            if lookup["status"] == "unchecked":
                name = lookup.get("name", person)
                return {"person": person, "could_not_check": could_not_check(name)}
            who = {"person": person, "id": lookup["id"], "name": lookup["name"]}
            shared: list[str] = list(lookup["shared"])
            if self.filter is not None:
                picked = await _resolve(
                    self.filter.select_relevant(question, shared, self.max_facts)
                )
                if picked is None:
                    return {**who, "could_not_check": could_not_check(lookup["name"])}
                shared = [shared[at] for at in picked]
            else:
                shared = shared[: self.max_facts]
            return {**who, "shared": shared, "how_to_answer": answering_rules(lookup["name"])}

        pairs = list(zip(people, lookups, strict=True))
        if parallel:
            answers = list(await asyncio.gather(*(answer(p, lk) for p, lk in pairs)))
        else:
            answers = [await answer(p, lk) for p, lk in pairs]
        return {"people": answers}


def memory_tools(
    app_name: str,
    *,
    store: Any = None,
    filter: Any = None,
    offer: Sequence[ToolKey] | None = None,
    max_people: int = DEFAULT_MAX_PEOPLE,
    max_facts: int = DEFAULT_MAX_FACTS,
) -> MemoryTools:
    """The memory tools, with ``app_name`` as the name the model calls your memory.

    With a ``store`` (``InMemoryStore``, ``SqliteStore`` or your own ``MemoryStore``), each tool
    whose method the store has is offered, and ``call`` / ``acall`` run them. ``filter`` is the
    privacy filter (``Filter`` or ``AsyncFilter``): it places every fact before it is saved and
    picks which of a person's shared facts bear on a question. Without one, every fact is saved
    private and an answer about someone carries their first ``max_facts`` facts.
    """
    for name, limit in (("max_people", max_people), ("max_facts", max_facts)):
        if isinstance(limit, bool) or not isinstance(limit, int) or limit < 1:
            raise ValueError(f"{name} must be a positive whole number.")
    if store is not None:
        has = [key for key in _ORDER if callable(getattr(store, _METHODS[key], None))]
        if not has:
            raise TypeError("memory_tools: the store implements none of the tools.")
        missing = [key for key in offer or () if key not in has]
        if missing:
            raise ValueError(f"offer names tools the store does not implement: {missing}")
        keys = [key for key in has if offer is None or key in offer]
    else:
        wanted = ("save", "recall", "ask") if offer is None else offer
        unknown = [key for key in wanted if key not in _ORDER]
        if unknown or not wanted:
            raise ValueError(f"offer must name some of {', '.join(_ORDER)}; got {list(wanted)}")
        keys = [key for key in _ORDER if key in wanted]
    parts: dict[str, str] = _DATA["instructions"]["parts"]
    holds_key = "holds_with_people" if "ask" in keys else "holds"
    instructions = " ".join(
        [_fill(_DATA["instructions"][holds_key], app_name, max_people)]
        + [_fill(parts[key], app_name, max_people) for key in keys]
    )
    definitions = []
    for key in keys:
        schema = copy.deepcopy(_DATA["input_schemas"][key])
        if key == "ask":
            schema["properties"]["people"]["maxItems"] = max_people
        definitions.append(
            ToolDefinition(
                name=TOOL_NAMES[key],
                title=_TITLES[key],
                description=_fill(_DATA["descriptions"][key], app_name, max_people),
                input_schema=schema,
                read_only=key != "save",
            )
        )
    return MemoryTools(
        instructions=instructions,
        definitions=tuple(definitions),
        store=store,
        filter=filter,
        app_name=app_name,
        max_facts=max_facts,
    )


__all__ = [
    "DEFAULT_MAX_FACTS",
    "DEFAULT_MAX_PEOPLE",
    "LIMITS",
    "TOOL_NAMES",
    "FactToSave",
    "FoundPerson",
    "InMemoryStore",
    "MemoryStore",
    "MemoryTools",
    "NotAvailable",
    "OwnFact",
    "Person",
    "PersonLookup",
    "Placement",
    "SaveOutcome",
    "Snapshot",
    "SqliteStore",
    "ToolDefinition",
    "ToolKey",
    "ToolResult",
    "Unchecked",
    "answering_rules",
    "memory_tools",
]
