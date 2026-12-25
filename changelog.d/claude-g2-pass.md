## 2026-12-25 · fix(guest): a phone signed in as one guest says so when it opens another guest's link

A guest signed in to their own invitation who tapped a link meant for someone else saw their own page with no word about
it. The page, the invitation's landing and the reply now say "This link is for another guest. You're signed in as …, so
this is your page.", with two buttons: "Open theirs" and "Stay on mine". Nothing of the other guest is shown before that
choice, and nothing switches by itself. Once theirs is open, every page says whose it is and offers "Back to yours".

"Open theirs" is the hosts' own "Open as" press, for the same one invitation and the same browser session. It opens
nothing the link does not already open on a signed-out phone. An opened invitation is never offered to, filled in from,
or saved to the account that opened it.

Guard: `app/[slug]/_components/whose-page-is-this.test.ts` and `lib/the-account-outranks-the-pass.test.ts` (4b).

SPEC IMPACT: None.
