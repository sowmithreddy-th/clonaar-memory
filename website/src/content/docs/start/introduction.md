---

title: Introduction
description: What Clonaar Memory is, the problem it solves, and who it is for.
---

Clonaar Memory is two open-source packages for developers building AI assistants that remember
people: a **privacy filter** that decides, fact by fact, what may be shared, and **memory tools**
whose wording makes real models save, recall and ask about people at the right moments.

## The problem

Every assistant is being built to know one person, but most choices involve other people: a meal
everyone at the table will love, a gift that feels made for them, a trip that fits everyone. The
people they are choosing with have told their own assistants a lot about themselves. Letting one
user's assistant draw on that is easy to build, and hard to build safely:

- **Memory is all or nothing.** If an assistant could read someone's memory, it would read
  everything, their health, money and worries included, and nobody sorts hundreds of facts by hand.
- **Models call memory tools badly.** People rarely say "remember that I'm vegetarian"; they say it
  in passing while asking for something else. A plain tool description misses it, and a pushy one
  makes the model save small talk.

## What Clonaar Memory does

The **filter** (`@clonaar/filter`, and `clonaar_memory.filter` in Python) places every fact before it
is saved:

| Placement     | Example                    | Meaning                                   |
| ------------- | -------------------------- | ----------------------------------------- |
| `shared`      | "Loves gardening"          | May reach the people the user shares with |
| `private`     | "Is paying off a car loan" | Used only for the user's own answers      |
| `never_store` | A card number, a password  | Never reaches your database               |

When it is unsure, it chooses the more private side. It runs on OpenAI, Anthropic, any
OpenAI-compatible provider, the Vercel AI SDK, LangChain, or a free model on your own computer.

The **memory tools** (`@clonaar/tools`, and `clonaar_memory.tools` in Python) give a model
`save_memories`, `recall_my_memories`, `ask_about_people`, `list_people` and `list_my_memories`, over
a ready-made store or your own database. Every save goes through the filter; every answer about a person carries only the
facts that bear on the question, with rules for answering from them. They work with Anthropic, OpenAI,
the Vercel AI SDK and MCP.

Both come with the evals they were built against, so you can measure the model you use.

## Who it is for

Developers building assistants, agents or apps whose memory is about people, whether that memory
lives in Mem0, Zep, LangGraph or your own database.

## What it is not

- Not a hosted service, and not a server: there is nothing to sign up to or run. Your app keeps
  the data and decides who may read whom.
- Not a replacement for your memory store: it decides what goes in and what comes out.
- Not an AI speaking for anyone: an assistant reads what people chose to share, and says so.
- Young: the API may still change before 1.0, and what comes next is on the
  [roadmap](../../project/roadmap/).

## Next

- [Quick start](../quick-start/): place your first facts, then give a model the tools.
- [How it works](../how-it-works/): placements, asking about people, and what is left to your app.
- [Try the filter](../playground/): type facts and see each one placed, in your browser.
