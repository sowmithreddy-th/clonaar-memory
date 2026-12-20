---
'@clonaar/filter': minor
---

A one-request mode: `createFilter({ model, mode: 'one_request' })` (Python: `Filter(model, mode="one_request")`, command line: `--one-request`) sends the same written rules as one prompt, after the same secret check, instead of two checks. Measured on one hosted model, Claude Haiku 5.5, it shared fewer private facts than the two checks on the volunteers' labels, at about $0.04 per 1,000 facts (on the AI judges' labels neither mode won everywhere); with a 4B local model it shared 57% of private facts where two checks shared 6.5%, so two checks stay the default. A fact it keeps private has the reason `{ kind: 'by_the_rules' }`, and a failed or unreadable answer keeps it private (`check_failed` with `check: 'rules'`). Code that switches over every `reason.kind` needs a case for `by_the_rules`. `RULES` and `RULES_PROMPT` are exported; a test keeps the rules word for word the ones the study measured.
