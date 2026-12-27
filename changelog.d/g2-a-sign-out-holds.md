## 2026-12-27 · fix(event-hub): signing out of an invitation holds from the press, with or without signal

- A guest pass now counts only together with a small companion cookie, one per event. The page removes it when the guest confirms the sign-out; our server finishes the rest with the next request that reaches it.
- With no signal the page says "Signed out on this phone. We'll finish it when there is signal." Where the browser does not allow it, it says that signing out needs internet.
- Passes already on phones keep working and get their companion on the next page opened. A page already on its way at the press brings nothing back (a one-day note per event). No migration, no extra read on a usual visit.
- The cookie page names both small cookies and how long they are kept.
