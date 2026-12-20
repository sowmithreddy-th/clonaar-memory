"""The ready-made stores and running the tools, against the script the TypeScript tests replay."""

from __future__ import annotations

import asyncio
import json
import sqlite3
from collections.abc import Callable, Sequence
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any

import pytest

from clonaar_memory.filter import AsyncFilter, Filter, PlacementDecision, Relation
from clonaar_memory.tools import (
    FactToSave,
    InMemoryStore,
    PersonLookup,
    SqliteStore,
    answering_rules,
    memory_tools,
)

_SCRIPT = (
    Path(__file__).resolve().parents[2] / "packages" / "tools" / "spec" / "store-scenario.json"
)


def _clock() -> Callable[[], datetime]:
    moment = [datetime(2026, 12, 1, tzinfo=UTC)]

    def now() -> datetime:
        moment[0] += timedelta(seconds=1)
        return moment[0]

    return now


def _expand(value: Any) -> Any:
    """``how_to_answer: {answering_rules_for: name}`` stands for the rules for that name."""
    if isinstance(value, list):
        return [_expand(item) for item in value]
    if isinstance(value, dict):
        if isinstance(value.get("answering_rules_for"), str):
            return answering_rules(value["answering_rules_for"])
        return {key: _expand(item) for key, item in value.items()}
    return value


def _as_typescript(value: Any) -> Any:
    """Python's ``saved_at`` is TypeScript's ``savedAt``."""
    if isinstance(value, list):
        return [_as_typescript(item) for item in value]
    if isinstance(value, dict):
        return {("savedAt" if k == "saved_at" else k): _as_typescript(v) for k, v in value.items()}
    return value


STORES: list[tuple[str, Callable[[], InMemoryStore | SqliteStore]]] = [
    ("InMemoryStore", lambda: InMemoryStore(now=_clock())),
    ("SqliteStore", lambda: SqliteStore(":memory:", now=_clock())),
]


@pytest.mark.parametrize(("_name", "make"), STORES)
def test_replays_the_shared_script(_name: str, make: Callable[[], Any]) -> None:
    if not _SCRIPT.exists():
        pytest.skip("The shared script lives in the repository, not the package.")
    store = make()
    tools = memory_tools("Acme", store=store)
    steps = json.loads(_SCRIPT.read_text("utf-8"))["steps"]
    for index, step in enumerate(steps):
        at = f"step {index + 1} ({step['op']})"
        user = step.get("user", "")
        a, b = (step.get("args") or ["", ""])[:2] if step.get("args") else ("", "")
        op = step["op"]
        if op == "addPerson":
            store.add_person(a, b)
            continue
        if op == "share":
            store.share(a, b)
            continue
        if op == "stopSharing":
            store.stop_sharing(a, b)
            continue
        got: Any
        if op == "forget":
            got = store.forget(a, b)
        elif op == "save":
            got = store.save(user, step["facts"])
        elif op == "findPeople":
            got = store.find_people(user, step["names"])
        elif op == "recall":
            got = store.recall(user, step["question"])
        elif op == "listPeople":
            got = store.list_people(user)
        elif op == "listMemories":
            got = store.list_memories(user, step.get("placement"))
        elif op == "call":
            result = tools.call(step["name"], step["input"], user)
            got = {"isError": result.is_error, "value": result.value}
        else:
            raise AssertionError(f"{at}: unknown op")
        assert _as_typescript(got) == _expand(step["expect"]), at
    if isinstance(store, SqliteStore):
        store.close()


def _decide(text: str) -> PlacementDecision:
    if "PIN" in text:
        return PlacementDecision("never_store", ())
    if "loan" in text:
        return PlacementDecision("private", ())
    return PlacementDecision("shared", ())


