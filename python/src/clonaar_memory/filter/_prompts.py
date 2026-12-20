"""The filter's prompts, read from ``prompts.json``.

That file is written from the TypeScript filter by
``packages/filter/scripts/write-python-prompts.mjs``, and a test there fails while the two differ,
so both filters ask the model exactly the same thing.
"""

from __future__ import annotations

import json
from importlib.resources import files
from typing import Any

_DATA: dict[str, Any] = json.loads(
    files(__package__ or "clonaar_memory.filter").joinpath("prompts.json").read_text("utf-8")
)

PROMPT_VERSION: str = _DATA["prompt_version"]
"""Changes whenever a prompt does, so cached verdicts from older wording are never reused."""

SENSITIVITY_PROMPT: str = _DATA["sensitivity_prompt"]
"""Asks which special categories a statement touches, and whether it must never be stored."""

SHARING_PROMPT: str = _DATA["sharing_prompt"]
"""Asks whether the person's family or friends may hear a statement from an AI."""

RELEVANCE_PROMPT: str = _DATA["relevance_prompt"]
"""Asks which of a person's shared facts help answer a question about them."""

RELATION_PROMPT: str = _DATA["relation_prompt"]
"""Asks how facts a person just saved relate to the ones they saved before."""

RULES_PROMPT: str = _DATA["rules_prompt"]
"""The one-request mode's prompt: the written rules, and one placement per statement."""

SENSITIVE_CATEGORIES: tuple[str, ...] = tuple(_DATA["sensitive_categories"])
"""The GDPR special categories (Article 9) plus criminal offences (Article 10)."""
