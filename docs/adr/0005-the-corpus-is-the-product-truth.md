# 0005 · Product decisions live once, in the specs corpus

Status: Accepted (22 Nov 2026)
Source: owner ruling, 22 Nov 2026: "one source, never two copies" (`CLAUDE.md`, "Where the truth lives").

## Context
Copies of the same decision in the repo and the corpus drifted, and two pages then told a person two different things.

## Decision
Product decisions live in the specs corpus (`iscasasola/Setnayan-specs`). Files in this repo (`CLAUDE.md`,
`PRODUCT.md`) summarise and point; when they disagree with the corpus, the corpus wins and the repo file is fixed in
the same PR. The code's own truth is the code and its guard tests. Design is the one exception: see 0003.

## Consequences
A PR whose changelog fragment has a `SPEC IMPACT:` other than None also changes the corpus, DECISION_LOG row first.
