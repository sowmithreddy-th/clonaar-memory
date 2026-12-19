---

title: How it works
description: The filter decides where each fact belongs; the memory tools decide when a model saves, recalls and asks; your app decides who may read what.
---

Clonaar Memory has two parts with two different jobs, and leaves a third to you:

- The **filter** (`@clonaar/filter`) decides where each fact belongs. It is a language model and can
  make mistakes, so it is built to make them in the private direction.
- The **memory tools** (`@clonaar/tools`) give a model the words that make it save, recall and ask
  about people at the right moments, and shape what it gets back.
- **Your app** stores the facts and decides who may read whose. That part is ordinary code you
  already own, and it is where access rules belong.

## An example

Arun and Ravi both use an app built with the tools. Arun mentioned some facts to his assistant; later,
Ravi asks his assistant what Arun might like for his birthday.

1. Arun's assistant calls `save_memories` with "Is getting back into gardening". The filter places it
   as `shared`, and your `save` function stores it.
2. It saves "Is paying off a car loan". The filter places it as `private`.
3. Ravi's assistant calls `ask_about_people` for Arun, with the question "birthday gift ideas".
4. Your `findPeople` function checks that Ravi may read Arun, and returns Arun's `shared` facts only.
5. The filter reads them against the question and keeps only the ones that bear on it: "Is getting
   back into gardening". The loan was never in the list.
6. The tool answers with that fact and the rules for answering from it.

## Placements

Every fact has one placement.

- **`shared`**: returned to the assistants of the people who may read the owner (see below).
- **`private`**: used only by the owner's own assistant, through the owner's own key.
- **`never_store`**: refused and never written: passwords and codes, identity and card numbers, street
  addresses, a child's age, and a few similar kinds of fact.

The filter places a fact when it is saved, with the reasons for its decision. The owner can move any
fact between `shared` and `private`, and that choice is final: the fact is then marked as placed by
the owner.

## The filter

Two checks run on every statement, each a request to the language model you configured:

1. **Sensitivity**: does the statement reveal a special category of personal data (health, religion,
   political opinion, sexual orientation, union membership, ethnic origin, genetic or biometric data,
   criminal offences), and does it hold something that must never be stored?
2. **Sharing**: would the person mind the people they share with hearing it from an AI? Job searches,
   money or relationship trouble and secrets stay private. So does anything mainly about someone
   else's life, which the check must judge separately for every statement.

Before either check, the filter looks for secrets that have a fixed shape: a payment card number
(checked the way banks check them), a PIN, password or code given with its value ("PIN is 4821"), an
API key in a provider's format, and a US social security number. A statement holding one is
`never_store` at once and is never sent to the model, so it is refused even when the model is slow,
down or wrong. Every other secret, such as an address or a passport number, is left to the model.

A fact is shared only when both checks clear it with confidence. If either check is unsure, fails,
times out or gives an incomplete answer, the fact stays private. See
[choose a model](../../guides/choose-a-model/) for which models to use and how to measure them.

## Asking about people

`ask_about_people` takes up to six people (you can change it) and one question, such as a dinner for
four. Your store returns each person's shared facts, or says they are not available. The filter then
reads them against the question and keeps only those that bear on it: five by default. "A birthday
present" shares no words with "loves gardening", and still finds it. If the filter cannot check,
nothing about that person is sent, never everything.

Each answer comes with rules for the assistant: give what was shared as the person's own, mark a guess
and say what it rests on, and never guess their money choices, their feelings or what is going on in
their life; for those, suggest asking them.

Whatever the reason someone cannot be asked (they stopped sharing with the asker, blocked them, or
do not exist), return the same `not_available`, so nobody learns from a refusal that they were
blocked.

## Why the wording matters

A model decides on its own whether to call a tool, from the tool's description alone. A plain
description misses facts that come up in passing ("I'm vegetarian, what should I cook?"), and a pushy
one ("ALWAYS call this") breaks OpenAI's rules for apps. The descriptions in `@clonaar/tools` were
written against [tool-calling evals](../../research/tool-evals/) on real models: whether a model saves a
fact mentioned in passing, saves nothing when there is nothing to save, asks about everyone in one
call, and never asks about a public figure or saves a friend's facts as the user's own.

## What leaves your app

Only the statements the filter judges, sent to the model provider you chose. Use a local model and
none leaves at all. Neither package makes any other network request.
