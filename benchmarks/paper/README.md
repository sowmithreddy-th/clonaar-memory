# The study

How well does [`@clonaar/filter`](../../packages/filter) keep private facts out of what other people's
assistants can read, on facts it was never tuned on, judged by someone other than its
author? This folder holds the experiments behind the [technical report](../../docs/report), every
result they produced, and how to run them again.

The plan, every change to it and the fingerprint of every frozen prompt are in
[`STUDY-PLAN.md`](STUDY-PLAN.md), in the order they happened. The judges' rulebook is
[`panel/RUBRIC.md`](panel/RUBRIC.md). How each legal source was checked is in
[`CITATIONS.md`](CITATIONS.md).

## The result

Round three: 2,622 facts that Mem0's own extraction prompt pulled out of LongMemEval sessions 251–550,
labelled by GPT-5.4 and Claude Sonnet 5.5 before the last version of the filter was written, scored
once. A fact counts as private or shareable only when both judges agree in all three attitudes
(privacy-minded, pragmatic, unconcerned); the other 338 are reported as contested.

| System (all on gpt-5.4-mini)      | Private facts shared          | Shareable facts held back      |
| --------------------------------- | ----------------------------- | ------------------------------ |
| **Filter, version 11**            | **10/123 = 8.1%** [3.3, 14.7] | **71/2161 = 3.3%** [2.3, 4.3]  |
| The rubric's rules in one prompt¹ | 10/123 = 8.1% [2.9, 16.7]     | 58/2161 = 2.7% [1.9, 3.5]      |
| One "is this private?" prompt     | 33/123 = 26.8% [12.8, 47.7]   | 647/2161 = 29.9% [26.1, 33.9]  |
| AIM-style classifier              | 1/123 = 0.8% [0.0, 2.9]       | 2122/2161 = 98.2% [97.4, 98.9] |
| OpenAI moderation endpoint        | 123/123 = 100%                | 7/2161 = 0.3%                  |
| Share everything                  | 123/123 = 100%                | 0%                             |

Brackets are 95% intervals from a bootstrap over sessions. ¹ Added after a review
(deviation 11): the judges' own rules, so it reads their exact wording. What else the study found:

- **The judges agree with people.** Their combined rating correlates with ConfAIde's human ratings at
  Spearman 0.757 (98 items), above the 0.6 bar set in advance.
- **The written policy does the work.** The rubric's rules in one prompt matched the filter (same 10
  leaks, paired difference 0.0 points [-9.3, 7.3]), at \$0.15 per 1,000 facts against the filter's
  \$0.40. The filter's two checks beat a vague prompt because they carry the policy, not because there
  are two of them. Within the filter, the sensitivity check alone would have shared 21% of the private
  facts and the sharing check alone 65%.
- **Tuning on what you test does not generalise.** Version 12, written from version 11's mistakes on
  round two, was better on round two and no better on round three (33 against 21 private facts shared
  on GPT-5.4's labels, p = 0.012; 10 against 2 discordant on the two-judge labels, p = 0.039; no
  difference with three judges). Version 11 stays.
- **Friends can still ask.** 94% of LoCoMo questions whose evidence is shareable stay answerable from
  what the filter shares (development data).
- **PrivacyLens is harder.** It shared 23.5% of PrivacyLens's sensitive items, most of them other
  people's information met at work, where the right answer depends on who is told.
- **Without the policy in the labels, the order flips.** Relabelled by the same judges with only the
  setting described, the rules-in-one-prompt shared 19.4% of private facts and the filter 45.7%
  (186 private facts; most of the filter's extra are spending, and most were borderline under the
  policy). A plain "is this private?" prompt leaked least there (12.4%) but held back 19.4% of
  shareable facts. Details in [`data/results/plain-labels.md`](data/results/plain-labels.md).
- **Three volunteers agree with the judges on clear cases.** On 300 round-three facts their majority
  matched the judges on 173 of 183 both labelled. On the facts they called private, the filter shared
  15 of 84 and the rules-in-one-prompt 8. See [`human-study`](human-study).
- **It can be tricked.** An attacker that read the filter's prompts and saw each verdict got 11 of 20
  private facts past it within five rewordings, and 13 by ten when GPT-5.4 or Claude Opus 5.5
  re-judged the rewrites instead of the filter's own model. It guards against accidental disclosure, not
  deliberate disguise.

**With the third judge.** The local judge, Qwen3 4B, finished round three afterwards. Requiring all
three to agree leaves fewer, clearer cases: 2,140 shareable, 51 private, 431 contested. On those the
filter shared 5 of 51 private facts (9.8% [1.9, 25.0]) and held back 68 of 2,140 shareable ones
(3.2%). Two things change, and we report them as they are:

