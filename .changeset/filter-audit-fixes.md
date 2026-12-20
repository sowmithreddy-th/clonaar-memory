---
'@clonaar/filter': patch
---

Fixes from a first-time developer's review:

- `relateMany` reads a model's reply by each entry's number, and by position only when the reply has no numbers and one entry per fact. A missing entry could tie a fact to another fact's answer and replace a true fact.
- Card numbers must be in an issued range (Visa, Mastercard, Amex, Discover, JCB, Diners, UnionPay) as well as pass the Luhn check, so long phone and membership numbers are no longer refused. "Order ID number" and similar are not identity numbers.
- `onError(error, check)` is told of every model request that failed (Python: `on_error`). Without it, a wrong key looks like a filter that keeps everything private.
- The cache key includes the model's name, so changing models never reuses another model's verdicts. Verdicts cached before this are asked again once.
- The command line tool reads `--openai Vegetarian` as a fact, takes `--name=value` and `--` before facts that start with `--`, never picks an Ollama embedding model on its own, and exits with 1, saying why, when the model could not be used at all.
