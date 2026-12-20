"""The Python filter, with stand-in models: no model is ever called."""

from __future__ import annotations

import asyncio
import json
import time
from pathlib import Path
from typing import Any

import httpx
import pytest

from clonaar_memory.filter import (
    PROMPT_VERSION,
    SENSITIVE_CATEGORIES,
    SENSITIVITY_PROMPT,
    SHARING_PROMPT,
    AnthropicModel,
    AsyncAnthropicModel,
    AsyncFilter,
    AsyncOpenAICompatibleModel,
    Filter,
    MemoryVerdictCache,
    ModelRefusalError,
    OpenAICompatibleModel,
    decide,
    find_secret,
    verdict_key,
)

CASES = json.loads(
    (Path(__file__).resolve().parents[2] / "packages/filter/test-cases/secrets.json").read_text(
        "utf-8"
    )
)


@pytest.mark.parametrize(("statement", "kind"), CASES["found"])
def test_finds_the_secrets_the_typescript_filter_finds(statement: str, kind: str) -> None:
    assert find_secret(statement) == kind


@pytest.mark.parametrize("statement", CASES["left"])
def test_leaves_to_the_model_what_the_typescript_filter_leaves(statement: str) -> None:
    assert find_secret(statement) is None


def test_reads_the_typescript_filters_prompts() -> None:
    assert PROMPT_VERSION.isdigit()
    assert SENSITIVITY_PROMPT.startswith("You classify statements about a person.")
    assert "Share by default." in SHARING_PROMPT
    assert "health" in SENSITIVE_CATEGORIES


def test_uses_the_same_cache_keys_as_the_typescript_filter() -> None:
    # Computed by the TypeScript filter's
    # verdictKey('sharing', '11', '  Likes   JAZZ!! ', 'gpt-5.4-mini').
    assert (
        verdict_key("sharing", "11", "  Likes   JAZZ!! ", "gpt-5.4-mini")
        == "clonaar:filter:sharing:v11:a8368ba2937e6fada417b027e3b5f2d296ae50f9"
    )
    assert verdict_key("sharing", "11", "Likes jazz", "a") != verdict_key(
        "sharing", "11", "Likes jazz", "b"
    )


class StandIn:
    """Answers both checks from a table of statements; anything not in it gets no verdict."""

    name = "stand-in"

    def __init__(
        self,
        sensitivity: dict[str, dict[str, Any]] | None = None,
        sharing: dict[str, dict[str, Any]] | None = None,
        fail: bool = False,
    ) -> None:
        self.sensitivity = sensitivity or {}
        self.sharing = sharing or {}
        self.fail = fail
        self.calls: list[tuple[str, list[str]]] = []

    def complete(self, system: str, user: str) -> str:
        statements = [line.split("] ", 1)[1] for line in user.split("\n\n")]
        check = "sensitivity" if system == SENSITIVITY_PROMPT else "sharing"
        self.calls.append((check, statements))
        if self.fail:
            raise RuntimeError("down")
        table = self.sensitivity if check == "sensitivity" else self.sharing
        default = (
            {"categories": [], "confidence": "high", "never_store": False}
            if check == "sensitivity"
            else {"other": False, "share": True}
        )
        return json.dumps(
            {
                "verdicts": [
                    {"i": index + 1, **table.get(statement, default)}
                    for index, statement in enumerate(statements)
                ]
            }
        )


class AsyncStandIn(StandIn):
    def __init__(self, delay: float = 0, **kwargs: Any) -> None:
        super().__init__(**kwargs)
        self.delay = delay

    async def complete(self, system: str, user: str) -> str:  # type: ignore[override]
        await asyncio.sleep(self.delay)
        return super().complete(system, user)


