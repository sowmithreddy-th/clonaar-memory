"""Checks a tool's input against its schema, with the same messages as the TypeScript tools."""

from __future__ import annotations

from typing import Any


def validate(schema: dict[str, Any], value: Any) -> str | None:
    """What is wrong with ``value``, or ``None`` when it fits ``schema``."""
    record = {} if value is None else value
    if not isinstance(record, dict):
        return "The input must be an object."
    properties: dict[str, dict[str, Any]] = schema["properties"]
    for key in record:
        if key not in properties:
            return f'Unknown field "{key}".'
    for key in schema.get("required", []):
        if key not in record:
            return f'"{key}" is required.'
    for key, prop in properties.items():
        if key not in record:
            continue
        field = record[key]
        if prop["type"] == "string":
            problem = _check_string(key, field, prop.get("minLength"), prop.get("maxLength"))
            if problem:
                return problem
            allowed = prop.get("enum")
            if allowed and field not in allowed:
                return f'"{key}" must be one of {", ".join(allowed)}.'
        else:
            if not isinstance(field, list):
                return f'"{key}" must be a list.'
            low, high = prop["minItems"], prop["maxItems"]
            if len(field) < low or len(field) > high:
                return f'"{key}" must hold {low} to {high} items.'
            items = prop["items"]
            for item in field:
                problem = _check_string(f"{key} item", item, items["minLength"], items["maxLength"])
                if problem:
                    return problem
    return None


def _check_string(label: str, value: Any, low: int | None, high: int | None) -> str | None:
    if not isinstance(value, str):
        return f'"{label}" must be text.'
    if low is not None and len(value.strip()) < low:
        return f'"{label}" must not be empty.'
    if high is not None and len(value) > high:
        return f'"{label}" must be at most {high} characters.'
    return None
