## 2026-12-25 · fix(chat): a view-only helper reads a supplier's chat

- In a supplier's chat the hosts, their coordinator and a helper with Suppliers on Edit write. A helper with Suppliers on View reads: plain words stand where the message box was, and hearts, votes, decisions and asks are shown without their buttons.
- The coordinator's place in the chat is closed only by the hosts' one off switch. Their own shop's chat always stays.
- Group chats are unchanged: whoever is in one writes in it.

SPEC IMPACT: None.
