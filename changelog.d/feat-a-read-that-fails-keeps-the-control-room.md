## 2026-12-26 · fix(live): a check that did not answer never closes a running control room

- The control room asks one short question before it refreshes itself. While the event or the person's seat can't be checked, the room on screen stays as it is, and the show with it. After a minute it says so.
- Cameras, extras and what is on air keep the last answer that was really read, in the desktop app, in the program window and on the page.
- A real "no" (removed, off air, a camera taken out) still closes at once, picture and sound together.
- A page opened fresh while the event can't be checked says that it couldn't open, with a button to try again.
- A press in the room whose check did not answer says that it wasn't saved, and stays in the room.
- A new version of the site no longer reloads a page that carries a show: the control room while on air, the program window, a camera phone that is sending. The control room says that a newer version is ready and loads it after the show.

SPEC IMPACT: None.