class _KeywordFilter:
    """Decides by keyword, so tests need no model."""

    def __init__(self, relevant: Callable[[str, str], bool | None] | None = None) -> None:
        self.relevant = relevant

    def place_many(self, texts: Sequence[str]) -> list[PlacementDecision]:
        return [_decide(text) for text in texts]

    def select_relevant(
        self, question: str, facts: Sequence[str], max_facts: int
    ) -> list[int] | None:
        picked = []
        for index, fact in enumerate(facts):
            verdict = self.relevant(question, fact) if self.relevant else True
            if verdict is None:
                return None
            if verdict:
                picked.append(index)
        return picked[:max_facts]


def _people_store() -> InMemoryStore:
    store = InMemoryStore()
    store.add_person("sam", "Sam")
    store.share("sam", "ravi")
    return store


def test_a_never_store_fact_is_not_kept_and_a_private_one_is_never_asked_about() -> None:
    store = _people_store()
    tools = memory_tools("Acme", store=store, filter=_KeywordFilter())
    saved = tools.call(
        "save_memories",
        {
            "statements": [
                "Can't handle spicy food",
                "Is paying off a student loan",
                "Bank PIN is 4821",
            ]
        },
        "sam",
    )
    assert saved.value["results"] == [
        {"statement": "Can't handle spicy food", "saved": True, "placement": "shared"},
        {"statement": "Is paying off a student loan", "saved": True, "placement": "private"},
        {"statement": "Bank PIN is 4821", "saved": False, "reason": "must not be stored"},
    ]
    asked = tools.call("ask_about_people", {"people": ["Sam"], "question": "Dinner?"}, "ravi")
    assert asked.value["people"][0]["shared"] == ["Can't handle spicy food"]


def test_sends_only_the_facts_that_bear_on_the_question() -> None:
    store = _people_store()
    store.save(
        "sam",
        [
            FactToSave(text="Supports Arsenal", placement="shared"),
            FactToSave(text="Can't handle spicy food", placement="shared"),
        ],
    )
    tools = memory_tools(
        "Acme", store=store, filter=_KeywordFilter(lambda _q, fact: "food" in fact)
    )
    asked = tools.call("ask_about_people", {"people": ["Sam"], "question": "Dinner?"}, "ravi")
    assert asked.value["people"][0]["shared"] == ["Can't handle spicy food"]


def test_a_failed_relevance_check_says_it_could_not_check() -> None:
    store = _people_store()
    store.save("sam", [FactToSave(text="Supports Arsenal", placement="shared")])
    tools = memory_tools("Acme", store=store, filter=_KeywordFilter(lambda _q, _f: None))
    asked = tools.call("ask_about_people", {"people": ["Sam"], "question": "Dinner?"}, "ravi")
    answer = asked.value["people"][0]
    assert "shared" not in answer
    assert answer["could_not_check"].startswith("Acme could not check what Sam shared")


def test_a_store_that_fails_gives_a_short_error_and_logs_it(
    caplog: pytest.LogCaptureFixture,
) -> None:
    class Broken:
        def recall(self, context: str, question: str) -> list[Any]:
            raise RuntimeError("database down: secret detail")

    tools = memory_tools("Acme", store=Broken())
    result = tools.call("recall_my_memories", {"question": "Anything?"}, "ravi")
    assert result.is_error
    assert result.value == {"error": "internal", "detail": "Something went wrong."}
    assert "database down" in caplog.text


def test_a_store_must_answer_once_per_item() -> None:
    class Short:
        def find_people(self, context: str, people: list[str]) -> list[PersonLookup]:
            return []

    tools = memory_tools("Acme", store=Short())
    result = tools.call("ask_about_people", {"people": ["Sam"], "question": "Dinner?"}, "ravi")
    assert result.value["error"] == "internal"


