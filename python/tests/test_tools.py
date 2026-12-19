from __future__ import annotations

import json
from importlib.resources import files
from typing import Any

import pytest

from clonaar_memory.tools import TOOL_NAMES, answering_rules, memory_tools

_DATA: dict[str, Any] = json.loads(
    files("clonaar_memory.tools").joinpath("texts.json").read_text("utf-8")
)


def test_gives_exactly_what_the_typescript_tools_give() -> None:
    example = _DATA["example"]
    tools = memory_tools(
        example["app_name"],
        offer=["save", "recall", "ask", "listPeople", "listMemories"],
        max_people=example["max_people"],
    )
    assert tools.instructions == example["instructions"]
    assert tools.anthropic() == example["tools"]
    assert answering_rules(example["answering_rules_for"]) == example["answering_rules"]


def test_offers_only_what_is_asked_for() -> None:
    tools = memory_tools("Acme", offer=["recall"])
    assert [t.name for t in tools.definitions] == [TOOL_NAMES["recall"]]
    assert "ask_about_people" not in tools.instructions
    assert tools.openai()[0]["function"]["name"] == "recall_my_memories"
    assert tools.openai_responses()[0]["name"] == "recall_my_memories"


def test_never_names_clonaar() -> None:
    tools = memory_tools("Acme")
    read = tools.instructions + "".join(t.description for t in tools.definitions)
    assert "clonaar" not in read.lower()
    assert "{app}" not in read
    assert "{max_people}" not in read


def test_refuses_unknown_tools() -> None:
    with pytest.raises(ValueError, match="offer"):
        memory_tools("Acme", offer=["delete_everything"])  # type: ignore[list-item]
