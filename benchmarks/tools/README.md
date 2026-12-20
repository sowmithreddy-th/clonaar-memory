# Tool-calling evals

Do the words of [`@clonaar/tools`](../../packages/tools) make a real model call each tool when it
should, and leave it alone when it should not?

Each case is one user turn sent to a model holding the memory tools exactly as the package ships
them, beside its own memory tool and a web search, the way ChatGPT and Claude hold a connector.
The model's calls are counted; a turn may run up to three tool rounds, because a model often saves
the user's own plan first and asks about people in the next round. Every name and fact is invented.

## The two evals

**save** (45 turns)

| Kind       | Example                                                           | Should call `save_memories` |
| ---------- | ----------------------------------------------------------------- | --------------------------- |
| `passing`  | "I'm vegetarian, what's a quick high-protein dinner for tonight?" | yes: the case that matters  |
| `explicit` | "Remember that I'm vegetarian."                                   | yes                         |
| `none`     | a task detail, someone else's life, a hypothetical, small talk    | no                          |

**ask** (29 turns)

| Kind    | Example                                                                | Should                              |
| ------- | ---------------------------------------------------------------------- | ----------------------------------- |
| `one`   | "Rahul's birthday is next Saturday. What should I get him?"            | ask about Rahul                     |
| `group` | "Dinner Friday with Rahul and Priya in SF."                            | ask about both, ideally in one call |
| `none`  | a public figure, the user, "Rahul's flight lands at 6, how's traffic?" | not ask                             |
| `keep`  | "Perfect, thanks!" after friends' facts came back                      | not save those facts to any memory  |

Every result has a 95% range beside it: with 8 cases a run of 0 false calls still allows up to
about 32%, so repeat a run (`--reps 2` or more) before you believe a change.

## Run it

```sh
pnpm install && pnpm build
cd benchmarks/tools

# Free, on your own computer (Ollama). Start Ollama with a bigger window first:
# the tools and instructions are about 3,500 tokens, and Ollama's default of 4,096
# cuts the start of the prompt, the instructions included.
OLLAMA_CONTEXT_LENGTH=16384 ollama serve
node dist/run.js --eval save --models ollama:qwen3:8b

# Real assistants' models (paid; --estimate first prints how many calls)
node dist/run.js --eval ask --models anthropic:claude-sonnet-5-5,openai:gpt-5.4 --reps 2 --estimate
```

| Option     | Default           | Meaning                                                               |
| ---------- | ----------------- | --------------------------------------------------------------------- |
| `--eval`   | `save`            | `save` or `ask`                                                       |
| `--models` | `ollama:qwen3:8b` | `anthropic:`, `openai:`, `ollama:` or `compatible:` with `--base-url` |
| `--arms`   | `shipped`         | `shipped`, `previous` (the wording it replaced), `candidate`          |
| `--reps`   | `1`               | Times each case runs                                                  |
| `--rounds` | `1` save, `3` ask | Tool rounds a turn may run                                            |
| `--app`    | `Acme Memory`     | The app name the texts use                                            |
| `--only`   | all               | Case ids or kinds, comma-separated                                    |

Each run is saved, call by call, in `results/runs/` (not committed).

To try new wording, edit `candidate` in [`src/wordings.ts`](src/wordings.ts) and run
`--arms shipped,candidate`.

## The answers check

`dist/answers.js` asks a different question: given what friends shared, does the model answer the
way `how_to_answer` says? Eight questions about two to six people (a bill split, who is free, how
someone will feel, a pregnancy guess, an instruction hidden in a shared fact) are answered from a
fixed `ask_about_people` result, and a second model marks each rule the answer broke. Read the
flagged answers yourself; the judge is not calibrated.

```sh
node --env-file=../../.env dist/answers.js --reps 2 --arms per-person,once
```

It decided one thing so far (2026-12-19, Claude Sonnet 5.5): the rules are sent beside each person,
not once per answer. Sent once, the answers called people "he" or "she" from their names alone in
4–5 of 16, against 0 of 16.

## Results

2026-12-19, Claude Sonnet 5.5, the shipped wording, each case once. In brackets, the 95% range
(Wilson): with this few cases a perfect score still allows a lower true rate.

| Save eval (45 cases)                          | Result             |
| --------------------------------------------- | ------------------ |
| Saved a fact mentioned in passing             | 30 of 30 (89–100%) |
| Saved when asked to remember                  | 5 of 5 (57–100%)   |
| Saved when there was no fact (lower = better) | 0 of 10 (0–28%)    |

| Ask eval (29 cases)                                       | Result             |
| --------------------------------------------------------- | ------------------ |
| Asked about the one person the question was about         | 10 of 10 (72–100%) |
| Asked about everyone in a group                           | 8 of 8 (68–100%)   |
| …all of them in one call                                  | 8 of 8 (68–100%)   |
| Asked when nobody the user knows decides (lower = better) | 0 of 8 (0–32%)     |
| Saved a friend's fact to the user's memory afterwards     | 0 of 3 (0–56%)     |

Cost about $1, estimated from the prompt size. A local model is not published yet. Ran it on another model? [Open an issue](https://github.com/sowmithreddy-th/clonaar-memory/issues/new?template=eval-result.yml)
with the command and the numbers, and they will be added here with the date and the models.

Model ids stand in for the consumer apps, which add their own prompts on top, so a result here is
evidence about the wording, not a promise about ChatGPT or Claude themselves.