def test_offers_only_the_tools_the_store_has() -> None:
    class RecallOnly:
        def recall(self, context: str, question: str) -> list[Any]:
            return []

    tools = memory_tools("Acme", store=RecallOnly())
    assert [t.name for t in tools.definitions] == ["recall_my_memories"]
    with pytest.raises(ValueError, match="does not implement"):
        memory_tools("Acme", store=RecallOnly(), offer=["save"])
    with pytest.raises(TypeError, match="none of the tools"):
        memory_tools("Acme", store=object())


def test_runs_async_stores_and_filters_with_acall() -> None:
    class AsyncStore:
        def __init__(self) -> None:
            self.inner = _people_store()

        async def save(self, context: str, facts: list[FactToSave]) -> Any:
            await asyncio.sleep(0)
            return self.inner.save(context, facts)

        async def find_people(self, context: str, people: list[str]) -> Any:
            await asyncio.sleep(0)
            return self.inner.find_people(context, people)

    class AsyncKeywordFilter(_KeywordFilter):
        async def place_many(self, texts: Sequence[str]) -> list[PlacementDecision]:  # type: ignore[override]
            return super().place_many(texts)

    tools = memory_tools("Acme", store=AsyncStore(), filter=AsyncKeywordFilter())

    async def run() -> None:
        await tools.acall("save_memories", {"statements": ["Loves good bread"]}, "sam")
        asked = await tools.acall(
            "ask_about_people", {"people": ["Sam", "Lena"], "question": "Dinner?"}, "ravi"
        )
        assert asked.value["people"][0]["shared"] == ["Loves good bread"]
        assert asked.value["people"][1] == {"person": "Lena", "available": False}

    asyncio.run(run())
    with pytest.raises(TypeError, match="acall"):
        tools.call("ask_about_people", {"people": ["Sam"], "question": "Dinner?"}, "ravi")


def test_tools_without_a_store_cannot_run() -> None:
    tools = memory_tools("Acme", offer=["recall"])
    with pytest.raises(TypeError, match="without a store"):
        tools.call("recall_my_memories", {"question": "x"}, "ravi")


def test_a_snapshot_moves_between_stores() -> None:
    first = SqliteStore(":memory:")
    first.add_person("sam", "Sam")
    first.share("sam", "ravi")
    first.save("sam", [FactToSave(text="Supports Arsenal", placement="shared")])
    again = InMemoryStore(from_snapshot=json.loads(json.dumps(first.snapshot())))
    assert again.find_people("ravi", ["Sam"]) == [
        {"status": "found", "id": "sam", "name": "Sam", "shared": ["Supports Arsenal"]}
    ]
    assert again.snapshot() == first.snapshot()
    first.close()


def test_the_file_keeps_everything_across_a_restart(tmp_path: Path) -> None:
    path = tmp_path / "memories.db"
    with SqliteStore(path) as first:
        first.add_person("sam", "Sam")
        first.share("sam", "ravi")
        first.save(
            "sam",
            [
                FactToSave(text="Can't handle spicy food", placement="shared"),
                FactToSave(text="Is paying off a student loan", placement="private"),
            ],
        )
        before = first.snapshot()
    with SqliteStore(path) as again:
        assert again.snapshot() == before
        assert again.find_people("ravi", ["Sam"])[0] == {
            "status": "found",
            "id": "sam",
            "name": "Sam",
            "shared": ["Can't handle spicy food"],
        }
        assert again.save(
            "sam", [FactToSave(text="can't handle spicy food.", placement="shared")]
        ) == [{"status": "already", "placement": "shared"}]


def test_refuses_a_file_from_a_newer_version_and_leaves_it_alone(tmp_path: Path) -> None:
    path = tmp_path / "memories.db"
    db = sqlite3.connect(path)
    db.execute("PRAGMA user_version = 99")
    db.close()
    with pytest.raises(RuntimeError, match="newer version"):
        SqliteStore(path)
    db = sqlite3.connect(path)
    assert db.execute("PRAGMA user_version").fetchone() == (99,)
    db.close()


