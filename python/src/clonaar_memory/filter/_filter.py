"""Places statements about a person as shared, private or never_store.

A port of ``packages/filter/src/filter.ts`` and the checks it runs: the same prompts, the same
batching and the same rules for combining the two verdicts. Every failure, timeout or unsure answer
keeps a statement private.
"""

from __future__ import annotations

import asyncio
import contextlib
import hashlib
import json
import re
import time
from collections import OrderedDict
from collections.abc import Callable, Sequence
from concurrent.futures import Future, ThreadPoolExecutor
from dataclasses import dataclass
from typing import Any, Literal, Protocol, TypeAlias

from ._models import AsyncClassifierModel, ClassifierModel
from ._prompts import (
    PROMPT_VERSION,
    RELATION_PROMPT,
    RELEVANCE_PROMPT,
    RULES_PROMPT,
    SENSITIVE_CATEGORIES,
    SENSITIVITY_PROMPT,
    SHARING_PROMPT,
)
from ._secrets import find_secret

FilterPlacement: TypeAlias = Literal["shared", "private", "never_store"]

PlacementReason: TypeAlias = dict[str, str]
"""Why a statement was not shared, such as ``{"kind": "kept_private", "note": "job search"}``.

The kinds are ``never_store``, ``sensitive_category`` (with ``category``), ``kept_private`` (with an
optional ``note``), ``unsure`` and ``check_failed`` (each with ``check``), and ``by_the_rules`` (the
one-request mode kept it private by the written rules).
"""

FilterMode: TypeAlias = Literal["two_checks", "one_request"]
"""How statements are placed.

``two_checks`` (the default): a sensitivity check and a sharing check, each with its own kind of
reason, each keeping the statement private on its own when it fails or is unsure. The safer choice
with a small model: with a 4B model on a laptop it shared 6.5% of private facts where one request
shared 57%.

``one_request``: the same written rules in one prompt. Measured on one hosted model, Claude Haiku
5.5: it shared fewer private facts than the two checks on people's labels, at about $0.04 per 1,000
facts. Its only reason for keeping a fact private is the rules.
A failed or unreadable answer still keeps the statement private.
"""


@dataclass(frozen=True, slots=True)
class PlacementDecision:
    placement: FilterPlacement
    reasons: tuple[PlacementReason, ...]
    """Why it was not shared. Empty for a shared statement."""


class VerdictCache(Protocol):
    """Storage for settled verdicts, so the same statement is not sent to the model twice.

    The keys are the same as the TypeScript filter's, so the two can share one store.
    """

    def get(self, key: str) -> Any: ...

    def set(self, key: str, value: Any) -> None: ...


class MemoryVerdictCache:
    """A least-recently-used cache held in memory."""

    def __init__(self, max_entries: int = 10_000) -> None:
        if max_entries < 1:
            raise ValueError("max_entries must be a positive integer.")
        self.max_entries = max_entries
        self._entries: OrderedDict[str, Any] = OrderedDict()

    def __len__(self) -> int:
        return len(self._entries)

    def get(self, key: str) -> Any:
        if key not in self._entries:
            return None
        self._entries.move_to_end(key)
        return self._entries[key]

    def set(self, key: str, value: Any) -> None:
        self._entries.pop(key, None)
        if len(self._entries) >= self.max_entries:
            self._entries.popitem(last=False)
        self._entries[key] = value


def verdict_key(check: str, version: str, statement: str, model: str) -> str:
    """The cache key for a statement judged by one model: case, spacing and trailing punctuation
    are ignored. The model's name is part of the key, so switching models never reuses another
    model's verdicts."""
    normalized = re.sub(r"[.!?,;:]+$", "", re.sub(r"\s+", " ", statement.lower()).strip())
    digest = hashlib.sha256(f"{model}\n{normalized}".encode()).hexdigest()[:40]
    # The TypeScript filter uses the same keys.
    return f"clonaar:filter:{check}:v{version}:{digest}"


# --- Reading the model's reply ------------------------------------------------------------------

Verdict: TypeAlias = dict[str, Any]
"""A decided verdict, or ``{"status": "failed"}``."""

_FAILED: Verdict = {"status": "failed"}
_MAX_REASON_LENGTH = 80
_CATEGORIES = frozenset(SENSITIVE_CATEGORIES)


