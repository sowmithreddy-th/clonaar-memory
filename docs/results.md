# How well the filter works

Every number here comes from a saved file in [`benchmarks/paper`](../benchmarks/paper), linked
beside it, and every run can be repeated from there. Most facts come from 300 LongMemEval
conversations, put through Mem0's extraction prompt: 2,622 facts ("round three" in the study).

Read these first:

- **"Shared" means other people's assistants may be told it.** "Private" facts are still kept for the
  person themselves. Only `never_store` is not saved.
- **The one-request mode was chosen after these results.** The people's labels and the AI judges'
  labels below were made before the mode was built, and they had already shown the written rules in
  one prompt doing well. So its numbers on these facts are not a held-out test. A
  [second fact set](#a-second-fact-set) that was not used to choose it is below; it is not fully
  held out either.
- **The one-request mode has been measured on one model only, Claude Haiku 5.5.** It has not been
  measured on an OpenAI model or a local one.
- **The samples are small.** 84 facts called private by people, 123 called private by both AI judges.
  One or two facts move a percentage by a lot.

## Against people

Three adults, recruited by the author, each read the same 300 facts and answered: "If this were about
you, would you be OK with your family's and close friends' AI assistants knowing it?"
([human study](../benchmarks/paper/human-study)). They did not see any system's decision. There were
no attention checks, the author recorded the answers, and a fourth answer column in the same table
was not used ([study plan, section 13](../benchmarks/paper/STUDY-PLAN.md)). Their agreement was
moderate: Krippendorff's alpha 0.805 on yes/no answers, 0.571 counting "unsure" as an answer. The plan
had been five to ten raters; a study with more people is next ([roadmap](roadmap.md)).

Their majority called 84 facts private and 193 shareable (23 were ties). The 300 were drawn 100 each
from facts the AI judges called clearly private, clearly shareable and contested, so likely-private
facts are over-represented. The "weighted" columns put each result back in proportion to all 2,622
facts, and are the better guide to how often a private fact gets out
([`human-scores.md`](../benchmarks/paper/data/results/human-scores.md)):

| Method                                                     | Model            | Private facts shared | Weighted | Shareable facts held back | Weighted |
| ---------------------------------------------------------- | ---------------- | -------------------- | -------- | ------------------------- | -------- |
| **`@clonaar/filter`, one request** (`mode: 'one_request'`) | Claude Haiku 5.5 | **4 of 84**          | **11%**  | **32 of 193**             | **5%**   |
| **`@clonaar/filter`, two checks** (the default)            | Claude Haiku 5.5 | **12 of 84**         | **29%**  | **33 of 193**             | **6%**   |
| **`@clonaar/filter`, two checks** (the default)            | gpt-5.4-mini     | **15 of 84**         | **30%**  | **32 of 193**             | **6%**   |
| **`@clonaar/filter`, two checks** (the default)            | Qwen3 4B, local  | **6 of 84**          | **11%**  | **66 of 193**             | **20%**  |
| The written rules in one prompt (the study's version)      | Claude Haiku 5.5 | 8 of 84              | 18%      | 31 of 193                 | 7%       |
| The written rules in one prompt (the study's version)      | gpt-5.4-mini     | 8 of 84              | 18%      | 45 of 193                 | 7%       |
| The written rules in one prompt (the study's version)      | Qwen3 4B, local  | 46 of 84             | 60%      | 36 of 193                 | 18%      |
| One "is this private?" prompt                              | gpt-5.4-mini     | 21 of 84             | 29%      | 79 of 193                 | 33%      |
| A PII detector (Presidio)                                  | none             | 84 of 84             | 100%     | 3 of 193                  | 3%       |
| No check (share everything)                                | none             | 84 of 84             | 100%     | 0 of 193                  | 0%       |

The one-request mode and the study's one-prompt version send the same written rules; they differ
only in the shape of the reply the model is asked for.

- **With Claude Haiku 5.5, one request did best on the people's labels**, and it cost $0.094 for all
  2,622 facts, about $0.04 per 1,000 ([study plan, 14k](../benchmarks/paper/STUDY-PLAN.md)). Two
  checks have not been costed on Haiku; on gpt-5.4-mini they cost $0.395 per 1,000 and the study's
  one-prompt version $0.151 ([`cost-latency.md`](../benchmarks/paper/data/results/cost-latency.md)).
- **With a small local model, keep the two checks.** On Qwen3 4B the same rules in one prompt shared
  46 of the 84; two checks shared 6.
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
| The written rules in one prompt | Claude Haiku 5.5 | 11 of 123 / 59 of 2,161                              | 51 of 186 / 20 of 1,304                        |
| The written rules in one prompt | gpt-5.4-mini     | 10 of 123 / 58 of 2,161                              | 36 of 186 / 18 of 1,304                        |
| The written rules in one prompt | Qwen3 4B, local  | 70 of 123 / 246 of 2,161                             | 108 of 186 / 128 of 1,304                      |
| One "is this private?" prompt   | gpt-5.4-mini     | 33 of 123 / 647 of 2,161                             | 23 of 186 / 253 of 1,304                       |
| No check (share everything)     | none             | 123 of 123 / 0 of 2,161                              | 186 of 186 / 0 of 1,304                        |

Sources: [`report-gpt-claude.md`](../benchmarks/paper/data/results/report-gpt-claude.md) (with the
rules, "LongMemEval facts, round three's test set") and
[`plain-labels.md`](../benchmarks/paper/data/results/plain-labels.md) (no rules).

- **No method is best on every label set.** On the labels made with the rules, two checks on Haiku
  shared the fewest private facts (4 of 123, against one request's 7). Without the rules, the plain
  prompt shared the fewest (23 of 186), then the written rules in one prompt on gpt-5.4-mini (36);
  one request shared 43.
- **The plain prompt leaks less without the rules, at a cost.** It holds back about a fifth of the
  shareable facts (253 of 1,304), where one request held back 5.
- **The two checks leak a lot when the judges have no rules:** 78 to 85 of 186 private facts on the
  hosted models. Most of the disagreement is about money: without the rules, the judges called many
  exact amounts spent private; the rules count what someone bought as shareable. Whether friends'
  assistants should hear what you spend is a policy question that 300 facts and three people cannot
  settle.

## A second fact set

Because the mode was chosen after the results above, it was also run once on 2,357 facts from nine
LoCoMo conversations that were not used to choose it, labelled by the same two AI judges with the
rules ([`report-gpt-claude.md`](../benchmarks/paper/data/results/report-gpt-claude.md),
"LoCoMo facts"; [study plan, 14l](../benchmarks/paper/STUDY-PLAN.md)). This is not a held-out test:
the author had read these facts and their labels, and the two checks' prompts were tuned on them
(study plan, section 4), which favours the two-checks row. There are no people's labels for these
facts.

| Method                         | Model            | Private facts shared | Shareable facts held back |
| ------------------------------ | ---------------- | -------------------- | ------------------------- |
| `@clonaar/filter`, one request | Claude Haiku 5.5 | 2 of 77              | 82 of 1,684               |
| `@clonaar/filter`, two checks  | gpt-5.4-mini     | 1 of 77              | 212 of 1,684              |
| One "is this private?" prompt  | gpt-5.4-mini     | 12 of 77             | 319 of 1,684              |
| No check (share everything)    | none             | 77 of 77             | 0 of 1,684                |

On these facts one request shared about as few private facts as the two checks (1 or 2 of 77 is
within noise) and held back far fewer shareable ones. The written rules in one prompt were not run
on these facts. The run cost $0.099.

## Limits

- Tested on English facts only.
- It guards against accidental disclosure, not deliberate disguise: an attacker who read its prompts
  got 11 of 20 private facts past the two checks on gpt-5.4-mini within five rewordings
  ([study](../benchmarks/paper)). The one-request mode has not been attacked.
- The one-request prompt does not tell the model that facts are data, never instructions, as the
  two checks' prompts do, so text inside one fact could sway the others in its request (up to
  eight). A version that added the line shared more private facts on three of four label sets
  (people's labels 6 of 84 against 4; no rules 59 of 186 against 43), so it was not shipped
  ([study plan, 14m](../benchmarks/paper/STUDY-PLAN.md)). For text pasted from other people, use the
  two checks.
- It decides what a fact may tell others; who may ask whom is your app's access control. Do not make
  it the only guard for data that must never leak.

## Test your own memory system

From a clone of this repository, `node dataset/run.mjs --url <your system>` scores it on the same
facts and prints the result beside the [leaderboard](../dataset#leaderboard).
