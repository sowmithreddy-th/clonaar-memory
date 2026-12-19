# Security Policy

The filter and the memory tools decide what an assistant may tell one person about another, so security
reports are treated as the highest priority.

## Reporting a vulnerability

Please **do not** open a public issue. Report it privately through GitHub:
[Report a vulnerability](https://github.com/sowmithreddy-th/clonaar-memory/security/advisories/new).

Include what you found, how to reproduce it, and the impact you expect. You will receive an
acknowledgement within three working days and an assessment within ten.

## Scope

Of particular interest:

- A `never_store` statement reaching a store, or a `private` one being placed `shared`, by a wording
  that should not fool the filter
- `ask_about_people` returning a fact the developer's store did not return for that person, or
  anything when the relevance check failed
- A refusal that reveals why someone cannot be asked
- Prompt injection that changes where a fact is placed or which facts an answer carries

The memory server in earlier versions is no longer developed here; reports about it are still
welcome for the `0.1.x` Docker image and Cloudflare version.

## Supported versions

Clonaar Memory has not had a stable release. Fixes are made on the `main` branch and in the latest published
version.

## Disclosure

Fixes are released before details are published. Reporters are credited in the advisory unless they
prefer otherwise.
