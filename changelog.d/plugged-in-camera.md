## 2026-12-28 · feat(photobooth): shoot with a camera plugged into the iPhone

- Photobooth and photo suppliers can plug a camera into the iPhone app with a USB-C data cable and shoot with it. Each new
  photo comes to the open number, gets its frame and look, and is sent like one taken with the phone (owner, 28 Dec 2026
  "start the plugged-in camera"; the screen is the drawing approved 27 Dec 2026).
- New iOS plugin `SetnayanCamera` (`SetnayanCameraPlugin.swift`, Apple's ImageCaptureCore). It only reads: it never
  deletes, changes or writes to the card. Photos already on the card when it is plugged in are left alone.
- The strip says the camera's name and state (connecting · connected · disconnected · not sending · not allowed). When the
  cable goes, the phone's shutter comes back.
- A photo keeps the number that was open when it was taken. Next group and Finish wait for photos still on their way.
- A lying-down photo gets a lying-down frame in Roaming, so nobody at the sides is cut off.
- ⓘ Scanner gains "Plug in your camera" with the setting for each brand, and "Copy camera report" for testing.
- Nothing changes in a browser, on Android, or in the app already in the App Store: the plugin arrives with the next iPhone
  build.
- Not proven yet: a real camera. The brand settings follow the plan and are confirmed in the real-camera test.

SPEC IMPACT: `0012_papic/Camera_Bridge_USB_Any_Brand_Plan_2026-12-10.md` (hold lifted, I1 built), the photobooth plan's P4,
DECISION_LOG row 28 Dec 2026.
