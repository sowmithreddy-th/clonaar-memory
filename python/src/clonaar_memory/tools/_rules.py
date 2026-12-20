"""The rules both ready-made stores follow, as in the TypeScript ``store-rules.ts``, so a fact, a
name or a recall reads the same whichever store, and whichever language, holds it."""

from __future__ import annotations

import re
from collections.abc import Sequence
from datetime import UTC, datetime

from ._types import OwnFact, Person

DEFAULT_RECALL_LIMIT = 20

_WORD = re.compile(r"[^\W_]{3,}")


def same_text(text: str) -> str:
    """Lowercase, single spaces, no trailing full stop: "Is vegan." and "is  vegan" are one fact."""
    return re.sub(r"[.!]+$", "", re.sub(r"\s+", " ", text.strip())).lower()


def same_name(name: str) -> str:
    """How a name is written by the user: "@Sam", " sam " and "Sam" are one name."""
    return re.sub(r"\s+", " ", re.sub(r"^@", "", name.strip())).lower()


def _words(text: str) -> set[str]:
    return set(_WORD.findall(text.lower()))


def check_id(value: str, what: str) -> str:
    if not isinstance(value, str) or not value.strip():
        raise TypeError(f"{what} must be a non-empty string.")
    return value.strip()


def check_recall_limit(limit: int) -> int:
    if isinstance(limit, bool) or not isinstance(limit, int) or limit < 1:
        raise ValueError("recall_limit must be a whole number of 1 or more.")
    return limit


def timestamp(moment: datetime) -> str:
    """The time as the TypeScript stores write it: ``2026-12-01T00:00:01.000Z``."""
    utc = moment.astimezone(UTC) if moment.tzinfo else moment.replace(tzinfo=UTC)
    return utc.strftime("%Y-%m-%dT%H:%M:%S.") + f"{utc.microsecond // 1000:03d}Z"


def pick_person(candidates: Sequence[Person], name: str) -> Person | None:
    """The one person a name means among those the user may ask about: by id, full name or
    ``@id``, or by first name when only one of them has it. None, or more than one, is ``None``."""
    wanted = same_name(name)
    exact = [p for p in candidates if wanted in (same_name(p["id"]), same_name(p["name"]))]
    matches = exact or [p for p in candidates if same_name(p["name"]).split(" ")[0] == wanted]
    return matches[0] if len(matches) == 1 else None


def rank_for_recall(newest_first: Sequence[OwnFact], question: str, limit: int) -> list[OwnFact]:
    """No search index: facts sharing more words with the request come first, then the newest."""
    asked = _words(question)
    scored = [
        (len(_words(fact["text"]) & asked), order, fact) for order, fact in enumerate(newest_first)
    ]
    scored.sort(key=lambda item: (-item[0], item[1]))
    return [fact for _, _, fact in scored[:limit]]


def by_name(person: Person) -> tuple[str, str]:
    """Sorted by name, the way both stores list people."""
    return (person["name"].casefold(), person["name"])
