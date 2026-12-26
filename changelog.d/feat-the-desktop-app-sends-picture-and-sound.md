## 2026-12-26 · feat(live-studio): the desktop app sends the show's picture and its sound

The desktop control room now builds the show's sound from the cameras on it, follows the camera on air, and sends both. The picture no longer waits for the sound: before a press on the page, or when the computer stops the sound, silence is sent in its place and the page asks for a press. On a computer whose sound loses time the show stays with the event's clock. A computer without a video chip for H.264 uses what the browser offers, and the strip says when the computer is too slow, when the camera on air sends no sound, and when this computer can't make the video or the sound at all.

The answers about OBS on Live Watch's page and at the purchase now also name the program window's sound.

Not tried by a person on a Mac or a Windows laptop yet, so the page for the desktop app keeps saying that sending from it is not ready.

SPEC IMPACT: None.
