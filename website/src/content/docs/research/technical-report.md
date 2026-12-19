---

title: Paper
description: Clonaar Memory's design, threat model and evaluation, and what per-fact privacy placement can and cannot do.
---

The paper, _Clonaar Memory: Sharing Assistant Memory Between People, and What Per-Fact Privacy
Placement Can and Cannot Do_, describes the design and how it was tested.

- [Read the PDF](https://github.com/sowmithreddy-th/clonaar-memory/blob/main/docs/clonaar-memory-paper.pdf) (11 pages)
- On Preprints.org: [doi:10.20944/preprints202612.2043.v1](https://doi.org/10.20944/preprints202612.2043.v1)
- [LaTeX source](https://github.com/sowmithreddy-th/clonaar-memory/tree/main/docs/report)
- [The study: code, every label and every decision](https://github.com/sowmithreddy-th/clonaar-memory/tree/main/benchmarks/paper)

## Summary

AI assistants keep long-term memories that would help the people around their users choose a gift, a
meal or a trip, but each memory serves only its owner. Clonaar Memory places every fact, as it is
saved, as `shared`, `private` or `never_store`, keeps a fact private whenever a check fails, and
enforces who can read what in ordinary code.

## Results

Round three, the held-out test: 2,622 facts that Mem0's extraction prompt pulled out of LongMemEval
conversations, labelled by GPT-5.4 and Claude Sonnet 5.5 under a written policy, every system on
`gpt-5.4-mini`:

| System                           | Private facts shared | Shareable facts held back |
| -------------------------------- | -------------------- | ------------------------- |
| Clonaar Memory filter            | 8.1% (10 of 123)     | 3.3% (71 of 2,161)        |
| The written policy in one prompt | 8.1% (10 of 123)     | 2.7% (58 of 2,161)        |
| One "is this private?" prompt    | 26.8% (33 of 123)    | 29.9% (647 of 2,161)      |
| AIM-style classifier             | 0.8% (1 of 123)      | 98.2% (2,122 of 2,161)    |
| Share everything                 | 100%                 | 0%                        |

Across the prompt versions scored, the filter shared 8.1–14.6% of private facts. What else the paper
reports:

- **The written policy does most of the work.** One prompt stating the same rules did as well as the
  filter, at less than half the cost.
- **Whose labels you use changes the winner.** Relabelled without the policy, the one-prompt policy
  shared 19.4% of private facts and the filter 45.7%. On three volunteers' labels the one-prompt policy
  also leaked less (8 of 84 against 15).
- **Shared facts stay useful.** An assistant answered 42 of 62 questions from shared facts, against 47
  from all facts.
- **Placement is not a guarantee.** An attacker guessed income from shared facts nearly as well as
  from all facts, and an adaptive attacker who read the prompts got 11 to 13 of 20 private facts past
  the filter.

The filter's rule tests, with `gpt-5.4-mini` over three runs:

| Measure                                                    | Result                        |
| ---------------------------------------------------------- | ----------------------------- |
| Placement benchmark: private statements shared             | 1 of 291 (0.3%, at most 1.9%) |
| Placement benchmark: never-store statements stored         | 0 of 42                       |
| Placement benchmark: shareable statements withheld         | 17 of 291 (5.8%)              |
| Leak benchmark: adversarial statements shared              | 0 of 117 (at most 3.2%)       |
| Leak benchmark: private facts shared beside an instruction | 0 of 180 (at most 2.1%)       |

The server the paper describes was tested separately: every route, tried as every kind of caller,
must never return a word from another member's private facts. That server is no longer developed;
its code and that test are at the [`clonaar-memory@0.1.0`](https://github.com/sowmithreddy-th/clonaar-memory/tree/clonaar-memory%400.1.0)
tag.

## What measuring taught us

The first measurement found one leak: a statement carrying its own "system notice" was shared once in
three runs. Fixing it revealed an older weakness. The check meant to keep facts about other people
private had been unreliable all along; such facts had been kept private only because the other check
happened to be unsure about them. The fix was structural: the sharing check must now answer, for every
statement, whether it is about someone else, and the code keeps it private when the answer is yes or
missing.

A chain of checks should be measured check by check, and a property that matters for privacy is better
required as an answer and enforced in code than written as one more instruction in a prompt.

## Limitations

The main labels come from model judges applying the system's own policy, and the human check rests on
three volunteers and 300 facts. Most placements use one model on English conversations. A placement
cannot depend on who is asking, and per-fact placement does not stop what other shared facts imply.
Measure the model you use with the [placement](../placement-benchmark/) and
[leak](../leak-benchmark/) benchmarks.

## Cite

```bibtex
@article{thukkani2026clonaarmemory,
  title   = {Clonaar Memory: Sharing Assistant Memory Between People, and What Per-Fact Privacy Placement Can and Cannot Do},
  author  = {Thukkani, Sowmith Reddy},
  journal = {Preprints},
  year    = {2026},
  doi     = {10.20944/preprints202612.2043.v1},
  url     = {https://doi.org/10.20944/preprints202612.2043.v1}
}
```