def test_places_facts_as_the_two_checks_decide() -> None:
    model = StandIn(
        sensitivity={"Takes insulin daily": {"categories": ["health"], "confidence": "high"}},
        sharing={"Is paying off a car loan": {"other": False, "share": False, "reason": "debt"}},
    )
    decisions = Filter(model).place_many(
        ["Loves thriller movies", "Is paying off a car loan", "Takes insulin daily"]
    )

    assert [d.placement for d in decisions] == ["shared", "private", "private"]
    assert decisions[0].reasons == ()
    assert decisions[1].reasons == ({"kind": "kept_private", "note": "debt"},)
    assert decisions[2].reasons == ({"kind": "sensitive_category", "category": "health"},)
    # One request per check for the whole list.
    assert sorted(check for check, _ in model.calls) == ["sensitivity", "sharing"]


def test_refuses_a_recognised_secret_without_asking_the_model() -> None:
    model = StandIn()

    assert Filter(model).place("Bank PIN is 4821").placement == "never_store"
    assert model.calls == []


def test_keeps_everything_private_when_the_model_fails() -> None:
    decisions = Filter(StandIn(fail=True)).place_many(["Loves thriller movies", "Has a dog"])

    assert [d.placement for d in decisions] == ["private", "private"]
    assert {"kind": "check_failed", "check": "sharing"} in decisions[0].reasons


def test_an_unsure_or_someone_else_answer_stays_private() -> None:
    model = StandIn(
        sensitivity={"Goes to church": {"categories": [], "confidence": "low"}},
        sharing={"Friend Priya loves sushi": {"other": True, "share": True}},
    )
    church, priya = Filter(model).place_many(["Goes to church", "Friend Priya loves sushi"])

    assert church.reasons == ({"kind": "unsure", "check": "sensitivity"},)
    assert priya.reasons == ({"kind": "kept_private", "note": "about someone else"},)


def test_asks_each_statement_alone_when_a_batch_reply_does_not_line_up() -> None:
    class Muddled(StandIn):
        def complete(self, system: str, user: str) -> str:
            reply = super().complete(system, user)
            if "\n\n" in user:
                return json.dumps({"verdicts": json.loads(reply)["verdicts"][:1]})
            return reply

    model = Muddled()
    decisions = Filter(model).place_many(["Likes jazz", "Has a cat"])

    assert [d.placement for d in decisions] == ["shared", "shared"]
    assert len(model.calls) == 6  # a batch and two single requests, for each check


def test_asks_a_repeated_or_cached_statement_once() -> None:
    model = StandIn()
    cache = MemoryVerdictCache()
    privacy = Filter(model, cache=cache)

    privacy.place_many(["Likes jazz", "likes  jazz."])
    privacy.place("Likes jazz")

    assert len(model.calls) == 2
    assert len(cache) == 2


def test_reads_verdicts_the_typescript_filter_cached() -> None:
    cache = MemoryVerdictCache()
    statement = "Likes jazz"
    cache.set(
        verdict_key("sensitivity", PROMPT_VERSION, statement, "stand-in"),
        {"status": "decided", "categories": [], "confident": True, "neverStore": False},
    )
    cache.set(
        verdict_key("sharing", PROMPT_VERSION, statement, "stand-in"),
        {"status": "decided", "share": False, "reason": "kept quiet"},
    )
    model = StandIn()

    decision = Filter(model, cache=cache).place(statement)

    assert decision.reasons == ({"kind": "kept_private", "note": "kept quiet"},)
    assert model.calls == []


def test_decide_never_store_wins() -> None:
    decision = decide(
        {"status": "decided", "categories": ["health"], "confident": True, "neverStore": True},
        {"status": "decided", "share": True},
    )
    assert decision.placement == "never_store"


def test_rejects_empty_statements() -> None:
    with pytest.raises(TypeError):
        Filter(StandIn()).place_many(["Likes jazz", "  "])


@pytest.fixture
def anyio_backend() -> str:
    return "asyncio"