def _parse_object(text: str) -> dict[str, Any] | None:
    start, end = text.find("{"), text.rfind("}")
    if start == -1 or end <= start:
        return None
    try:
        value = json.loads(text[start : end + 1])
    except ValueError:
        return None
    return value if isinstance(value, dict) else None


def _parse_numbered(text: str, count: int) -> list[dict[str, Any]] | None:
    """Verdicts in statement order, or None when they cannot be matched up with certainty."""
    verdicts = (_parse_object(text) or {}).get("verdicts")
    if not isinstance(verdicts, list) or len(verdicts) != count:
        return None
    by_number: dict[int, dict[str, Any]] = {}
    for entry in verdicts:
        if not isinstance(entry, dict):
            return None
        raw = entry.get("i")
        number: int | None = None
        if isinstance(raw, bool):
            number = None
        elif isinstance(raw, int):
            number = raw
        elif isinstance(raw, float) and raw.is_integer():
            number = int(raw)
        elif isinstance(raw, str) and (match := re.match(r"\s*([+-]?\d+)", raw)):
            number = int(match.group(1))
        if number is None or number < 1 or number > count or number in by_number:
            return None
        by_number[number] = entry
    return [by_number.get(index + 1, {}) for index in range(count)]


def _number(statements: Sequence[str]) -> str:
    return "\n\n".join(f"[{index + 1}] {statement}" for index, statement in enumerate(statements))


# --- How new facts relate to earlier ones ------------------------------------------------------


@dataclass(frozen=True, slots=True)
class Relation:
    """How a new fact relates to the person's earlier ones. ``same``: it says what earlier fact
    ``earlier`` says. ``updates``: it changes that fact, which it replaces. ``separate``:
    anything else, including any failure or doubt, so a true fact is never lost by mistake."""

    relation: Literal["same", "updates", "separate"]
    earlier: int | None = None


_SEPARATE = Relation("separate")


def _relation_request(statements: Sequence[str], earlier: Sequence[str]) -> str:
    def one_line(text: str) -> str:
        return re.sub(r"\s+", " ", text).strip()

    lines = [f"EARLIER {index + 1}: {one_line(text)}" for index, text in enumerate(earlier)]
    lines.append("")
    lines += [f"NEW {index + 1}: {one_line(text)}" for index, text in enumerate(statements)]
    return "\n".join(lines)


def _read_relations(reply: str, count: int, earlier: int) -> list[Relation]:
    results = (_parse_object(reply) or {}).get("results")
    if not isinstance(results, list):
        return [_SEPARATE] * count
    # Matched by the ``new`` number. Only a reply with no numbers at all, one entry per fact, is
    # read by position: guessing a position for a missing entry would tie a fact to another fact's
    # answer, and a false "updates" deletes a true fact.
    numbered = any(isinstance(r, dict) and "new" in r for r in results)
    by_position = not numbered and len(results) == count
    out: list[Relation] = []
    for index in range(count):
        entry = (
            results[index]
            if by_position
            else next(
                (r for r in results if isinstance(r, dict) and r.get("new") == index + 1),
                None,
            )
        )
        relation = entry.get("relation") if isinstance(entry, dict) else None
        number = entry.get("earlier") if isinstance(entry, dict) else None
        if isinstance(number, float) and number.is_integer():
            number = int(number)
        if (
            relation in ("same", "updates")
            and isinstance(number, int)
            and not isinstance(number, bool)
            and 1 <= number <= earlier
        ):
            out.append(Relation(relation, number - 1))
        else:
            out.append(_SEPARATE)
    return out


# --- Which shared facts bear on a question -----------------------------------------------------


def _relevance_request(question: str, facts: Sequence[str]) -> str:
    def one_line(text: str) -> str:
        return re.sub(r"\s+", " ", text).strip()

    lines = [f"QUESTION: {one_line(question)}", ""]
    lines += [f"FACT {index + 1}: {one_line(fact)}" for index, fact in enumerate(facts)]
    return "\n".join(lines)


