# Architecture decision records

> One file per decision that shapes how the code is built: why it is this way, so nobody re-argues it or quietly
> undoes it. **Product decisions are not recorded here**: they live in the specs corpus `DECISION_LOG.md`, which wins.
> The older locked decisions (web-first, apply-then-pay, the ID format, the brand and domain, no SMS) are audited in
> [`docs/HISTORY.md`](../HISTORY.md) § Locked decisions; they are not copied here.

## How to add one

- Copy the shape below into `NNNN-short-title.md`, the next number. Never renumber; never delete.
- A decision that is replaced stays, marked **Superseded by NNNN**, and the new record says what it replaces.
- Cite the source of the decision (an owner ruling, a DECISION_LOG row, a PR). A record with no source is a proposal,
  not a decision: say so in its Status.

```
# NNNN · Title
Status: Accepted (date) · Superseded by NNNN · Proposed
Source: who decided, where (DECISION_LOG row, PR, ruling)

## Context
## Decision
## Consequences
```

## Index

| # | Decision | Status |
|---|---|---|
| [0001](0001-record-architecture-decisions.md) | Record architecture decisions here | Accepted, 8 Dec 2026 |
| [0002](0002-one-redirect-list-in-middleware.md) | Every retired address forwards from one list, answered in the middleware | Accepted, 2 Oct 2026; widened 6 and 8 Dec 2026 |
| [0003](0003-this-repo-is-the-design-master.md) | This repo holds the master copy of the design rules and tokens | Accepted, 6 Dec 2026 |
| [0004](0004-site-md-is-generated.md) | `SITE.md` is generated from the page files and the redirect list | Accepted, 8 Dec 2026 |
| [0005](0005-the-corpus-is-the-product-truth.md) | Product decisions live once, in the specs corpus | Accepted, 22 Nov 2026 |
