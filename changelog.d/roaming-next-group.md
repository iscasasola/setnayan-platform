## 2026-12-27 · feat(supplier-scan): Roaming goes from group to group without leaving the camera

The approved 7 Dec drawing (specs `prototypes/supplier_scan_group_vs_roaming_2026-12-07/`) was only half built: the Roaming camera still asked for Done, then New shot, for every group.

- **Start scanning** opens the camera with the next number already open.
- **Next group** is the one button. It closes this shot and opens the next number in one press. It is dimmed until somebody is scanned, and while a scan is on its way.
- **Finish** closes the last shot, says so, then leaves the camera. It waits for a shot or scan still on its way, because leaving first could show a closed shot as open; an empty one gives its number back. The phone's Back only closes the camera, so a guest can still be added to the open shot with Find by name.
- If the next number does not open, the line says the last shot is saved and New shot is there.
- Roaming never shows Prints, on the page or in the camera. With no shot open, the page's one button is Start scanning.
- The words follow: "No shot open" says Tap Start scanning, and the ⓘ describes Next group and Finish.
- Group session is unchanged. No migration, no new server action.

Guard: `the-scanner-is-the-camera.test.ts` (7, 13).

SPEC IMPACT: None. Builds the drawing the owner approved on 2026-12-07.
