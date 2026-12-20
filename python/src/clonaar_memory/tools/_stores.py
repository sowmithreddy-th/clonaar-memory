"""The two ready-made stores: ``InMemoryStore`` and ``SqliteStore``. Ports of the TypeScript
``createMemoryStore`` and ``createSqliteStore``, replaying the same test script
(``packages/tools/spec/store-scenario.json``). The context they read is the user's id, a string."""

from __future__ import annotations

import sqlite3
import threading
from collections.abc import Callable, Iterator
from contextlib import contextmanager
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path
from typing import Any, Literal, NotRequired, TypedDict

from ._rules import (
    DEFAULT_RECALL_LIMIT,
    by_name,
    check_id,
    check_recall_limit,
    pick_person,
    rank_for_recall,
    same_text,
    timestamp,
)
from ._types import FactToSave, OwnFact, Person, PersonLookup, Placement, SaveOutcome


class SnapshotFact(TypedDict):
    userId: str
    text: str
    placement: Placement
    savedAt: str
    replacedBy: NotRequired[str]
    """Set when a later fact replaced this one: kept, but out of every read."""


class Snapshot(TypedDict):
    """Everything a ready-made store holds, as plain JSON, in the same shape as the TypeScript
    stores' ``snapshot()``, so a snapshot moves between languages. Each share is
    ``{"from": ..., "to": ...}``."""

    version: Literal[1]
    people: list[Person]
    facts: list[SnapshotFact]
    shares: list[dict[str, str]]


def _now() -> datetime:
    return datetime.now(UTC)


class _ReadyMade:
    """What both stores share: the tool methods, written over three small reads."""

    def __init__(self, recall_limit: int, now: Callable[[], datetime]) -> None:
        self.recall_limit = check_recall_limit(recall_limit)
        self.now = now
        self._lock = threading.RLock()

    def _askable(self, user_id: str) -> list[Person]:
        raise NotImplementedError

    def _own(self, user_id: str) -> list[OwnFact]:
        raise NotImplementedError

    def recall(self, context: str, question: str) -> list[OwnFact]:
        with self._lock:
            mine = self._own(check_id(context, "A person id"))
        return rank_for_recall(mine, question, self.recall_limit)

    def find_people(self, context: str, people: list[str]) -> list[PersonLookup]:
        with self._lock:
            candidates = self._askable(check_id(context, "A person id"))
            answers: list[PersonLookup] = []
            for name in people:
                person = pick_person(candidates, name)
                if person is None:
                    answers.append({"status": "not_available"})
                    continue
                shared = [f["text"] for f in self._own(person["id"]) if f["placement"] == "shared"]
                answers.append(
                    {
                        "status": "found",
                        "id": person["id"],
                        "name": person["name"],
                        "shared": shared,
                    }
                )
            return answers

    def list_people(self, context: str) -> list[Person]:
        with self._lock:
            return self._askable(check_id(context, "A person id"))

    def list_memories(self, context: str, placement: Placement | None = None) -> list[OwnFact]:
        with self._lock:
            mine = self._own(check_id(context, "A person id"))
        return [f for f in mine if placement is None or f["placement"] == placement]


def _snapshot_fact(
    user_id: str, text: str, placement: Placement, saved_at: str, replaced_by: str | None
) -> SnapshotFact:
    fact = SnapshotFact(userId=user_id, text=text, placement=placement, savedAt=saved_at)
    if replaced_by is not None:
        fact["replacedBy"] = replaced_by
    return fact


@dataclass
class _Fact:
    user_id: str
    text: str
    placement: Placement
    saved_at: str
    replaced_by: str | None = None
    """Set when a later fact replaced this one: kept, but out of every read."""


