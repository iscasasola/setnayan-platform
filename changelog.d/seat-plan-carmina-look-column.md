## 2026-12-02 · db(guests): `guests.seat_look` — where a guest's picked seat look is kept (seat plan step E)

Seat plan step E draws every seated guest as the gown maker's mannequin in the 3D room (approved drawing v8). A guest picks their look — outfit within the couple's dress code, colour, skin tone, hair, bangs — from their Event Hub link, with no login. This migration adds the one place that pick is kept: `guests.seat_look jsonb`, NULL until they pick (the room then draws their role's default from the dress code). A check keeps it a small object. No new policy: it sits under `guests`' existing RLS, and only the guest's own RSVP-style server action writes it.

This PR is the column alone, waiting for the owner's GO. The writer (the guest's save from the look sheet) and the reader (the 3D room) ship in the step E PR once the GO is given. Verified: the PGlite migration replay plus the three Ugat guards (`ugat-concept-coverage`, `ugat-both-ends`, `ugat-schema-claims`) pass with it, 10/10.

SPEC IMPACT: None — the column stores the pick the approved drawing v8 already specifies; no product rule changes.
