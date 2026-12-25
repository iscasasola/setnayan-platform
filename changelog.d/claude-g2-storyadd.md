### fix(supplier): a booked shop can add photos and clips to the couple's story again

- "From your camera" refused every photo and clip with "That upload location isn't allowed", because the upload door read
  the shop's id in the folder name as an event's id. It is now checked against the shop itself.
- The upload door asks one question for a shop's folder: is this the shop's owner, its team or Setnayan staff. The same
  kind of question it already asks for an event's folder.
- These photos stay outside the shop's own storage count, as before.
- The test that knows every upload folder now also sees a folder kept in a variable.

SPEC IMPACT: None.
