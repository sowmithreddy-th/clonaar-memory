"""Memory tools for AI assistants, with wording tested on real models.

The same tools as the TypeScript package ``@clonaar/tools``, word for word: ``save_memories``,
``recall_my_memories``, ``ask_about_people``, ``list_people`` and ``list_my_memories``. You run
them against your own storage; this module gives the model what to read about each one.

    from clonaar_memory.tools import memory_tools

    tools = memory_tools("Acme", offer=["save", "recall", "ask"])
    client.messages.create(
        model="claude-sonnet-5-5",
        system=tools.instructions,
        tools=tools.anthropic(),
        messages=messages,
    )
"""

from __future__ import annotations

import copy
import json
from collections.abc import Sequence
from dataclasses import dataclass
from importlib.resources import files
from typing import Any, Literal, TypeAlias

_DATA: dict[str, Any] = json.loads(
    files(__package__ or "clonaar_memory.tools").joinpath("texts.json").read_text("utf-8")
)

ToolKey: TypeAlias = Literal["save", "recall", "ask", "listPeople", "listMemories"]

TOOL_NAMES: dict[str, str] = dict(_DATA["names"])
"""Each tool's name as the model sees it, by key."""

LIMITS: dict[str, int] = dict(_DATA["limits"])

DEFAULT_MAX_PEOPLE = 6

_ORDER: tuple[ToolKey, ...] = ("save", "recall", "ask", "listPeople", "listMemories")
_TITLES: dict[str, str] = {
    "save": "Save memories",
    "recall": "Recall my memories",
    "ask": "Ask about people",
    "listPeople": "List people",
    "listMemories": "List my memories",
}


def _fill(text: str, app_name: str, max_people: int) -> str:
    return text.replace("{app}", app_name).replace("{max_people}", str(max_people))


def answering_rules(name: str) -> str:
    """How to answer from what ``name`` shared. Send it with every answer about them."""
    text: str = _DATA["answering_rules"]
    return text.replace("{name}", name)


@dataclass(frozen=True)
class ToolDefinition:
    """A tool as every provider describes it."""

    name: str
    title: str
    description: str
    input_schema: dict[str, Any]
    read_only: bool


@dataclass(frozen=True)
class MemoryTools:
    """The tools you offer, and the instructions that go with them."""

    instructions: str
    definitions: tuple[ToolDefinition, ...]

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


def memory_tools(
    app_name: str,
    *,
    offer: Sequence[ToolKey] = ("save", "recall", "ask"),
    max_people: int = DEFAULT_MAX_PEOPLE,
) -> MemoryTools:
    """The tools named in ``offer``, with ``app_name`` as the name the model calls your memory."""
    unknown = [key for key in offer if key not in _ORDER]
    if unknown or not offer:
        raise ValueError(f"offer must name some of {', '.join(_ORDER)}; got {list(offer)}")
    keys = [key for key in _ORDER if key in offer]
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
    return MemoryTools(instructions=instructions, definitions=tuple(definitions))


__all__ = [
    "DEFAULT_MAX_PEOPLE",
    "LIMITS",
    "TOOL_NAMES",
    "MemoryTools",
    "ToolDefinition",
    "ToolKey",
    "answering_rules",
    "memory_tools",
]
