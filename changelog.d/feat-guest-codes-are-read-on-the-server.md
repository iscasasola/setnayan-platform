## 2026-12-26 · refactor(guests): a guest's code is read by the server

Pages that hand out invitations, print codes or match a scan now ask the server for a guest's code, after the check of who is asking. Which guests a person sees is decided as before. A new code is made only by the database, which ends the old one at once. A test names any query that asks for the code another way, and says what to do instead.

SPEC IMPACT: None.