class InMemoryStore(_ReadyMade):
    """A ready-made store, so the tools work in a minute with no database: people, their facts and
    who shares with whom.

    It keeps everything in memory, and everything is lost when the process exits. It is for trying
    the tools, for tests and for demos. To keep facts in a file, use ``SqliteStore``; for a
    production app, write the five methods of ``MemoryStore`` over your own database. The tools
    cannot tell the difference.

        store = InMemoryStore()
        store.add_person("sam", "Sam")
        store.share("sam", "ravi")  # what Sam saves as shared, Ravi's assistant may read
        tools = memory_tools("Acme", store=store, filter=privacy)
        tools.call(name, tool_input, "ravi")
    """

    def __init__(
        self,
        *,
        from_snapshot: Snapshot | None = None,
        recall_limit: int = DEFAULT_RECALL_LIMIT,
        now: Callable[[], datetime] = _now,
    ) -> None:
        super().__init__(recall_limit, now)
        self._people: dict[str, str] = {}
        self._facts: list[_Fact] = []
        self._shares_with: dict[str, set[str]] = {}
        if from_snapshot is not None:
            if from_snapshot.get("version") != 1:
                raise ValueError("Unknown snapshot version.")
            for person in from_snapshot["people"]:
                self._people[check_id(person["id"], "A person id")] = person["name"]
            for fact in from_snapshot["facts"]:
                user = self._ensure(fact["userId"])
                self._facts.append(
                    _Fact(
                        user,
                        fact["text"],
                        fact["placement"],
                        fact["savedAt"],
                        fact.get("replacedBy"),
                    )
                )
            for share in from_snapshot["shares"]:
                self._add_share(self._ensure(share["from"]), self._ensure(share["to"]))

    def _ensure(self, person_id: str) -> str:
        key = check_id(person_id, "A person id")
        self._people.setdefault(key, key)
        return key

    def _add_share(self, sharer: str, reader: str) -> None:
        self._shares_with.setdefault(reader, set()).add(sharer)

    def _askable(self, user_id: str) -> list[Person]:
        ids = [i for i in self._shares_with.get(user_id, set()) if i != user_id]
        return sorted((Person(id=i, name=self._people.get(i, i)) for i in ids), key=by_name)

    def _own(self, user_id: str) -> list[OwnFact]:
        # Newest first; facts saved together keep the later one first.
        mine = [f for f in reversed(self._facts) if f.user_id == user_id and f.replaced_by is None]
        mine.sort(key=lambda f: f.saved_at, reverse=True)
        return [OwnFact(text=f.text, placement=f.placement, saved_at=f.saved_at) for f in mine]

    def add_person(self, person_id: str, name: str) -> None:
        """Adds someone, or renames them. Unknown ids are also added when first used."""
        with self._lock:
            self._people[self._ensure(person_id)] = check_id(name, "A name")

    def share(self, sharer: str, reader: str) -> None:
        """Lets ``reader`` ask about ``sharer``: their assistant may read the facts ``sharer`` saved
        as shared, never the private ones. One way only; call it twice for both ways."""
        with self._lock:
            a, b = self._ensure(sharer), self._ensure(reader)
            if a == b:
                raise ValueError("A person cannot share with themselves.")
            self._add_share(a, b)

    def stop_sharing(self, sharer: str, reader: str) -> None:
        """Undoes ``share(sharer, reader)``. From then on ``sharer`` reads as not available."""
        with self._lock:
            sharers = self._shares_with.get(check_id(reader, "A person id"), set())
            sharers.discard(check_id(sharer, "A person id"))

    def forget(self, user_id: str, text: str) -> bool:
        """Deletes one of a person's facts, with any copy of it set aside by a later fact. Returns
        whether there was such a fact."""
        with self._lock:
            key = check_id(user_id, "A person id")
            wanted = same_text(text)
            before = len(self._facts)
            self._facts = [
                f for f in self._facts if not (f.user_id == key and same_text(f.text) == wanted)
            ]
            return len(self._facts) < before

    def snapshot(self) -> Snapshot:
        """Everything in the store, as plain JSON: to keep, to move, or to pass back as
        ``InMemoryStore(from_snapshot=...)``."""
        with self._lock:
            return Snapshot(
                version=1,
                people=[Person(id=i, name=n) for i, n in self._people.items()],
                facts=[
                    _snapshot_fact(f.user_id, f.text, f.placement, f.saved_at, f.replaced_by)
                    for f in self._facts
                ],
                shares=[
                    {"from": sharer, "to": reader}
                    for reader, sharers in self._shares_with.items()
                    for sharer in sharers
                ],
            )

    def _in_use(self, user_id: str, text: str) -> _Fact | None:
        wanted = same_text(text)
        return next(
            (
                f
                for f in self._facts
                if f.user_id == user_id and f.replaced_by is None and same_text(f.text) == wanted
            ),
            None,
        )

    def save(self, context: str, facts: list[FactToSave]) -> list[SaveOutcome]:
        with self._lock:
            key = self._ensure(context)
            saved_at = timestamp(self.now())
            outcomes: list[SaveOutcome] = []
            for fact in facts:
                wanted = same_text(fact["text"])
                replaced: str | None = None
                old = self._in_use(key, fact["replaces"]) if "replaces" in fact else None
                if old is not None and same_text(old.text) != wanted:
                    old.replaced_by = fact["text"]
                    replaced = old.text
                kept = self._in_use(key, fact["text"])
                if kept is not None:
                    if fact["placement"] == "private":
                        kept.placement = "private"
                    outcomes.append(SaveOutcome(status="already", placement=kept.placement))
                    continue
                # A fact set aside earlier and said again comes back as the newest one.
                self._facts = [
                    f
                    for f in self._facts
                    if not (
                        f.user_id == key
                        and f.replaced_by is not None
                        and same_text(f.text) == wanted
                    )
                ]
                self._facts.append(_Fact(key, fact["text"], fact["placement"], saved_at))
                outcomes.append(
                    SaveOutcome(status="stored", replaced=replaced)
                    if replaced is not None
                    else SaveOutcome(status="stored")
                )
            return outcomes


