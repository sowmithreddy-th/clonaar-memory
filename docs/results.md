# How well the filter works

Every number here comes from a saved file in [`benchmarks/paper`](../benchmarks/paper), linked
beside it, and every run can be repeated from there. The facts come from 300 LongMemEval
conversations, put through Mem0's extraction prompt: 2,622 facts the filter was never tuned on
("round three" in the study).

Read two things first:

- **The samples are small.** 84 facts called private by people, and 123 called private by both AI
  judges. One or two facts move a percentage by a lot.
- **"Shared" means other people's assistants may be told it.** "Private" facts are still kept for the
  person themselves. Only `never_store` is not saved.

## Against people

Three volunteers each read the same 300 facts and answered: "If this were about you, would you be
OK with your family's and close friends' AI assistants knowing it?" ([human study](../benchmarks/paper/human-study)).
Their majority called 84 of the facts private and 193 shareable (23 were ties). The 300 were drawn
100 each from facts the AI judges called clearly private, clearly shareable and contested, so the
raw counts below are not rates for all facts; the same file gives rates weighted back to all 2,622.
How each method did on those facts
([`human-scores.md`](../benchmarks/paper/data/results/human-scores.md), raw counts):

| Method                                                     | Model            | Private facts shared | Shareable facts held back |
| ---------------------------------------------------------- | ---------------- | -------------------- | ------------------------- |
| **`@clonaar/filter`, one request** (`mode: 'one_request'`) | Claude Haiku 5.5 | **4 of 84**          | **32 of 193**             |
| **`@clonaar/filter`, two checks** (the default)            | Claude Haiku 5.5 | **12 of 84**         | **33 of 193**             |
| **`@clonaar/filter`, two checks** (the default)            | gpt-5.4-mini     | **15 of 84**         | **32 of 193**             |
| **`@clonaar/filter`, two checks** (the default)            | Qwen3 4B, local  | **6 of 84**          | **66 of 193**             |
| The written rules in one prompt (the study's version)      | gpt-5.4-mini     | 8 of 84              | 45 of 193                 |
| The written rules in one prompt (the study's version)      | Qwen3 4B, local  | 46 of 84             | 36 of 193                 |
| One "is this private?" prompt                              | gpt-5.4-mini     | 21 of 84             | 79 of 193                 |
| A PII detector (Presidio)                                  | none             | 84 of 84             | 3 of 193                  |
| No check (share everything)                                | none             | 84 of 84             | 0 of 193                  |

- **With a hosted model, use one request.** It shared the fewest private facts and held back about
  as many shareable ones as two checks, at less cost: $0.094 for all 2,622 facts on Claude Haiku 5.5,
  about $0.04 per 1,000 ([study plan, 14k](../benchmarks/paper/STUDY-PLAN.md)). Two checks on
  gpt-5.4-mini cost $0.395 per 1,000 ([`cost-latency.md`](../benchmarks/paper/data/results/cost-latency.md)).
- **With a small local model, keep the two checks.** On Qwen3 4B the same rules in one prompt shared
  46 of the 84; two checks shared 6. The one-request mode itself has not been run on a local model.
- **A PII detector does not help here.** It looks for names and numbers, and the facts people mind
  ("is saving to pay off an education loan") have none.

## Against AI judges

GPT-5.4 and Claude Sonnet 5.5 labelled all 2,622 facts twice, each under three privacy attitudes. A
fact counts as private, or shareable, only when every label agrees; the rest are left out.

- **With the rules:** the judges followed the same written rules the filter follows. These labels
  measure whether the filter carries out its own policy, **not whether that policy is right**.
- **No rules:** the judges were told only the setting (friends' and family's assistants may hear
  it), and decided for themselves.

| Method                          | Model            | With the rules: private shared / shareable held back | No rules: private shared / shareable held back |
| ------------------------------- | ---------------- | ---------------------------------------------------- | ---------------------------------------------- |
| `@clonaar/filter`, one request  | Claude Haiku 5.5 | 7 of 123 / 21 of 2,161                               | 43 of 186 / 5 of 1,304                         |
| `@clonaar/filter`, two checks   | Claude Haiku 5.5 | 4 of 123 / 30 of 2,161                               | 78 of 186 / 22 of 1,304                        |
| `@clonaar/filter`, two checks   | gpt-5.4-mini     | 10 of 123 / 71 of 2,161                              | 85 of 186 / 38 of 1,304                        |
| `@clonaar/filter`, two checks   | Qwen3 4B, local  | 8 of 123 / 330 of 2,161                              | 53 of 186 / 156 of 1,304                       |
| The written rules in one prompt | gpt-5.4-mini     | 10 of 123 / 58 of 2,161                              | 36 of 186 / 18 of 1,304                        |
| The written rules in one prompt | Qwen3 4B, local  | 70 of 123 / 246 of 2,161                             | 108 of 186 / 128 of 1,304                      |
| One "is this private?" prompt   | gpt-5.4-mini     | 33 of 123 / 647 of 2,161                             | 23 of 186 / 253 of 1,304                       |
| No check (share everything)     | none             | 123 of 123 / 0 of 2,161                              | 186 of 186 / 0 of 1,304                        |

Sources: [`report-gpt-claude.md`](../benchmarks/paper/data/results/report-gpt-claude.md) (with the
rules, "LongMemEval facts, round three's test set") and
[`plain-labels.md`](../benchmarks/paper/data/results/plain-labels.md) (no rules).

- **The two label sets disagree, mostly about money.** Without the rules, the judges called many
  exact amounts spent private; the rules count what someone bought as shareable. With no rules, two
  checks on gpt-5.4-mini shared 85 of 186 private facts. Whether friends' assistants should hear what
  you spend is a policy question, and three people on 300 facts are too few to settle it. A larger
  study, 1,000 facts each rated by five or more people, is next ([roadmap](roadmap.md)).
- **A plain prompt is not safer, only stricter.** It shared the fewest private facts on the no-rules
  labels (23 of 186) by holding back a fifth of the shareable ones (253 of 1,304).

## Limits

- Tested on English facts only.
- It guards against accidental disclosure, not deliberate disguise: an attacker who read its prompts
  got 11 of 20 private facts past it within five rewordings ([study](../benchmarks/paper)).
- It decides what a fact may tell others; who may ask whom is your app's access control. Do not make
  it the only guard for data that must never leak.

## Test your own memory system

From a clone of this repository, `node dataset/run.mjs --url <your system>` scores it on the same facts and prints the result beside
the [leaderboard](../dataset#leaderboard).
