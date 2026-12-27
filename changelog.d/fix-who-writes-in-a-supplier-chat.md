## 2026-12-25 · fix(chat): a view-only helper reads a supplier's chat

- In a supplier's chat the hosts, their coordinator and a helper with Suppliers on Edit write. A helper with Suppliers on View reads: plain words stand where the message box was, and hearts, votes, decisions and asks are shown without their buttons.
- The coordinator's place in the chat is closed only by the hosts' one off switch. Their own shop's chat always stays.
- A supplier the hosts opened a part of the event to writes in their own shop's chat.
- "Answer" stands only on what the reader may answer; the others read "See". A line about a payment is for who may read the amounts.
- Blocking the shop and filing a complaint about the booking are the hosts'. "Report this conversation" works for everybody in the chat.
- "Amount to pay" on a quote is the hosts'. A shop with a seat on the event reads its own name on its own chat.
- Group chats are unchanged: whoever is in one writes in it.

SPEC IMPACT: None.