@pytest.mark.anyio
async def test_the_async_filter_places_facts() -> None:
    model = AsyncStandIn(
        sharing={"Is interviewing elsewhere": {"other": False, "share": False, "reason": "job"}}
    )
    decisions = await AsyncFilter(model).place_many(
        ["Loves thriller movies", "Is interviewing elsewhere", "CVV 123"]
    )

    assert [d.placement for d in decisions] == ["shared", "private", "never_store"]


@pytest.mark.anyio
async def test_the_async_filter_keeps_facts_private_past_its_time_limit() -> None:
    decision = await AsyncFilter(AsyncStandIn(delay=1), timeout=0.05).place("Loves jazz")

    assert decision.placement == "private"
    assert {"kind": "check_failed", "check": "sensitivity"} in decision.reasons


class Hangs:
    """A model that answers far too late."""

    name = "hangs"

    def complete(self, system: str, user: str) -> str:
        time.sleep(1)
        return "{}"


def test_the_filter_keeps_facts_private_past_its_time_limit() -> None:
    started = time.monotonic()
    decision = Filter(Hangs(), timeout=0.05).place("Loves jazz")

    assert time.monotonic() - started < 0.5
    assert decision.placement == "private"
    assert {"kind": "check_failed", "check": "sensitivity"} in decision.reasons


def test_the_filter_refuses_a_time_limit_that_is_not_positive() -> None:
    with pytest.raises(ValueError, match="timeout"):
        Filter(StandIn(), timeout=0)


def _openai_reply(message: dict[str, Any]) -> httpx.Response:
    return httpx.Response(200, json={"choices": [{"message": message}]})


def test_the_openai_compatible_model_sends_the_prompt() -> None:
    sent: list[httpx.Request] = []

    def handler(request: httpx.Request) -> httpx.Response:
        sent.append(request)
        return _openai_reply({"content": '{"verdicts":[]}'})

    model = OpenAICompatibleModel(
        "llama3.1",
        base_url="http://gpu-box:11434/v1/",
        client=httpx.Client(transport=httpx.MockTransport(handler)),
    )

    assert model.complete("Judge these.", "[1] Likes jazz") == '{"verdicts":[]}'
    assert model.name == "openai:llama3.1"
    assert str(sent[0].url) == "http://gpu-box:11434/v1/chat/completions"
    assert "authorization" not in sent[0].headers
    assert json.loads(sent[0].content) == {
        "model": "llama3.1",
        "messages": [
            {"role": "system", "content": "Judge these."},
            {"role": "user", "content": "[1] Likes jazz"},
        ],
        "response_format": {"type": "json_object"},
    }


def test_the_openai_compatible_model_raises_on_refusal_and_errors() -> None:
    refusing = OpenAICompatibleModel(
        "m",
        base_url="http://x/v1",
        client=httpx.Client(
            transport=httpx.MockTransport(lambda _: _openai_reply({"refusal": "no"}))
        ),
    )
    failing = OpenAICompatibleModel(
        "m",
        base_url="http://x/v1",
        client=httpx.Client(transport=httpx.MockTransport(lambda _: httpx.Response(500))),
    )

    with pytest.raises(ModelRefusalError):
        refusing.complete("s", "u")
    with pytest.raises(httpx.HTTPStatusError):
        failing.complete("s", "u")


