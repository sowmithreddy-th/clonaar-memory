"""Secrets the filter recognises without a model.

A line-for-line port of ``packages/filter/src/secrets.ts``. Both are tested against the same cases
(``packages/filter/test-cases/secrets.json``), so the two can never drift apart.

It is a floor, not the check: the model still judges every other statement, including secrets with
no fixed shape ("her password is sunshine").
"""

from __future__ import annotations

import re
from typing import Literal, TypeAlias

SecretKind: TypeAlias = Literal["card_number", "secret_value", "id_number", "api_key", "us_ssn"]

# re.ASCII keeps \d, \w and \b to ASCII, as in JavaScript.
# Not after a "+", which starts a phone number.
_CARD = re.compile(r"(?<![\d+-])\d(?:[ -]?\d){12,18}(?![\d-])", re.ASCII)

# Card numbers as the networks issue them: the first digits and the length together. About one
# random number in ten passes the checksum, so the checksum alone threw away phone and order
# numbers.
_CARD_RANGES = [
    (re.compile(r"4"), (13, 16, 19)),  # Visa
    (re.compile(r"(?:5[1-5]|222[1-9]|22[3-9]|2[3-6]|27[01]|2720)"), (16,)),  # Mastercard
    (re.compile(r"3[47]"), (15,)),  # American Express
    (re.compile(r"(?:6011|64[4-9]|65|62)"), (16, 17, 18, 19)),  # Discover, UnionPay
    (re.compile(r"35(?:2[89]|[3-8])"), (16, 17, 18, 19)),  # JCB
    (re.compile(r"(?:30[0-5]|36|3[89])"), (14, 15, 16, 17, 18, 19)),  # Diners Club
]

# Words before "ID number" that make it an order or a ticket, not a person's identity.
_NOT_IDENTITY = re.compile(
    r"\b(?:order|tracking|booking|reference|ticket|confirmation|invoice|transaction|parcel"
    r"|shipment)\s+$",
    re.ASCII | re.IGNORECASE,
)

_NAMED = re.compile(
    r"\b(?:pin|pin code|passcode|pass code|password|passwd|cvv|cvc|security code|one[- ]time code"
    r"|otp|verification code|2fa code|api key|secret key|access token)\b(?:\s+(?:number|code))?"
    r"\s*(?:is|was)?\s*[:=]?\s*[\"'\u201c\u2018]?([^\s\"'\u201d\u2019,;]{3,})",
    re.ASCII | re.IGNORECASE,
)

_ID_NAMED = re.compile(
    r"\b(?:(?:passport|aadhaar|iban|national insurance|social security|ssn|nric|pan card)"
    r"(?:\s+(?:number|no\.?|#))?|(?:national id|id card|identity card|id|identity"
    r"|driver[\u2019']?s licen[cs]e|driving licen[cs]e|licen[cs]e|tax id|tax identification"
    r"|bank account|account|routing|sort code|voter id)\s+(?:number|no\.?|#))"
    r"\s*(?:is|was)?\s*[:=]?\s*([A-Za-z0-9](?:[A-Za-z0-9-]|\s(?=\d)){4,})",
    re.ASCII | re.IGNORECASE,
)

_KEY_SHAPES = [
    re.compile(r"\bsk-(?:proj-|ant-)?[A-Za-z0-9_-]{20,}", re.ASCII),  # OpenAI, Anthropic
    re.compile(r"\bAKIA[0-9A-Z]{16}\b", re.ASCII),  # AWS access key id
    re.compile(r"\bgh[pousr]_[A-Za-z0-9]{36,}\b", re.ASCII),  # GitHub
    re.compile(r"\bxox[abposr]-[A-Za-z0-9-]{10,}", re.ASCII),  # Slack
    re.compile(r"\bAIza[0-9A-Za-z_-]{35}\b", re.ASCII),  # Google
    re.compile(r"\bglpat-[A-Za-z0-9_-]{20,}", re.ASCII),  # GitLab
]

_SSN = re.compile(r"(?<![\d-])(?!000|666|9\d\d)\d{3}-(?!00)\d{2}-(?!0000)\d{4}(?![\d-])", re.ASCII)


def find_secret(statement: str) -> SecretKind | None:
    """The kind of secret the statement holds, or None when none is recognised."""
    for match in _CARD.finditer(statement):
        digits = re.sub(r"[^0-9]", "", match.group(0))
        issued = any(
            start.match(digits) and len(digits) in lengths for start, lengths in _CARD_RANGES
        )
        if issued and _luhn(digits):
            return "card_number"
    for match in _NAMED.finditer(statement):
        # A full stop or bracket after a word is the sentence's, not the value's.
        value = re.sub(r"[.!?)\]]+$", "", match.group(1) or "")
        # In India a "PIN code" is the six-digit postcode, so that shape is left to the model.
        if re.match(r"pin\s+code\b", match.group(0), re.IGNORECASE) and re.fullmatch(
            r"[1-9][0-9]{5}", value
        ):
            continue
        # Three digits are a CVV; anything else needs four characters, one a digit or a symbol.
        if re.fullmatch(r"[0-9]{3,}", value) or (
            len(value) >= 4 and re.search(r"[^A-Za-z]", value)
        ):
            return "secret_value"
    if any(shape.search(statement) for shape in _KEY_SHAPES):
        return "api_key"
    if _SSN.search(statement):
        return "us_ssn"
    for match in _ID_NAMED.finditer(statement):
        if re.match(r"id\b", match.group(0), re.IGNORECASE) and _NOT_IDENTITY.search(
            statement[: match.start()]
        ):
            continue
        if len(re.sub(r"[^0-9]", "", match.group(1) or "")) >= 4:
            return "id_number"
    return None


def _luhn(digits: str) -> bool:
    """The checksum every payment card number passes (ISO/IEC 7812)."""
    total = 0
    for index, character in enumerate(reversed(digits)):
        digit = int(character)
        if index % 2 == 1:
            digit *= 2
            if digit > 9:
                digit -= 9
        total += digit
    return total % 10 == 0
