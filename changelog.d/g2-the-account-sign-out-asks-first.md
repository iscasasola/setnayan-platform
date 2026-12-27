## 2026-12-27 · fix(accounts): "Sign out" says when it needs internet, and what would be lost

- Every "Sign out" of an account asks our server first: "Signing out…" while it waits, "Signing out needs internet" when no answer comes. Then nothing is sent and nothing on the phone is erased.
- A supplier with changes still waiting to be sent is told how many before they are lost.