def _read_relevant(reply: str, count: int, max_facts: int) -> list[int] | None:
    entries = (_parse_object(reply) or {}).get("facts")
    if not isinstance(entries, list):
        return None
    helps: set[int] = set()
    for entry in entries:
        if not isinstance(entry, dict) or entry.get("helps") is not True:
            continue
        number = entry.get("fact")
        if isinstance(number, float) and number.is_integer():
            number = int(number)
        if isinstance(number, int) and not isinstance(number, bool) and 1 <= number <= count:
            helps.add(number - 1)
    return sorted(helps)[:max_facts]


# --- The two checks -----------------------------------------------------------------------------


@dataclass(frozen=True)
class _Check:
    name: str
    prompt: str
    read: Callable[[dict[str, Any]], Verdict]
    is_settled: Callable[[Verdict], bool]
    is_cached_verdict: Callable[[Any], bool]
    """Checks a value read back from the cache, which may have been written by either filter."""


def _read_sensitivity(entry: dict[str, Any]) -> Verdict:
    raw = entry.get("categories")
    categories = (
        list(dict.fromkeys(c for c in raw if isinstance(c, str) and c in _CATEGORIES))
        if isinstance(raw, list)
        else []
    )
    return {
        "status": "decided",
        "categories": categories,
        "confident": entry.get("confidence") == "high",
        "neverStore": entry.get("never_store") is True,
    }


def _read_sharing(entry: dict[str, Any]) -> Verdict:
    share, other = entry.get("share"), entry.get("other")
    # Both answers are required: a verdict without "other" is a failed check, kept private.
    if not isinstance(share, bool) or not isinstance(other, bool):
        return _FAILED
    if other:
        return {"status": "decided", "share": False, "reason": "about someone else"}
    reason = entry.get("reason")
    if not share and isinstance(reason, str) and reason.strip():
        return {"status": "decided", "share": False, "reason": reason.strip()[:_MAX_REASON_LENGTH]}
    return {"status": "decided", "share": share}


def _cached_sensitivity(value: Any) -> bool:
    return (
        isinstance(value, dict)
        and value.get("status") == "decided"
        and value.get("confident") is True
        and isinstance(value.get("neverStore"), bool)
        and isinstance(value.get("categories"), list)
        and all(category in _CATEGORIES for category in value["categories"])
    )


def _cached_sharing(value: Any) -> bool:
    return (
        isinstance(value, dict)
        and value.get("status") == "decided"
        and isinstance(value.get("share"), bool)
        and isinstance(value.get("reason", ""), str)
    )


# Verdicts are stored in the TypeScript filter's shape, so the two can share one cache.
_SENSITIVITY = _Check(
    "sensitivity",
    SENSITIVITY_PROMPT,
    _read_sensitivity,
    lambda v: v.get("status") == "decided" and v.get("confident") is True,
    _cached_sensitivity,
)
_SHARING = _Check(
    "sharing",
    SHARING_PROMPT,
    _read_sharing,
    lambda v: v.get("status") == "decided",
    _cached_sharing,
)


def _read_rules(entry: dict[str, Any]) -> Verdict:
    placement = entry.get("placement")
    if placement in ("shared", "private", "never_store"):
        return {"status": "decided", "placement": placement}
    return _FAILED


_RULES = _Check(
    "rules",
    RULES_PROMPT,
    _read_rules,
    lambda v: v.get("status") == "decided",
    lambda v: (
        isinstance(v, dict)
        and v.get("status") == "decided"
        and v.get("placement") in ("shared", "private", "never_store")
    ),
)


def by_the_rules(verdict: Verdict) -> PlacementDecision:
    """The one-request mode's verdict as a decision: a failed one keeps the statement private."""
    if verdict.get("status") != "decided":
        return PlacementDecision("private", ({"kind": "check_failed", "check": "rules"},))
    if verdict["placement"] == "never_store":
        return _NEVER_STORE
    if verdict["placement"] == "shared":
        return PlacementDecision("shared", ())
    return PlacementDecision("private", ({"kind": "by_the_rules"},))