def test_a_save_is_written_all_at_once_or_not_at_all() -> None:
    with SqliteStore(":memory:") as store:
        _save_bad(store)


def _save_bad(store: SqliteStore) -> None:
    bad: list[Any] = [
        {"text": "Supports Arsenal", "placement": "shared"},
        {"text": "Bad row", "placement": "public"},
    ]
    with pytest.raises(sqlite3.IntegrityError):
        store.save("sam", bad)
    assert store.list_memories("sam", None) == []


def test_refuses_bad_ids_and_options() -> None:
    store = InMemoryStore()
    with pytest.raises(ValueError, match="themselves"):
        store.share("sam", "sam")
    with pytest.raises(TypeError):
        store.add_person(" ", "X")
    with pytest.raises(ValueError, match="recall_limit"):
        InMemoryStore(recall_limit=0)
    with pytest.raises(TypeError):
        SqliteStore("")


class _FakeModel:
    def __init__(self, reply: str | Exception) -> None:
        self.reply = reply
        self.asked: list[str] = []

    @property
    def name(self) -> str:
        return "fake"

    def complete(self, system: str, user: str) -> str:
        self.asked.append(user)
        if isinstance(self.reply, Exception):
            raise self.reply
        return self.reply


def test_the_filter_picks_the_facts_that_help_and_fails_closed() -> None:
    reply = json.dumps(
        {
            "facts": [
                {"fact": 1, "helps": False},
                {"fact": 2, "helps": True},
                {"fact": 9, "helps": True},
            ]
        }
    )
    model = _FakeModel(reply)
    picked = Filter(model).select_relevant("A gift?", ["Supports Arsenal", "Loves  gardening"], 5)
    assert picked == [1]
    assert model.asked == ["QUESTION: A gift?\n\nFACT 1: Supports Arsenal\nFACT 2: Loves gardening"]
    assert Filter(_FakeModel("not json")).select_relevant("A gift?", ["x"], 5) is None
    assert Filter(_FakeModel(RuntimeError("down"))).select_relevant("A gift?", ["x"], 5) is None
    assert Filter(_FakeModel(reply)).select_relevant("A gift?", [], 5) == []


def test_the_async_filter_picks_the_same() -> None:
    class AsyncFake:
        name = "fake"

        async def complete(self, system: str, user: str) -> str:
            return '{"facts": [{"fact": 1, "helps": true}]}'

    picked = asyncio.run(AsyncFilter(AsyncFake()).select_relevant("Dinner?", ["Is vegan"], 5))
    assert picked == [0]


class _RelatingFilter(_KeywordFilter):
    """'Moved to X' updates an earlier 'Lives in Y'; the same words again are the same fact."""

    def relate_many(self, texts: Sequence[str], earlier: Sequence[str]) -> list[Relation]:
        out = []
        for text in texts:
            same = [i for i, e in enumerate(earlier) if e.lower() == text.lower()]
            home = [i for i, e in enumerate(earlier) if e.startswith("Lives in")]
            if same:
                out.append(Relation("same", same[0]))
            elif text.startswith("Moved to") and home:
                out.append(Relation("updates", home[0]))
            else:
                out.append(Relation("separate"))
        return out


@pytest.mark.parametrize(("_name", "make"), STORES)
def test_a_changed_fact_sets_its_earlier_version_aside(_name: str, make: Callable[[], Any]) -> None:
    store = make()
    tools = memory_tools("Acme", store=store, filter=_RelatingFilter())
    tools.call("save_memories", {"statements": ["Lives in Chicago", "Loves jazz"]}, "sam")
    moved = tools.call("save_memories", {"statements": ["Moved to Denver", "Loves jazz"]}, "sam")
    assert moved.value["results"] == [
        {
            "statement": "Moved to Denver",
            "saved": True,
            "placement": "shared",
            "replaced": "Lives in Chicago",
        },
        {"statement": "Loves jazz", "saved": True, "placement": "shared", "alreadySaved": True},
    ]
    assert sorted(f["text"] for f in store.list_memories("sam")) == [
        "Loves jazz",
        "Moved to Denver",
    ]
    if isinstance(store, SqliteStore):
        store.close()


