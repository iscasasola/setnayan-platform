## 2026-12-25 · fix(access): a helper's changes follow the access the hosts set

- Seven tables that already refused a helper in the app now ask the same question in the database: the event story, papers, meaningful dates, Event Hub sections and drafts, photo challenge answers and a shop's story photos.
- Ten functions ask it too: hiding a photo or caption on the wall, reviewing a shop's photo challenge, finalizing or reopening a Mood Board part, and confirming a delivery.
- Hosts, coordinators, shops, guests and the server work as before.
- One test reads the whole schema and names every exception with its reason.

SPEC IMPACT: None.