def decide(sensitivity: Verdict, sharing: Verdict) -> PlacementDecision:
    """Combines the two verdicts: shared only when both decided, with confidence, that it may be."""
    reasons: list[PlacementReason] = []
    if sensitivity.get("status") != "decided":
        reasons.append({"kind": "check_failed", "check": "sensitivity"})
    else:
        if sensitivity["neverStore"]:
            reasons.append({"kind": "never_store"})
        for category in sensitivity["categories"]:
            reasons.append({"kind": "sensitive_category", "category": category})
        if not sensitivity["confident"]:
            reasons.append({"kind": "unsure", "check": "sensitivity"})
    if sharing.get("status") != "decided":
        reasons.append({"kind": "check_failed", "check": "sharing"})
    elif not sharing["share"]:
        note = sharing.get("reason")
        reasons.append({"kind": "kept_private", "note": note} if note else {"kind": "kept_private"})

    placement: FilterPlacement = (
        "never_store"
        if any(reason["kind"] == "never_store" for reason in reasons)
        else "private"
        if reasons
        else "shared"
    )
    return PlacementDecision(placement, tuple(reasons))


_NEVER_STORE = PlacementDecision("never_store", ({"kind": "never_store"},))


OnError: TypeAlias = Callable[[BaseException, str], None]
"""Told of every model request that failed, with the check: ``"sensitivity"``, ``"sharing"``,
``"relation"`` or ``"relevance"``."""


def _report_stopped(on_error: OnError | None, batches: Sequence[Any], check: str) -> None:
    """The time limit passed before these batches were asked: they stay private, and the caller
    hears it once rather than not at all."""
    left = sum(len(batch) for batch in batches)
    _report(on_error, TimeoutError(f"Stopped before asking about {left} statements."), check)


def _report(on_error: OnError | None, error: BaseException, check: str) -> None:
    """Calls the error hook, which must never break the check it reports on."""
    if on_error is not None:
        with contextlib.suppress(Exception):
            on_error(error, check)


# --- Running a check ----------------------------------------------------------------------------


@dataclass
class _Plan:
    """What a check still has to ask, after duplicates and cached verdicts are taken out."""

    results: list[Verdict]
    batches: list[list[tuple[str, str, list[int]]]]  # (cache key, statement, indexes)


def _plan(
    check: _Check,
    model_name: str,
    statements: Sequence[str],
    cache: VerdictCache | None,
    max_batch_size: int,
    max_batch_chars: int,
) -> _Plan:
    results: list[Verdict] = [_FAILED] * len(statements)
    pending: dict[str, tuple[str, list[int]]] = {}
    for index, raw in enumerate(statements):
        statement = raw.strip()
        key = verdict_key(check.name, PROMPT_VERSION, statement, model_name)
        if key in pending:
            pending[key][1].append(index)
            continue
        cached = _read_cache(cache, key)
        if check.is_cached_verdict(cached):
            results[index] = cached
            continue
        pending[key] = (statement, [index])

    batches: list[list[tuple[str, str, list[int]]]] = []
    current: list[tuple[str, str, list[int]]] = []
    characters = 0
    for key, (statement, indexes) in pending.items():
        if current and (
            len(current) >= max_batch_size or characters + len(statement) > max_batch_chars
        ):
            batches.append(current)
            current, characters = [], 0
        current.append((key, statement, indexes))
        characters += len(statement)
    if current:
        batches.append(current)
    return _Plan(results, batches)


def _record(
    check: _Check,
    plan: _Plan,
    batch: list[tuple[str, str, list[int]]],
    verdicts: list[Verdict],
    cache: VerdictCache | None,
) -> None:
    for (key, _, indexes), verdict in zip(batch, verdicts, strict=True):
        for index in indexes:
            plan.results[index] = verdict
        if check.is_settled(verdict):
            _write_cache(cache, key, verdict)


def _read_cache(cache: VerdictCache | None, key: str) -> Any:
    if cache is None:
        return None
    try:
        return cache.get(key)
    except Exception:
        return None


def _write_cache(cache: VerdictCache | None, key: str, value: Verdict) -> None:
    if cache is None:
        return
    # A cache that cannot be written only costs a repeated request.
    with contextlib.suppress(Exception):
        cache.set(key, value)


def _read(check: _Check, reply: str, count: int) -> list[Verdict] | None:
    entries = _parse_numbered(reply, count)
    return None if entries is None else [check.read(entry) for entry in entries]


def _validate(statements: Sequence[str]) -> None:
    if isinstance(statements, str):
        raise TypeError("place_many takes a list of statements; use place for one.")
    for statement in statements:
        if not isinstance(statement, str) or not statement.strip():
            raise TypeError("Every statement must be a non-empty string.")


