# Paper

[`clonaar-memory.tex`](clonaar-memory.tex) is the source of the paper _Clonaar Memory: Sharing
Assistant Memory Between People, and What Per-Fact Privacy Placement Can and Cannot Do_. The built PDF
is [`docs/clonaar-memory-paper.pdf`](../clonaar-memory-paper.pdf). References are in
[`references.bib`](references.bib).

The results come from [the study](../../benchmarks/paper): facts from LoCoMo and LongMemEval, labelled
by model judges checked against human ratings, scored in rounds fixed in a dated study plan, with eight
comparison systems, three further label sources (PrivacyLens, labels made without the policy, three
volunteers), an adaptive attacker and an inference attack. Every number in the paper is in the study's
[results folder](../../benchmarks/paper/data/results). The rule tests come from the
[placement](../../benchmarks/placement) and [leak](../../benchmarks/leak) benchmarks and the server's
[leak test](https://github.com/sowmithreddy-th/clonaar-memory/blob/clonaar-memory%400.1.0/packages/server/src/leak.test.ts)
(at the `clonaar-memory@0.1.0` tag; the server is no longer developed).

The figures are drawn by [`figures/make_figures.py`](figures/make_figures.py) (any Python with
matplotlib) from those results.

## Building the PDF

With [Docker](https://www.docker.com), from this folder:

```sh
docker run --rm -v "$PWD:/work" -w /work texlive/texlive:latest-medium \
  latexmk -pdf -interaction=nonstopmode -halt-on-error clonaar-memory.tex
```

Or with a local TeX Live: `latexmk -pdf clonaar-memory.tex`. CI builds the paper on every change.
