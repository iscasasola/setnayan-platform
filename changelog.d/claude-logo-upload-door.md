## 2026-12-03 · feat(logo): "Upload your own" door in the logo sheet

The owner approved the drawing `logo_upload_door_2026-12-03` (DECISION_LOG "UPLOAD YOUR OWN DOOR IN THE LOGO SHEET"). Uploading a logo already worked in the Maker's Logo editor (Add a layer › Image), but few people found it. This PR adds a door to it.

- **The "Your logo" sheet:**
  - With a logo, two quiet doors sit side by side under the preview: **Change your logo** and **Upload your own**.
  - With no logo yet, **Make your logo** stays the main button and **Upload your own** is the second door. The line now reads "Make one in the Maker, or upload the one your designer made."
  - A viewer with no Maker sees neither door, as before.
- **The Logo editor:** the new address `?add=image` opens it on Add a layer with the Image row marked. The editor does not open the photo picker by itself, because a browser opens it only when the person taps. Without `add=image`, the editor opens as it did before.
- **On a logo that already has layers**, after an image is read, the editor asks once: "Use it as your whole logo?"
  - **Use it as my logo** removes the other layers from the draft. The Maker's ↺ Undo brings them back.
  - **Add it to this logo** keeps them. ✕, Escape and Back also keep them.
  - Guests see no change until Apply.
- No new server action, migration or storage.

SPEC IMPACT: the logo sheet gains an "Upload your own" door, and the Logo editor gains the `?add=image` address and the "Use it as your whole logo?" question (drawing `logo_upload_door_2026-12-03`, DECISION_LOG row already in the corpus).