_SCHEMA_VERSION = 2

# Each step brings a file one schema version forward.
_UPGRADES = {1: "ALTER TABLE facts ADD COLUMN replaced_by TEXT"}

# The same tables as the TypeScript createSqliteStore, so one file opens from either language.
# STRICT needs SQLite 3.37; on an older SQLite the tables are made without it.
_TABLES = (
    """CREATE TABLE people (
    id   TEXT PRIMARY KEY,
    name TEXT NOT NULL
  ){strict}""",
    """CREATE TABLE facts (
    seq       INTEGER PRIMARY KEY,
    user_id   TEXT NOT NULL REFERENCES people (id),
    text      TEXT NOT NULL,
    text_key  TEXT NOT NULL,
    placement TEXT NOT NULL CHECK (placement IN ('shared', 'private')),
    saved_at  TEXT NOT NULL,
    replaced_by TEXT,
    UNIQUE (user_id, text_key)
  ){strict}""",
    "CREATE INDEX facts_newest ON facts (user_id, saved_at DESC, seq DESC)",
    """CREATE TABLE shares (
    from_id TEXT NOT NULL REFERENCES people (id),
    to_id   TEXT NOT NULL REFERENCES people (id),
    PRIMARY KEY (to_id, from_id),
    CHECK (from_id <> to_id)
  ){strict_comma} WITHOUT ROWID""",
)


