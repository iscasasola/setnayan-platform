## 2026-12-24 · feat(chat): report a group chat, and leave it, from its ⋮

Owner, 8 Dec 2026 (Phase 8 layouts, question 3): group chats get the ⋮ menu. A group had none, so nobody could report from inside one (App Store guideline 1.2).

- **The chat:** a group's head carries the same ⋮ as a supplier chat. Everyone in the group sees "Report this conversation". Hosts also see "Leave this chat", which opens the shipped "Leave this chat?" box. No Block: that is one person to one person.
- **The report:** the same form and reasons. `target_type = 'group_chat'`, `target_id` = the thread. The reporter must be in the group.
- **Privacy:** the report never names its event, because an event's hosts can read the reports that do. A new constraint holds that.
- **A sent report says so**, in every chat: "Report sent. Our team reviews every report." The menu used to close without a word.
- **Admin › User reports:** the row shows the group's name and event, never its messages.
- **Migration:** `20271391667068_report_a_group_chat.sql` (constraints only).

SPEC IMPACT: None. Builds a decision already in DECISION_LOG (2026-12-08).
