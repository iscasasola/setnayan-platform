## 2026-12-03 · fix(ui): the "updated" notice floats over the page instead of pushing it down

Owner, 2 Dec, on a phone screenshot: "reload must be a popup? it misaligns the design". The "Setnayan was updated while this page was open · Reload · Hide" notice stood in the page flow above the header. It is now a fixed card under the safe area (16 px gutters, the app column's width, above the header, below every sheet), dropping in with the motion tokens, with the same Reload and Hide. The lifted path over sheets is unchanged. New guard `lib/the-notice-never-pushes-the-page.test.ts`.

SPEC IMPACT: None
