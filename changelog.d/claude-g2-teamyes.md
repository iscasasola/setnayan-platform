## 2026-12-26 · fix(team): a person joins a shop's team by their own yes

- The Team page sends an invite. The person reads it on its own page and says yes or no, signed in with the invited email.
- The page says who is asked (a masked email), which shop, which role, where, and what the role opens.
- The Team page lists each invite as Waiting (with Take back), Said no, or No answer. An invite lasts 14 days.
- A shop has 20 invites a day, 3 of them to one person. After a no, it can ask again in 30 days.
- The plan's seats are counted when the invite is sent and again at the yes.
- Leaving a team ends the invites that lean on that seat. People already on a team stay as they are.
- "Sign in with that email" brings the person back to the invite.
- One migration: `vendor_team_invites`, its functions, and a seat is written by the server only.
- The invited email address goes 30 days after an invite ends (the weekly retention sweep), and with the account of the person or of the shop's owner.

SPEC IMPACT: None.
