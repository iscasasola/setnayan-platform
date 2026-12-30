## 2026-12-30 · fix(event day): a note to the emcee is seen

A host, the coordinator or their helper can write the booked emcee a note on the day. It stood only inside one screen of
the emcee's app, and nothing rang.

- The note stands on top of the emcee's event day page, whichever part of it is open. If the notes can't be loaded, the page
  says so.
- The emcee's shop gets one notice in the app and on the phone: the owner, and whoever holds the client. No email.
- The sender reads what is true: "Sent. They get a notice.", or "Sent. It is on their event day page." when no notice went
  out.
- An emcee who can't open the event yet is not offered: "<name> can't get notes here yet."
- "Got it" that did not save says so.
- A shop that was only shortlisted, or was let go, is no longer in the list of emcees.
- On the hosts' Schedule and the coordinator's day page the booked emcee is called the emcee: "Tell the emcee".

One new kind of notice in the database. Until it is there, the note is saved and shown as before and only the notice is
missing.

SPEC IMPACT: None.