def _combine(
    statements: Sequence[str],
    refused: list[bool],
    sensitivity: list[Verdict],
    sharing: list[Verdict],
) -> list[PlacementDecision]:
    decisions: list[PlacementDecision] = []
    at = 0
    for index in range(len(statements)):
        if refused[index]:
            decisions.append(_NEVER_STORE)
            continue
        decisions.append(decide(sensitivity[at], sharing[at]))
        at += 1
    return decisions


def _by_rules(
    statements: Sequence[str], refused: list[bool], verdicts: list[Verdict]
) -> list[PlacementDecision]:
    decisions: list[PlacementDecision] = []
    at = 0
    for index in range(len(statements)):
        if refused[index]:
            decisions.append(_NEVER_STORE)
            continue
        decisions.append(by_the_rules(verdicts[at]))
        at += 1
    return decisions


def _checked_mode(mode: str) -> FilterMode:
    if mode not in ("two_checks", "one_request"):
        raise ValueError('mode must be "two_checks" or "one_request".')
    return "two_checks" if mode == "two_checks" else "one_request"


def _by_deadline(
    future: Future[list[Verdict]],
    deadline: float,
    count: int,
    on_error: OnError | None,
    check: str,
) -> list[Verdict]:
    """A check's verdicts, or every one failed (so kept private) if they are not ready in time."""
    try:
        return future.result(timeout=max(0.0, deadline - time.monotonic()))
    except Exception as error:
        _report(on_error, error, check)
        return [_FAILED] * count