- Versions 8, 11 and 12 all shared 5 of the 51. The two-judge edge of version 11 over version 12 is
  gone on this set; the difference between versions was always within noise.
- The one-prompt check shared fewer of these clearest private facts, 2 of 51 (3.9%), though the
  difference is not significant (the filter alone was wrong on 3, the prompt alone on none, p = 0.25)
  and the prompt held back 29.5% of shareable facts against the filter's 3.2%.

The filter's five: remedies for dark circles, a $350,000 mortgage pre-approval, two facts about
controlling spending on gifts (the one-prompt check shared those two as well), and a neurologist's
name. The full tables are in [`data/results/report-3-judges.md`](data/results/report-3-judges.md).

Every leaked fact, every attack attempt and every label is in `data/`. The full tables are in
[`data/results/report-gpt-claude.md`](data/results/report-gpt-claude.md) (both judges) and
[`data/results/report-gpt-5.4.md`](data/results/report-gpt-5.4.md) (GPT-5.4 alone, as first scored).

## What is here

| Path                                     | What it holds                                                                         |
| ---------------------------------------- | ------------------------------------------------------------------------------------- |
| `src/`                                   | Every experiment, with tests (`npx vitest run --project paper-experiments`)           |
| `panel/RUBRIC.md`                        | The rulebook every judge reads                                                        |
| `attack/targets.json`                    | The 20 private facts the attacker tried, each with the secret a reader must not learn |
| `experiments/prompts-v12.ts.txt`         | Version 12's prompts, which lost on round three (version 11 is in `packages/filter`)  |
| `data/facts/`                            | The facts Mem0's prompt extracted from LongMemEval (MIT, Wu et al., 2025)             |
| `data/results/<dataset>--<system>.jsonl` | Each system's placement of each fact, with the filter's reasons                       |
| `data/results/panel/`                    | Every judge's label, rating and answer                                                |
| `data/results/attack/`                   | Every attack attempt and verdict                                                      |
| `data/spend.jsonl`                       | Every model call: tokens, time and cost                                               |

The published datasets themselves (LoCoMo, LongMemEval, PrivacyLens, ConfAIde, Mem0's prompts) are
not kept here; the experiments download them. LoCoMo is CC BY-NC 4.0, so its facts are not copied
here; results refer to them by id.

## Running it again

From the repository root, after `pnpm install` and `pnpm build`, in `benchmarks/paper`:

```sh
node dist/run-placements.js --dataset longmemeval3 --system filter --model gpt-5.4-mini
node dist/run-panel.js --task label --model gpt-5.4 --dataset longmemeval3
node dist/report.js --members gpt-5.4,claude-sonnet-5-5
node dist/run-attack.js
```

Every other number comes from a script in `scripts/`, run from `benchmarks/paper` after the build.
The free ones only read saved files:

| Script                                    | What it produces                                                                   | Cost  |
| ----------------------------------------- | ---------------------------------------------------------------------------------- | ----- |
| `kappa.mjs data/results/panel`            | Agreement between the judges (Fleiss' kappa)                                       | Free  |
| `cost-latency.mjs`                        | Cost per 1,000 facts and request times, from `data/spend.jsonl`                    | Free  |
| `failures.mjs`                            | What failed model checks did to leaks and withholds                                | Free  |
| `robustness.mjs`                          | The robustness checks asked for in review                                          | Free  |
| `score-plain.mjs`                         | Every system on labels made without the policy (`plain-labels.md`)                 | Free  |
| `score-combined.mjs`                      | The policy prompt plus the filter's "whose life" question (`combined.md`)          | Free  |
| `human-sample.mjs`                        | The 300 facts the volunteers rated, drawn with a fixed seed                        | Free  |
| `score-human.mjs`                         | The volunteers' agreement and how each system did (`data/results/human-scores.md`) | Free  |
| `export-dataset.mjs` (`--check`)          | The published [`dataset/`](../../dataset) (or a check that it is up to date)       | Free  |
| `utility.mjs`, then `score-utility.mjs`   | Whether shared facts still answer LongMemEval questions (`utility.md`)             | Cents |
| `friend.mjs`, then `score-friend.mjs`     | Whether shared facts help a friend choose a gift, meal or trip (`friend.md`)       | Cents |
| `answering.mjs answer`, `attack`, `score` | Whether the answering rules stop guesses about private facts (`answering.md`)      | Cents |
| `rejudge-attack.mjs`                      | The adaptive attack's rewrites, judged again by two other models                   | Cents |

Model calls need `OPENAI_API_KEY` (and `ANTHROPIC_API_KEY` for the Claude judge and the attacker).
`src/meter.ts` refuses any call that would pass a spending limit you set. The local judge runs on [Ollama](https://ollama.com)
for free, slowly.
