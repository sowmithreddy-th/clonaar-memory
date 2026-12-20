---
'@clonaar/filter': minor
---

A one-request mode: `createFilter({ model, mode: 'one_request' })` (Python: `Filter(model, mode="one_request")`, command line: `--one-request`) sends the same written rules as one prompt, after the same secret check, instead of two checks. With a hosted model it matched or beat the two checks in the study at less than half the cost; with a 4B local model it shared 57% of private facts where two checks shared 6.5%, so two checks stay the default. A fact it keeps private has the reason `{ kind: 'by_the_rules' }`, and a failed or unreadable answer keeps it private (`check_failed` with `check: 'rules'`). Code that switches over every `reason.kind` needs a case for `by_the_rules`. `RULES` and `RULES_PROMPT` are exported; a test keeps the rules word for word the ones the study measured.
