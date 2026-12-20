"""What your store receives and returns. The same shapes as the TypeScript ``MemoryStore``."""

from __future__ import annotations

from datetime import datetime
from typing import Any, Literal, NotRequired, Protocol, TypeAlias, TypedDict

Placement: TypeAlias = Literal["shared", "private"]
"""``shared`` reaches the people the user knows; ``private`` is for the user's own answers only."""


class FactToSave(TypedDict):
    """A fact to keep, with where the filter placed it."""

    text: str
    placement: Placement
    replaces: NotRequired[str]
    """An earlier fact of the user's, word for word, that this one changes: remove it and report it
    as ``replaced``. Set only when the filter judged so and the store has ``list_memories``."""


class SaveOutcome(TypedDict):
    """What your store did with one fact: ``stored`` or ``already``."""

    status: Literal["stored", "already"]
    replaced: NotRequired[str]
    """For ``stored``: the earlier fact this one replaced, if any."""
    placement: NotRequired[Placement]
    """For ``already``: where the fact is kept now. If the new verdict was stricter (private over
    shared), make the kept one private too, never the other way."""


class OwnFact(TypedDict):
    """One of the user's own facts."""

    text: str
    placement: Placement
    saved_at: NotRequired[str | datetime]


class Person(TypedDict):
    """Someone the user may ask about."""

    id: str
    name: str


class FoundPerson(TypedDict):
    """Someone the user may ask about, with every fact they shared with the user."""

    status: Literal["found"]
    id: str
    name: str
    shared: list[str]


class NotAvailable(TypedDict):
    """No match, not shared with the user, blocked, or any other reason. They all read the same,
    so a refusal tells the assistant nothing about the person."""

    status: Literal["not_available"]


class Unchecked(TypedDict):
    """Your store could not be read just now."""

    status: Literal["unchecked"]
    name: NotRequired[str]


PersonLookup: TypeAlias = FoundPerson | NotAvailable | Unchecked
"""What one person, as the assistant named them, comes to."""


class MemoryStore(Protocol):
    """Your storage, one method per tool: ``save``, ``recall``, ``find_people``, ``list_people`` and
    ``list_memories``. Leave one out and its tool is not offered. Each receives the context you
    pass when a tool runs: who the user is, a database handle, anything you need. A method may be
    plain or ``async``; with an ``async`` one, run the tools with ``await tools.acall(...)``.

    This protocol lists all five; a store with only some of them works too.
    """

    def save(self, context: Any, facts: list[FactToSave]) -> list[SaveOutcome]:
        """Keep these facts for the user, one outcome per fact in order. ``never_store`` facts
        never reach this method."""
        ...

    def recall(self, context: Any, question: str) -> list[OwnFact]:
        """The user's own facts that bear on ``question``, most relevant first."""
        ...

    def find_people(self, context: Any, people: list[str]) -> list[PersonLookup]:
        """Who each of ``people`` is, as the user named them, and what they shared with this user,
        one answer per name in order."""
        ...

    def list_people(self, context: Any) -> list[Person]:
        """Everyone the user may ask about."""
        ...

    def list_memories(self, context: Any, placement: Placement | None = None) -> list[OwnFact]:
        """Everything kept about the user, newest first, or only one placement."""
        ...
