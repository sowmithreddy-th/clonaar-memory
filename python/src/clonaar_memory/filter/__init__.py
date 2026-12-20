"""The Clonaar Memory privacy filter, in Python.

Places each statement about a person as ``shared`` (their family or friends may be told it),
``private`` (only their own assistant may use it) or ``never_store`` (it must not be kept).

It is the same filter as the npm package ``@clonaar/filter``: the same prompts, word for word, and
the same rules for combining its two checks. Every failure or doubt keeps a statement private.

>>> from clonaar_memory.filter import Filter, OpenAICompatibleModel
>>> local = OpenAICompatibleModel.ollama("qwen3:4b-instruct-2507-q4_K_M")  # free, on your computer
>>> privacy = Filter(local, timeout=600)  # small local models are slow
>>> [d.placement for d in privacy.place_many(["Is into thriller movies", "Bank PIN is 4821"])]
['shared', 'never_store']
"""

from ._filter import (
    AsyncFilter,
    Filter,
    FilterMode,
    FilterPlacement,
    MemoryVerdictCache,
    PlacementDecision,
    PlacementReason,
    Relation,
    VerdictCache,
    by_the_rules,
    decide,
    verdict_key,
)
from ._models import (
    AnthropicModel,
    AsyncAnthropicModel,
    AsyncClassifierModel,
    AsyncOpenAICompatibleModel,
    ClassifierModel,
    ModelRefusalError,
    OpenAICompatibleModel,
)
from ._prompts import (
    PROMPT_VERSION,
    RELATION_PROMPT,
    RELEVANCE_PROMPT,
    RULES_PROMPT,
    SENSITIVE_CATEGORIES,
    SENSITIVITY_PROMPT,
    SHARING_PROMPT,
)
from ._secrets import SecretKind, find_secret

__all__ = [
    "PROMPT_VERSION",
    "RELATION_PROMPT",
    "RELEVANCE_PROMPT",
    "RULES_PROMPT",
    "SENSITIVE_CATEGORIES",
    "SENSITIVITY_PROMPT",
    "SHARING_PROMPT",
    "AnthropicModel",
    "AsyncAnthropicModel",
    "AsyncClassifierModel",
    "AsyncFilter",
    "AsyncOpenAICompatibleModel",
    "ClassifierModel",
    "Filter",
    "FilterMode",
    "FilterPlacement",
    "MemoryVerdictCache",
    "ModelRefusalError",
    "OpenAICompatibleModel",
    "PlacementDecision",
    "PlacementReason",
    "Relation",
    "SecretKind",
    "VerdictCache",
    "by_the_rules",
    "decide",
    "find_secret",
    "verdict_key",
]
