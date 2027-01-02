## 2027-01-02 · fix(walk): round 17 — a band works its song desk, and a list that could not be read says so

- The whole-event walk gains a band: it lists its songs, is booked by its own one-use QR code, and on the day reads the
  couple's playlist, answers a guest's song request, builds a set and pauses requests. It also opens the shop's four QR
  codes and where each one leads.
- Song desk: guest requests or sets that could not be read are said, never "Nothing asked yet" or "Add your first set".
  A band with no songs saved is told to add them, not "Every song you play is already in this set".
- Booked code's scan page and the fit page: when the host's events could not be read, they say so with Try again, never
  "Create your event first". The date is named by the code's own event type, never always "Wedding date".
- Contracts list and the booked code form: an unread contracts list is said, never "No contracts yet".
- Repertoire: a song that could not be saved says so, never "Add a song title" over a typed title.
- The Reviews code says what it does: they scan, sign in, and a client whose booking is done writes a review.

SPEC IMPACT: None