def test_the_filter_relates_new_facts_to_earlier_ones_and_fails_to_separate() -> None:
    reply = json.dumps(
        {
            "results": [
                {"new": 1, "relation": "updates", "earlier": 1},
                {"new": 2, "relation": "same", "earlier": 9},
            ]
        }
    )
    model = _FakeModel(reply)
    relations = Filter(model).relate_many(["Moved to Denver", "Likes tea"], ["Lives in Chicago"])
    assert relations == [Relation("updates", 0), Relation("separate")]
    assert "EARLIER 1: Lives in Chicago" in model.asked[0]
    assert "NEW 2: Likes tea" in model.asked[0]
    failed = Filter(_FakeModel(RuntimeError("down"))).relate_many(["a"], ["b"])
    assert failed == [Relation("separate")]


def test_a_missing_entry_is_never_read_as_another_facts_answer() -> None:
    skipped = json.dumps(
        {
            "results": [
                {"new": 1, "relation": "separate"},
                {"new": 3, "relation": "updates", "earlier": 2},
            ]
        }
    )
    relations = Filter(_FakeModel(skipped)).relate_many(
        ["Likes tea", "Has a cat", "Moved to Delhi"], ["Has a dog", "Lives in Pune"]
    )
    assert relations == [Relation("separate"), Relation("separate"), Relation("updates", 1)]
    short = json.dumps({"results": [{"relation": "updates", "earlier": 1}]})
    assert Filter(_FakeModel(short)).relate_many(
        ["Moved to Delhi", "Likes tea"], ["Lives in Pune"]
    ) == [
        Relation("separate"),
        Relation("separate"),
    ]


class _RewordingFilter(_KeywordFilter):
    """'quietly' and 'bank' read as private; anything about a job or money repeats fact 1."""

    def place_many(self, texts: Sequence[str]) -> list[PlacementDecision]:
        return [
            PlacementDecision(
                placement="private" if "quietly" in t or "bank" in t else "shared", reasons=()
            )
            for t in texts
        ]

    def relate_many(self, texts: Sequence[str], earlier: Sequence[str]) -> list[Relation]:
        return [
            Relation("same", 0) if "job" in t or "money" in t else Relation("separate")
            for t in texts
        ]


def test_a_stricter_verdict_is_never_lost_when_a_fact_is_said_again() -> None:
    store = InMemoryStore()
    tools = memory_tools("Acme", store=store, filter=_RewordingFilter())
    tools.call("save_memories", {"statements": ["Is looking for a new job"]}, "sam")
    stricter = tools.call("save_memories", {"statements": ["Is quietly job hunting"]}, "sam")
    assert stricter.value["results"] == [
        {
            "statement": "Is quietly job hunting",
            "saved": True,
            "placement": "private",
            "replaced": "Is looking for a new job",
        }
    ]
    assert [(f["text"], f["placement"]) for f in store.list_memories("sam")] == [
        ("Is quietly job hunting", "private")
    ]
    tools.call("save_memories", {"statements": ["Has bank trouble"]}, "ana")
    looser = tools.call("save_memories", {"statements": ["Has money worries"]}, "ana")
    assert looser.value["results"] == [
        {
            "statement": "Has money worries",
            "saved": True,
            "placement": "private",
            "alreadySaved": True,
        }
    ]


def test_refuses_limits_that_are_not_positive_whole_numbers() -> None:
    with pytest.raises(ValueError, match="max_people"):
        memory_tools("Acme", store=InMemoryStore(), max_people=0)
    with pytest.raises(ValueError, match="max_facts"):
        memory_tools("Acme", store=InMemoryStore(), max_facts=-1)
