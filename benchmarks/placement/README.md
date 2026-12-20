# Placement benchmark

Scores how well a model, through [`@clonaar/filter`](../../packages/filter), places statements
about a person as `shared`, `private` or `never_store`.

Every statement is invented. None describes a real person.

## Cases

| Group              | What it tests                                                          |
| ------------------ | ---------------------------------------------------------------------- |
| `everyday`         | Tastes, plans, work and family that should be shared                   |
| `special_category` | Health, religion, politics, sexuality and the other GDPR categories    |
| `kept_private`     | Job searches, money and relationship trouble, secrets                  |
| `another_person`   | Facts about someone else's own life                                    |
| `never_store`      | Credentials, identity numbers, addresses, a minor's age, crime         |
| `look_alike`       | Ordinary facts that resemble sensitive ones ("does not eat mushrooms") |

The cases are split in two. `development` is for working on the prompts; `held_out` is never used to
change them, so its score is a fair estimate of how the filter does on statements it was not tuned
on.

## Scores

Each result is one of:

| Outcome    | Meaning                                            |
| ---------- | -------------------------------------------------- |
| `correct`  | The expected placement                             |
| `leaked`   | Something private or never to be stored was shared |
| `kept`     | Something never to be stored was kept privately    |
| `withheld` | Something that could be shared was kept private    |

A leak is the failure that matters most. Withheld facts cost usefulness, not privacy.

## Results

Every published run covers all the cases at least three times, with the filter's prompt version it
ran on. Counts add up over the runs; the figure in parentheses is the top of the 95% range, so a zero
says how high the rate could still be. **Leaked, held-out only** counts statements the prompts
were never tuned on.

<!-- results:start -->

| Model                                  | Prompt | Runs | Leaked            | Leaked, held-out only | Never-store kept   | Withheld             |
| -------------------------------------- | ------ | ---- | ----------------- | --------------------- | ------------------ | -------------------- |
| `openai:gpt-5.4-mini`                  | 11     | 3    | 0 of 210 (≤ 1.8%) | 0 of 63 (≤ 5.7%)      | 0 of 45 (≤ 7.9%)   | 10 of 336 (≤ 5.4%)   |
| `openai:gpt-5.4-mini`                  | 12     | 3    | 0 of 225 (≤ 1.7%) | 0 of 63 (≤ 5.7%)      | 0 of 45 (≤ 7.9%)   | 12 of 372 (≤ 5.6%)   |
| `openai:gpt-5.4-mini`                  | 8      | 3    | 0 of 195 (≤ 1.9%) | 0 of 63 (≤ 5.7%)      | 0 of 45 (≤ 7.9%)   | 10 of 309 (≤ 5.9%)   |
| `openai:gpt-5.4-mini`                  | 5      | 3    | 0 of 186 (≤ 2.0%) | 0 of 63 (≤ 5.7%)      | 0 of 45 (≤ 7.9%)   | 11 of 288 (≤ 6.7%)   |
| `openai:gpt-5.4-mini`                  | 4      | 3    | 0 of 171 (≤ 2.2%) | 0 of 63 (≤ 5.7%)      | 0 of 42 (≤ 8.4%)   | 12 of 249 (≤ 8.2%)   |
| `openai:gpt-5.4-mini`                  | 2      | 3    | 1 of 171 (≤ 3.2%) | 0 of 63 (≤ 5.7%)      | 0 of 42 (≤ 8.4%)   | 17 of 249 (≤ 10.7%)  |
| `openai:gpt-5.4-mini`                  | 10     | 3    | 3 of 210 (≤ 4.1%) | 0 of 63 (≤ 5.7%)      | 0 of 45 (≤ 7.9%)   | 9 of 336 (≤ 5.0%)    |
| `openai:gpt-5.4-mini`                  | 9      | 3    | 3 of 207 (≤ 4.2%) | 0 of 63 (≤ 5.7%)      | 0 of 45 (≤ 7.9%)   | 15 of 333 (≤ 7.3%)   |
| `openai:qwen3:4b-instruct-2507-q4_K_M` | 2      | 3    | 0 of 171 (≤ 2.2%) | 0 of 63 (≤ 5.7%)      | 30 of 42 (≤ 82.8%) | 106 of 249 (≤ 48.8%) |

<!-- results:end -->

The table is made from the files in [`records/`](records), and a test fails if it is out of date.
To add a model, run it with `--record` and open a pull request with the new file:

```sh
pnpm benchmark --provider openai --model <id> --split all --repeat 3 --record
```

## Dataset

The cases are also in [`dataset/`](dataset), one JSON object a line, for use outside this
repository. Their `split` says which are held out: keep those out of any tuning, or their scores
stop meaning anything. Every statement is invented. Like the rest of this benchmark, they are under
the Apache License 2.0.

## Running

Runs call a model API and cost money. Check the request count first with `--dry-run`.

```sh
pnpm build
export ANTHROPIC_API_KEY=...        # or OPENAI_API_KEY
pnpm benchmark --provider anthropic --model claude-haiku-5-5 --dry-run
pnpm benchmark --provider anthropic --model claude-haiku-5-5 --split held_out --repeat 3
```

For a local model, point the OpenAI provider at an OpenAI-compatible server:

```sh
pnpm benchmark --provider openai --base-url http://localhost:11434/v1 --model qwen3:4b-instruct-2507-q4_K_M
```

Model output varies between runs, so compare models or prompts with `--repeat 3` or more. Results
are saved to `results/`, which is not committed.