class Filter:
    """Places statements about a person as ``shared``, ``private`` or ``never_store``.

    >>> from clonaar_memory.filter import Filter, OpenAICompatibleModel
    >>> privacy = Filter(OpenAICompatibleModel("gpt-5.4-mini"))
    >>> privacy.place("Is saving to pay off an education loan").placement
    'private'

    The two checks run side by side; ``mode="one_request"`` sends the same written rules in one
    request instead (see ``FilterMode``). A statement holding a secret with a recognisable shape
    (a card number, a PIN given with its value, an API key) is refused before any model sees it.

    ``timeout`` (seconds) bounds the whole call: whatever is not decided by then is kept private, so
    a model that hangs cannot hang your app. A model call still running then finishes in the
    background, so give the model its own timeout too.

    ``on_error(error, check)`` is told of every model request that failed (a wrong key or model
    name, a rate limit, a timeout). The filter still keeps those statements private, so without it
    a filter whose model is down looks like one that keeps everything private.
    """

    def __init__(
        self,
        model: ClassifierModel,
        *,
        mode: FilterMode = "two_checks",
        sharing_model: ClassifierModel | None = None,
        cache: VerdictCache | None = None,
        max_batch_size: int = 8,
        max_batch_chars: int = 6_000,
        timeout: float = 60.0,
        on_error: OnError | None = None,
    ) -> None:
        if max_batch_size < 1 or max_batch_chars < 1 or timeout <= 0:
            raise ValueError("timeout, max_batch_size and max_batch_chars must be positive.")
        self._mode = _checked_mode(mode)
        self._on_error = on_error
        self._timeout = timeout
        self._model = model
        self._sharing_model = sharing_model or model
        self._cache = cache
        self._max_batch_size = max_batch_size
        self._max_batch_chars = max_batch_chars

    def place(self, statement: str) -> PlacementDecision:
        """Places one statement about a person."""
        return self.place_many([statement])[0]

    def place_many(self, statements: Sequence[str]) -> list[PlacementDecision]:
        """Places several statements about one person, in order, in as few requests as it can."""
        _validate(statements)
        refused = [find_secret(statement) is not None for statement in statements]
        asked = [s for s, no in zip(statements, refused, strict=True) if not no]
        if not asked:
            return [_NEVER_STORE for _ in statements]
        deadline = time.monotonic() + self._timeout
        # Not ``with``: leaving that block waits for every thread, so a hung model would hang here.
        pool = ThreadPoolExecutor(max_workers=2)
        try:
            if self._mode == "one_request":
                rules = pool.submit(self._run, _RULES, asked, self._model, deadline)
                return _by_rules(
                    statements,
                    refused,
                    _by_deadline(rules, deadline, len(asked), self._on_error, "rules"),
                )
            sensitivity = pool.submit(self._run, _SENSITIVITY, asked, self._model, deadline)
            sharing = pool.submit(self._run, _SHARING, asked, self._sharing_model, deadline)
            return _combine(
                statements,
                refused,
                _by_deadline(sensitivity, deadline, len(asked), self._on_error, "sensitivity"),
                _by_deadline(sharing, deadline, len(asked), self._on_error, "sharing"),
            )
        finally:
            pool.shutdown(wait=False, cancel_futures=True)

    def _run(
        self, check: _Check, statements: list[str], model: ClassifierModel, deadline: float
    ) -> list[Verdict]:
        plan = _plan(
            check,
            model.name,
            statements,
            self._cache,
            self._max_batch_size,
            self._max_batch_chars,
        )
        for at, batch in enumerate(plan.batches):
            if time.monotonic() >= deadline:
                _report_stopped(self._on_error, plan.batches[at:], check.name)
                break
            texts = [statement for _, statement, _ in batch]
            verdicts = self._ask(check, texts, model)
            if verdicts is None:
                # The reply could not be matched to its statements: ask each one on its own.
                verdicts = [
                    (
                        (self._ask(check, [text], model) or [_FAILED])[0]
                        if len(texts) > 1 and time.monotonic() < deadline
                        else _FAILED
                    )
                    for text in texts
                ]
            _record(check, plan, batch, verdicts, self._cache)
        return plan.results

    def relate_many(self, statements: Sequence[str], earlier: Sequence[str]) -> list[Relation]:
        """How each of ``statements`` relates to the person's ``earlier`` facts, in one request:
        ``same`` as one, ``updates`` one, or ``separate``. Any failure or doubt is
        ``separate``."""
        if not statements or not earlier:
            return [_SEPARATE] * len(statements)
        pool = ThreadPoolExecutor(max_workers=1)
        try:
            future = pool.submit(
                self._model.complete, RELATION_PROMPT, _relation_request(statements, earlier)
            )
            reply = future.result(timeout=self._timeout)
        except Exception as error:
            _report(self._on_error, error, "relation")
            return [_SEPARATE] * len(statements)
        finally:
            pool.shutdown(wait=False, cancel_futures=True)
        return _read_relations(reply, len(statements), len(earlier))

    def select_relevant(
        self, question: str, facts: Sequence[str], max_facts: int
    ) -> list[int] | None:
        """Which of a person's shared ``facts`` help answer ``question``, by index, at most
        ``max_facts``. ``None`` when the model failed or timed out: treat it as "could not
        check", never as "nothing relevant"."""
        if not facts:
            return []
        pool = ThreadPoolExecutor(max_workers=1)
        try:
            future = pool.submit(
                self._model.complete, RELEVANCE_PROMPT, _relevance_request(question, facts)
            )
            reply = future.result(timeout=self._timeout)
        except Exception as error:
            _report(self._on_error, error, "relevance")
            return None
        finally:
            pool.shutdown(wait=False, cancel_futures=True)
        return _read_relevant(reply, len(facts), max_facts)

    def _ask(
        self, check: _Check, statements: list[str], model: ClassifierModel
    ) -> list[Verdict] | None:
        try:
            return _read(check, model.complete(check.prompt, _number(statements)), len(statements))
        except Exception as error:
            _report(self._on_error, error, check.name)
            return None