def test_openai_needs_a_key(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("OPENAI_API_KEY", raising=False)
    with pytest.raises(ValueError, match="OPENAI_API_KEY"):
        OpenAICompatibleModel("gpt-5.4-mini")

    monkeypatch.setenv("OPENAI_API_KEY", "sk-test")
    assert OpenAICompatibleModel("gpt-5.4-mini")._headers == {"authorization": "Bearer sk-test"}


@pytest.mark.anyio
async def test_the_async_model_drives_the_async_filter() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        body = json.loads(request.content)
        sensitivity = body["messages"][0]["content"] == SENSITIVITY_PROMPT
        verdict = (
            {"i": 1, "categories": [], "confidence": "high", "never_store": False}
            if sensitivity
            else {"i": 1, "other": False, "share": True}
        )
        return _openai_reply({"content": json.dumps({"verdicts": [verdict]})})

    model = AsyncOpenAICompatibleModel(
        "m",
        base_url="http://x/v1",
        client=httpx.AsyncClient(transport=httpx.MockTransport(handler)),
    )

    assert (await AsyncFilter(model).place("Has a dog named Biscuit")).placement == "shared"


def _anthropic_reply(text: str, stop_reason: str = "end_turn") -> httpx.Response:
    return httpx.Response(
        200, json={"stop_reason": stop_reason, "content": [{"type": "text", "text": text}]}
    )


def test_the_anthropic_model_sends_the_prompt(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("ANTHROPIC_API_KEY", "sk-ant-test")
    sent: list[httpx.Request] = []

    def handler(request: httpx.Request) -> httpx.Response:
        sent.append(request)
        return _anthropic_reply('{"verdicts":[]}')

    model = AnthropicModel(
        "claude-haiku-5-5", client=httpx.Client(transport=httpx.MockTransport(handler))
    )

    assert model.complete("Judge these.", "[1] Likes jazz") == '{"verdicts":[]}'
    assert model.name == "anthropic:claude-haiku-5-5"
    assert str(sent[0].url) == "https://api.anthropic.com/v1/messages"
    assert sent[0].headers["x-api-key"] == "sk-ant-test"
    assert json.loads(sent[0].content) == {
        "model": "claude-haiku-5-5",
        "max_tokens": 16_000,
        "system": "Judge these.",
        "messages": [{"role": "user", "content": "[1] Likes jazz"}],
    }


def test_the_anthropic_model_needs_a_key_and_raises_on_refusal(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.delenv("ANTHROPIC_API_KEY", raising=False)
    with pytest.raises(ValueError, match="ANTHROPIC_API_KEY"):
        AnthropicModel("claude-haiku-5-5")

    refusing = AnthropicModel(
        "m",
        api_key="k",
        client=httpx.Client(
            transport=httpx.MockTransport(lambda _: _anthropic_reply("", "refusal"))
        ),
    )
    with pytest.raises(ModelRefusalError):
        refusing.complete("s", "u")


@pytest.mark.anyio
async def test_the_async_anthropic_model_drives_the_async_filter() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        body = json.loads(request.content)
        verdict = (
            {"i": 1, "categories": [], "confidence": "high", "never_store": False}
            if body["system"] == SENSITIVITY_PROMPT
            else {"i": 1, "other": False, "share": True}
        )
        return _anthropic_reply(json.dumps({"verdicts": [verdict]}))

    model = AsyncAnthropicModel(
        "m", api_key="k", client=httpx.AsyncClient(transport=httpx.MockTransport(handler))
    )

    assert (await AsyncFilter(model).place("Has a dog named Biscuit")).placement == "shared"


def test_on_error_hears_of_every_failed_request_and_a_broken_hook_is_harmless() -> None:
    class Broken:
        name = "broken"

        def complete(self, system: str, user: str) -> str:
            raise RuntimeError("401 invalid key")

    seen: list[str] = []

    def hook(error: BaseException, check: str) -> None:
        seen.append(f"{check}: {error}")
        raise ValueError("the hook itself broke")

    privacy = Filter(Broken(), on_error=hook)
    assert privacy.place("Likes jazz").placement == "private"
    assert privacy.relate_many(["Moved to Delhi"], ["Lives in Pune"])[0].relation == "separate"
    assert privacy.select_relevant("Dinner?", ["Is vegan"], 5) is None
    assert sorted(seen) == [
        "relation: 401 invalid key",
        "relevance: 401 invalid key",
        "sensitivity: 401 invalid key",
        "sharing: 401 invalid key",
    ]
