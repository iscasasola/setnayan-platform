## 2026-12-04 · feat(event-hub): a way out to your Home, and "Leave this event" on Me

The owner approved the drawing "as is" on 3 Dec (specs `prototypes/event_hub_exit_and_leave_2026-12-03_fable.html`; DECISION_LOG 2026-12-03 "A WAY OUT OF THE EVENT HUB, AND "LEAVE THIS EVENT" ON ME"). Built 1:1.

- **‹ SETNAYAN:** a 44px button in the top-left corner of every page of the guest Event Hub `/[slug]`, the cover included. It always opens the person's own Home (`/dashboard?hub=1`); pressed, it reads "Opening your Home…".
  - Only a signed-in member of the event gets it (`HubWayOutGate`, server-side; never on the cached hub).
  - A guest with no account sees nothing new. The top-right stays the music slot and the bottom bar is unchanged.
- **Leave this event:** the third pill at the foot of Me, after "Sign out of this invitation". It shows for a signed-in member holding this seat who is not a host, before the day only (`leaveIsOffered`, `lib/leave-event.ts`).
  - It opens a copy of "Leave this chat?" on the house `ConfirmDialog`, with the drawn words. `ConfirmDialog` gains an optional `busy` / `busyLine` for "Leaving…".
  - The action is folded into the existing leave export (`leaveEvent`, was `leaveAutoSurfacedEvent`; scope=event), so no new server action. It reads the guest from the account's own seat, never the form, and re-checks host and day.
  - The reply and the plus-ones' replies become Can't make it. The database's own decline rule frees the seats and takes them out of General chat. The membership is hidden from Home (`event_members.hidden_at`).
  - A fresh reply that is not a no un-hides it (`submitRsvp`), so the invitation link brings them back.
  - Home shows "You left <event>." once, as a closable house notice (`LeftEventLine`). The name comes from the person's own hidden membership.
- **Guard:** `lib/leave-event.test.ts`.
- **Debt down:** the auto-surface leave now reads its write error. One line was removed from `lib/supabase-unread-error.baseline.txt`.
- **No migration, no new notice type, no email.**

SPEC IMPACT: None. It builds the APPROVED drawing. Two drawn answers need schema, so they are not built here and are flagged to the controller in the PR body: where the guest's own leave note is kept, and leaving role and made group chats (`chat_group_leave` refuses a guest).