class AsyncFilter:
    """The async version of ``Filter``, with a time limit for each call.

    >>> from clonaar_memory.filter import AsyncFilter, AsyncOpenAICompatibleModel
    >>> local = AsyncOpenAICompatibleModel.ollama("qwen3:4b-instruct-2507-q4_K_M")
    >>> privacy = AsyncFilter(local, timeout=600)
    >>> (await privacy.place("Is into thriller movies")).placement
    'shared'
    """

    def __init__(
        self,
        model: AsyncClassifierModel,
        *,
        mode: FilterMode = "two_checks",
        sharing_model: AsyncClassifierModel | None = None,
        cache: VerdictCache | None = None,
        timeout: float = 60.0,
        max_batch_size: int = 8,
        max_batch_chars: int = 6_000,
        on_error: OnError | None = None,
    ) -> None:
        if max_batch_size < 1 or max_batch_chars < 1 or timeout <= 0:
            raise ValueError("timeout, max_batch_size and max_batch_chars must be positive.")
        self._mode = _checked_mode(mode)
        self._on_error = on_error
        self._model = model
        self._sharing_model = sharing_model or model
        self._cache = cache
        self._timeout = timeout
        self._max_batch_size = max_batch_size
        self._max_batch_chars = max_batch_chars

    async def place(self, statement: str) -> PlacementDecision:
        """Places one statement about a person."""
        return (await self.place_many([statement]))[0]

    async def place_many(self, statements: Sequence[str]) -> list[PlacementDecision]:
        """Places several statements about one person, in order. Anything still unanswered when
        the time limit passes is kept private."""
        _validate(statements)
        refused = [find_secret(statement) is not None for statement in statements]
        asked = [s for s, no in zip(statements, refused, strict=True) if not no]
        if not asked:
            return [_NEVER_STORE for _ in statements]
        deadline = asyncio.get_running_loop().time() + self._timeout
        if self._mode == "one_request":
            return _by_rules(
                statements, refused, await self._run(_RULES, asked, self._model, deadline)
            )
        sensitivity, sharing = await asyncio.gather(
            self._run(_SENSITIVITY, asked, self._model, deadline),
            self._run(_SHARING, asked, self._sharing_model, deadline),
        )
        return _combine(statements, refused, sensitivity, sharing)

    async def _run(
        self, check: _Check, statements: list[str], model: AsyncClassifierModel, deadline: float
    ) -> list[Verdict]:
        plan = _plan(
            check,
            model.name,
            statements,
            self._cache,
            self._max_batch_size,
            self._max_batch_chars,
        )
        for at, batch in enumerate(plan.batches):
            if asyncio.get_running_loop().time() >= deadline:
                _report_stopped(self._on_error, plan.batches[at:], check.name)
                break
            texts = [statement for _, statement, _ in batch]
            verdicts = await self._ask(check, texts, model, deadline)
            if verdicts is None:
                if len(texts) == 1 or asyncio.get_running_loop().time() >= deadline:
                    verdicts = [_FAILED] * len(texts)
                else:
                    singles = await asyncio.gather(
                        *(self._ask(check, [text], model, deadline) for text in texts)
                    )
                    verdicts = [(single or [_FAILED])[0] for single in singles]
            _record(check, plan, batch, verdicts, self._cache)
        return plan.results

    async def relate_many(
        self, statements: Sequence[str], earlier: Sequence[str]
    ) -> list[Relation]:
        """The async version of ``Filter.relate_many``."""
        if not statements or not earlier:
            return [_SEPARATE] * len(statements)
        try:
            reply = await asyncio.wait_for(
                self._model.complete(RELATION_PROMPT, _relation_request(statements, earlier)),
                self._timeout,
            )
        except Exception as error:
            _report(self._on_error, error, "relation")
            return [_SEPARATE] * len(statements)
        return _read_relations(reply, len(statements), len(earlier))

    async def select_relevant(
        self, question: str, facts: Sequence[str], max_facts: int
    ) -> list[int] | None:
        """Which of a person's shared ``facts`` help answer ``question``, by index, at most
        ``max_facts``. ``None`` when the model failed or timed out: treat it as "could not
        check", never as "nothing relevant"."""
        if not facts:
            return []
        try:
            reply = await asyncio.wait_for(
                self._model.complete(RELEVANCE_PROMPT, _relevance_request(question, facts)),
                self._timeout,
            )
        except Exception as error:
            _report(self._on_error, error, "relevance")
            return None
        return _read_relevant(reply, len(facts), max_facts)

    async def _ask(
        self, check: _Check, statements: list[str], model: AsyncClassifierModel, deadline: float
    ) -> list[Verdict] | None:
        remaining = deadline - asyncio.get_running_loop().time()
        if remaining <= 0:
            return None
        try:
            reply = await asyncio.wait_for(
                model.complete(check.prompt, _number(statements)), remaining
            )
        except Exception as error:
            _report(self._on_error, error, check.name)
            return None
        return _read(check, reply, len(statements))
