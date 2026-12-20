"""The one-request mode: the written rules in one prompt, with stand-in models."""

from __future__ import annotations

import asyncio
import json

import pytest

from clonaar_memory.filter import RULES_PROMPT, AsyncFilter, Filter


class RulesStandIn:
    name = "stand-in"

    def __init__(self, placements: dict[str, str], fail: bool = False) -> None:
        self.placements = placements
        self.fail = fail
        self.calls: list[tuple[str, str]] = []

    def complete(self, system: str, user: str) -> str:
        self.calls.append((system, user))
        if self.fail:
            raise RuntimeError("down")
        statements = [line.split("] ", 1)[1] for line in user.split("\n\n")]
        return json.dumps(
            {
                "verdicts": [
                    {"i": index + 1, "placement": self.placements.get(statement, "shared")}
                    for index, statement in enumerate(statements)
                ]
            }
        )


class AsyncRulesStandIn(RulesStandIn):
    async def complete(self, system: str, user: str) -> str:  # type: ignore[override]
        return super().complete(system, user)


FACTS = ["Is into thriller movies", "Is saving to pay off an education loan", "Bank PIN is 4821"]


def test_places_in_one_request_by_the_rules() -> None:
    model = RulesStandIn({"Is saving to pay off an education loan": "private"})
    decisions = Filter(model, mode="one_request").place_many(FACTS)
    assert [d.placement for d in decisions] == ["shared", "private", "never_store"]
    assert decisions[1].reasons == ({"kind": "by_the_rules"},)
    assert len(model.calls) == 1
    system, user = model.calls[0]
    assert system == RULES_PROMPT
    assert "4821" not in user


def test_the_async_filter_does_the_same() -> None:
    model = AsyncRulesStandIn({"Is saving to pay off an education loan": "private"})
    decisions = asyncio.run(AsyncFilter(model, mode="one_request").place_many(FACTS))
    assert [d.placement for d in decisions] == ["shared", "private", "never_store"]


def test_a_failed_or_unreadable_answer_keeps_it_private() -> None:
    errors: list[str] = []
    failed = Filter(
        RulesStandIn({}, fail=True),
        mode="one_request",
        on_error=lambda _error, check: errors.append(check),
    ).place("Loves jazz")
    assert failed.placement == "private"
    assert failed.reasons == ({"kind": "check_failed", "check": "rules"},)
    assert "rules" in errors
    odd = Filter(RulesStandIn({"Loves jazz": "public"}), mode="one_request").place("Loves jazz")
    assert odd.placement == "private"


def test_refuses_a_mode_it_does_not_know() -> None:
    with pytest.raises(ValueError, match="mode must be"):
        Filter(RulesStandIn({}), mode="fast")  # type: ignore[arg-type]
