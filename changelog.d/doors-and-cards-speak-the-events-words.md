## 2026-08-27 · fix(words): three surfaces that still called every event a wedding — and the guard that could not see one of them

The tail of "every event is not a wedding", found by an adversarial pass over PR #4900. Three real
defects, all reachable, none caught by the guard that PR shipped.

### 🚪 The Locked-QR door

`/vendor/lock/[token]` is what a couple sees after scanning a supplier's Locked QR **in person**,
signed out or in. It rendered the label **`Wedding date`** and, when the event had no date yet,
*"Locking in sets your **wedding** date to 3 September 2026."*

**Nothing in that page's four reads filters on event type** — the token read is keyed on the token,
and `listHostEvents` does not even SELECT `event_type`. So a family arranging a wake, having paid a
caterer a downpayment, read that.

🔑 **The other two arms of that same ternary were already type-neutral** — which meant *which*
sentence a mourner read depended on whether their event happened to have a date set.

🔑 **And the sentence is resolved from the EVENT, not the token.** The two are independent: a
supplier whose QR says "wedding" can be locked into the same person's wake.

⛔ **One behavioural fix beside the copy:** `eventTypeKey` defaulted to `'wedding'` when the vendor
left the QR's type as "Any". That is not a fallback, it is a **guess**, and it was spent on the one
screen where the guess is visible — a family with no event yet pressed *"Set up your event"* and was
walked into the **wedding wizard**. The parameter is now simply omitted, so the picker asks.

### 📣 The share card

`/api/og/realstory-slug/[slug]` built `A wedding in ${venueCity}` for **every published story** —
the Facebook/Pinterest unfurl for every public event page, and the 1080×1920 file the host
downloads to post.

The shelf refuses no event type: `EDITORIAL_EXCLUDED_EVENT_TYPES` is deliberately **empty** on the
owner's 2026-08-15 ruling, the five `.eq('event_type','wedding')` filters were removed with it, and
this route's only gate is `data.published`. **`data.eventType` was on the same object, seven lines
from `venueCity` in the loader, unread** — and its own docblock exists because this class of bug
already produced *"Mateo Turns Seven Are Married"*.

### ✉️ The credited-supplier email, and the host's own notice

The "you were featured" email said *"…'s **wedding**, which you worked on"*, *"featured on
Setnayan's **Real Wedding Stories**"*, and *"a featured **wedding** is a great proof point"* — to a
caterer who had worked a wake. The host's in-app notice was titled *"Your **wedding** is featured"*.

⚠ **The product had already renamed the shelf.** Every user-visible string elsewhere — the page
title, its OG cards, the couple's opt-in panel, the couple's own notification — says **Stories**.
This email carried **the last two occurrences of "Real Wedding Stories" in the product**.

The event type was in scope one and two frames up and was thrown away: `assertEligibleShowcase`
already SELECTs `event_type` and tests it, then returns only a name. The word is now resolved once,
from a read that was already happening.

⛔ **"every couple browsing for inspiration" is LEFT ALONE**, and so is *"Couples planning their own
day"*. Those name **Setnayan's customer base**, not the reader's event — whether Setnayan still
describes its customers as couples now it serves seventeen kinds is a **positioning call and the
owner's**, exactly as the doors guard already ruled for the four lines it pardons rather than
rewrites.

### 🛡 The guard problem — the most reusable part

#4900's new rule claims its file set is derived *"so a door added tomorrow is covered on the day it
is written"*. It derives on the **DoorShell import** — so it is derived over **PORTED doors, not
over DOORS**. `/vendor/lock/[token]` never adopted the shell and was **invisible to it** while
telling every event type it was a wedding.

🔑 **A DERIVED GUARD IS ONLY AS WIDE AS THE PROPERTY IT DERIVES ON.** Adopting the shell is a thing
a door can decline to do. A second derivation now keys on something a token door **cannot avoid
being**: its own route carries a `[token]` segment. That is what makes it a door — a stranger
arrives holding a secret from a link or a QR, with no session — and no file can opt out of its own
path.

**Coverage: 23 doors → 43.** Each derivation is **floored separately** and both counts are printed:
a single combined floor lets one half go to zero while the other holds the total above the line,
which is a sweep that has silently stopped covering a whole class of door.

🪤 **The wider sweep found two offenders on its first run and BOTH were false alarms** — a module
path (`from '@/lib/vendor-couple-invite'`) and a URL query param (`/signup?as=couple`), matched
because an import specifier and a URL are both quoted strings. Narrowed on the **separator**, never
on the file: a word a person reads is preceded by a space, a quote or nothing; a word inside a path
is preceded by `/ = & ? - . _`. Real copy is untouched by that test, which is why it narrows without
blinding.

### Guards — 12 mutations, occurrence count printed before → after, every one RED

New: `lib/a-featured-story-is-not-always-a-wedding.test.ts` (6 rules, each with a FLOOR that must
first FIND the thing it is about). All three surfaces sit behind `server-only` modules or a route
needing a database, so a source guard is the only one available — which is exactly why every rule
here fails if it cannot locate its target.

🪤 **One of my own rules was decoration and the mutation run said so:** it asked whether the OG
route file contained `articleFor(` *anywhere*. Deleting the import left the call site standing and
it stayed **GREEN** — and the reverse, typing an `A` in front of the resolved noun while the import
sat unused, would have passed just as happily. **A file-level count cannot say which EXPRESSION
still uses a thing.** Rescoped to the descriptor statement itself.

### Refuted, not fixed

The vendor-dashboard share titles saying *"a wedding we helped create"* are **correct**: both their
loaders filter `.eq('event_type','wedding')` (`lib/recap-vendor.ts`, `lib/realstories-vendor.ts`).
Verified rather than assumed.

SPEC IMPACT: None. Copy and a guard; no price, SKU or owner-locked decision moves.
