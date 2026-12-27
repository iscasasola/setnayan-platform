## 2026-12-27 · fix(accounts): "Sign out" says when it needs internet, and what would be lost

- Every "Sign out" of an account asks our server first: "Signing out…" while it waits, "Signing out needs internet" when no answer comes. Then nothing is sent and nothing on the phone is erased.
- A supplier with changes still waiting to be sent is told how many before they are lost.
- Signing out also ends this device's alerts for that account (browser and iPhone app); "Sign out of all accounts" ends them for every account on the device. Other devices, and another account that stays on this one, keep theirs.
