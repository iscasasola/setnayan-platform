## 2026-12-27 · fix(prints): a long guest list prints in parts

- Every guest's passes in one file ran out of room on a list of about a thousand. Each picture and each finished page is now packed as it is drawn instead of at the end: the same file, made in about a quarter of the room.
- A list too long for one file is answered with its parts, each with its own Save: "Passes 1 to 335 · Abad to Dizon". Passes go up to 400 in a file, QR codes and place cards up to 1,200, tickets up to 600 as before (past that they were refused; now they come in parts). A list that fits is one file, as it was.
- Where one surname is on both sides of a border, the part says who: "Abad to Santos, Ana", then "Santos, Mila to Yu". Passes go by surname and then first name.
- A long seating pack has the table list and signs as its first part and the place cards, in table order, in the others.
- A part of a list that has changed since the parts were shown is refused, so nobody falls between two parts.
- Everything in one file says plainly that the list is too long for it, and never leaves a piece out.
- After a pick of many, the sentence about somebody who still asks to join fits a phone: a long name is cut, never the advice.
- "Signed in as" is left out where there is no e-mail to show.

SPEC IMPACT: None.
