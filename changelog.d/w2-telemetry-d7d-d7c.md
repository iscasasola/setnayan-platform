## 2026-11-29 · fix(telemetry): D7d chat rule refusals are not problems · D7c no empty delete

Two Admin › Problems rows from the 29 Nov list (`build-sessions/LIST-STILL-BROKEN-2026-11-29.md`, W1-11).

- **D7d (owner ruling 28 Nov, confirmed 29 Nov):** a chat send the server refuses by rule is not a problem.
  - The rules are one list, `CHAT_RULE_REFUSALS` in the new pure `lib/chat-send-refusals.ts`. It holds `attachment_invalid`, `contact_blocked`, `private_words_only`, `fee_words_only`, `plus_unverified`, `private_recipient`, `followup_used`, `not_accepted`, `declined`, `too_long` and `whisper_refused`. `satisfies readonly SendMessageError[]` keeps each one a real code from `lib/chat-send.ts`.
  - `sendChatMessage` (`lib/chat-actions.ts`) reads that list in place of its eleven inline `result.code ===` checks. A rule refusal now returns `{ ok: false, reason, rule }`. The person still reads the reason on the bubble.
  - `lib/telemetry/fault-normalize.ts` `readActionResult` skips a reply whose `rule` is on the list. When a failure has no `error` or `message`, it now files `o.reason` in place of the bare "returned ok:false".
  - `attachment_failed` (the upload broke) is said back the same way but has no `rule`, so it is still filed. So is any unknown rule.
- **D7c:** "＋ Add to your event" (`restoreTileToPlan`) no longer sends a DELETE on `event_category_decisions` when there is no exclusion row. That empty DELETE was filed five times as "DELETE matched zero rows".
  - The read-then-delete moved into `lib/tile-exclusion-remove.ts` `removeTileExclusion`. It reads the `decided_at` stamp first, as before. If no row is found, it skips the delete. If the read fails, it still deletes.
  - What the couple sees does not change: the tile comes back, and the category is kept on the event.
- **Tests:**
  - new: `lib/tile-exclusion-remove.test.ts`
  - `lib/telemetry/every-failure-is-recorded.test.ts` checks every rule skipped, plus unknown rules and errors still filed
  - `lib/a-refused-chat-send-says-why.test.ts` and `lib/category-archive.test.ts` now point at the list and the helper
- **Server actions:** no new export. No migration.

SPEC IMPACT: None. D7d carries out the owner's 28/29 Nov ruling ("chat rule refusals are not problems").
