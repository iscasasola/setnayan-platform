## 2026-12-27 · fix(papic): a camera that is shut starts again by itself

- When the event's credits come back, or the host opens a guest's camera, the open camera starts without a reload: about once a minute while the page is seen, on coming back to it, when the phone is online again, and on "Check again".
- The shots that waited on the phone are sent by themselves, each once.
- The question rides in the look request the camera already sends. Who may shoot is still decided on the server, for every shot.
- No migration, no new server action.
