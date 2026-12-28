## 2026-12-28 · fix(chat): a full-screen page opened from a chat is drawn over the chat on a phone

- On a phone, "Decision", "Poll" and every other full-screen page a chat opens were drawn under the chat, and the chat stopped answering until the page was reloaded. The chat now steps down while one is open and answers again when it closes. One rule for all of them, shared with the one for a picked client.

SPEC IMPACT: None.