class SqliteStore(_ReadyMade):
    """A ready-made store that keeps everything in one SQLite file, so facts survive a restart. It
    needs nothing installed (Python's own ``sqlite3``) and behaves exactly like ``InMemoryStore``.
    The file has the same tables as the TypeScript ``createSqliteStore``, so either language opens
    it.

    It suits an app on one server, a prototype that should remember, or a local tool. When you
    outgrow it, write the five methods of ``MemoryStore`` over your own database; this class is
    short and is meant to be read as an example of exactly that.

        with SqliteStore("memories.db") as store:  # created if missing; ":memory:" for tests
            ...
    """

    def __init__(
        self,
        path: str | Path,
        *,
        recall_limit: int = DEFAULT_RECALL_LIMIT,
        now: Callable[[], datetime] = _now,
    ) -> None:
        super().__init__(recall_limit, now)
        name = str(path)
        if not name:
            raise TypeError('path must name a database file, or be ":memory:".')
        self._db = sqlite3.connect(name, isolation_level=None, check_same_thread=False)
        self._db.row_factory = sqlite3.Row
        self._db.execute("PRAGMA foreign_keys = ON")
        self._db.execute("PRAGMA busy_timeout = 5000")
        if name != ":memory:":
            self._db.execute("PRAGMA journal_mode = WAL")
        (version,) = self._db.execute("PRAGMA user_version").fetchone()
        if version == 0:
            strict = sqlite3.sqlite_version_info >= (3, 37, 0)
            fill = {
                "strict": " STRICT" if strict else "",
                "strict_comma": " STRICT," if strict else "",
            }
            with self._transaction():
                for table in _TABLES:
                    self._db.execute(table.format(**fill))
                self._db.execute(f"PRAGMA user_version = {_SCHEMA_VERSION}")
        elif version < _SCHEMA_VERSION:
            with self._transaction():
                for step in range(version, _SCHEMA_VERSION):
                    self._db.execute(_UPGRADES[step])
                self._db.execute(f"PRAGMA user_version = {_SCHEMA_VERSION}")
        elif version != _SCHEMA_VERSION:
            self._db.close()
            raise RuntimeError(
                f"{name} was made by a newer version of clonaar-memory (schema {version}); "
                "upgrade to open it."
            )

    @contextmanager
    def _transaction(self) -> Iterator[None]:
        with self._lock:
            self._db.execute("BEGIN IMMEDIATE")
            try:
                yield
            except BaseException:
                self._db.execute("ROLLBACK")
                raise
            self._db.execute("COMMIT")

    def _run(self, sql: str, *params: Any) -> sqlite3.Cursor:
        return self._db.execute(sql, params)

    def _ensure(self, person_id: str) -> str:
        key = check_id(person_id, "A person id")
        self._run("INSERT INTO people (id, name) VALUES (?, ?) ON CONFLICT DO NOTHING", key, key)
        return key

    def _askable(self, user_id: str) -> list[Person]:
        rows = self._run(
            "SELECT p.id, p.name FROM shares s JOIN people p ON p.id = s.from_id WHERE s.to_id = ?",
            user_id,
        )
        return sorted((Person(id=r["id"], name=r["name"]) for r in rows), key=by_name)

    def _own(self, user_id: str) -> list[OwnFact]:
        rows = self._run(
            "SELECT text, placement, saved_at FROM facts WHERE user_id = ? "
            "AND replaced_by IS NULL ORDER BY saved_at DESC, seq DESC",
            user_id,
        )
        return [
            OwnFact(text=r["text"], placement=r["placement"], saved_at=r["saved_at"]) for r in rows
        ]

    def add_person(self, person_id: str, name: str) -> None:
        """Adds someone, or renames them. Unknown ids are also added when first used."""
        with self._lock:
            self._run(
                "INSERT INTO people (id, name) VALUES (?, ?) "
                "ON CONFLICT (id) DO UPDATE SET name = excluded.name",
                check_id(person_id, "A person id"),
                check_id(name, "A name"),
            )

    def share(self, sharer: str, reader: str) -> None:
        """Lets ``reader`` ask about ``sharer``. One way only; call it twice for both ways."""
        a, b = check_id(sharer, "A person id"), check_id(reader, "A person id")
        if a == b:
            raise ValueError("A person cannot share with themselves.")
        with self._transaction():
            self._ensure(a)
            self._ensure(b)
            self._run(
                "INSERT INTO shares (from_id, to_id) VALUES (?, ?) ON CONFLICT DO NOTHING", a, b
            )

    def stop_sharing(self, sharer: str, reader: str) -> None:
        """Undoes ``share(sharer, reader)``. From then on ``sharer`` reads as not available."""
        with self._lock:
            self._run(
                "DELETE FROM shares WHERE from_id = ? AND to_id = ?",
                check_id(sharer, "A person id"),
                check_id(reader, "A person id"),
            )

    def forget(self, user_id: str, text: str) -> bool:
        """Deletes one of a person's facts, with any copy of it set aside by a later fact. Returns
        whether there was such a fact."""
        with self._lock:
            cursor = self._run(
                "DELETE FROM facts WHERE user_id = ? AND text_key = ?",
                check_id(user_id, "A person id"),
                same_text(text),
            )
            return cursor.rowcount > 0

    def snapshot(self) -> Snapshot:
        """Everything in the file, as plain JSON, in the same shape as ``InMemoryStore``'s."""
        with self._lock:
            people = self._run("SELECT id, name FROM people ORDER BY rowid").fetchall()
            facts = self._run(
                "SELECT user_id, text, placement, saved_at, replaced_by FROM facts ORDER BY seq"
            ).fetchall()
            shares = self._run("SELECT from_id, to_id FROM shares").fetchall()
        return Snapshot(
            version=1,
            people=[Person(id=r["id"], name=r["name"]) for r in people],
            facts=[
                _snapshot_fact(
                    r["user_id"], r["text"], r["placement"], r["saved_at"], r["replaced_by"]
                )
                for r in facts
            ],
            shares=[{"from": r["from_id"], "to": r["to_id"]} for r in shares],
        )

    def close(self) -> None:
        """Closes the file. The store cannot be used afterwards."""
        self._db.close()

    def __enter__(self) -> SqliteStore:
        return self

    def __exit__(self, *_: object) -> None:
        self.close()

    def save(self, context: str, facts: list[FactToSave]) -> list[SaveOutcome]:
        saved_at = timestamp(self.now())
        with self._transaction():
            key = self._ensure(context)
            outcomes: list[SaveOutcome] = []
            for fact in facts:
                text_key = same_text(fact["text"])
                set_aside = 0
                if "replaces" in fact and same_text(fact["replaces"]) != text_key:
                    set_aside = self._run(
                        "UPDATE facts SET replaced_by = ? "
                        "WHERE user_id = ? AND text_key = ? AND replaced_by IS NULL",
                        fact["text"],
                        key,
                        same_text(fact["replaces"]),
                    ).rowcount
                kept = self._run(
                    "SELECT placement FROM facts "
                    "WHERE user_id = ? AND text_key = ? AND replaced_by IS NULL",
                    key,
                    text_key,
                ).fetchone()
                if kept is not None:
                    placement = kept["placement"]
                    if fact["placement"] == "private":
                        placement = "private"
                        self._run(
                            "UPDATE facts SET placement = 'private' "
                            "WHERE user_id = ? AND text_key = ? AND replaced_by IS NULL",
                            key,
                            text_key,
                        )
                    outcomes.append(SaveOutcome(status="already", placement=placement))
                    continue
                # A fact set aside earlier and said again comes back as the newest one.
                self._run(
                    "DELETE FROM facts "
                    "WHERE user_id = ? AND text_key = ? AND replaced_by IS NOT NULL",
                    key,
                    text_key,
                )
                self._run(
                    "INSERT INTO facts (user_id, text, text_key, placement, saved_at) "
                    "VALUES (?, ?, ?, ?, ?)",
                    key,
                    fact["text"],
                    text_key,
                    fact["placement"],
                    saved_at,
                )
                if set_aside > 0:
                    outcomes.append(SaveOutcome(status="stored", replaced=fact["replaces"]))
                else:
                    outcomes.append(SaveOutcome(status="stored"))
            return outcomes
