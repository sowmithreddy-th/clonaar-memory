---
'@clonaar/tools': patch
---

Fixes from a first-time developer's review:

- A fact that a later one replaces is kept, out of every read, with `replacedBy` in `snapshot()`, as the docs said; `forget` deletes it too. The SQLite store's file moves to schema version 2 by itself when opened.
- A fact said again in other words is saved once and reports where it is kept (`{ status: 'already', placement }`). If it now reads as private, it becomes private: a stricter verdict is never lost.
- `maxPeople` and `maxFacts` must be positive whole numbers (Python: `max_people`, `max_facts`).
- `aiSdkTools` throws on a failed call, so the Vercel AI SDK hands the model a tool error instead of a normal result.
- Needs Node.js 22.13 or later (for `node:sqlite`).
