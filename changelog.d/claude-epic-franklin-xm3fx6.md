## 2026-12-04 · chore(ios): version 1.0.1 (build 11) for the new App Store screenshots

Version 1.0 is live ("Ready for Distribution"), and Apple locks a live version's screenshots and preview. To put up the new store screenshots, the owner needs a 1.0.1 version in App Store Connect with a 1.0.1 build attached.

- `apps/mobile/ios/App/App.xcodeproj/project.pbxproj`, in both build configurations:
  - `MARKETING_VERSION` 1.0 → 1.0.1
  - `CURRENT_PROJECT_VERSION` 10 → 11
- `Info.plist` reads both through `$(MARKETING_VERSION)` and `$(CURRENT_PROJECT_VERSION)`, so it is unchanged.
- No app code changes. The shell loads https://www.setnayan.com (`capacitor.config.ts`), so 1.0.1 runs exactly what 1.0 runs.
- Android is unchanged. Play screenshots are part of the store listing and need no build.
- ⚠ **Owner step on the Mac:** `npx cap sync ios` → Xcode → Product → Archive → Distribute App → App Store Connect. Then, on the 1.0.1 page, pick the build, replace the iPhone 6.9" screenshots and preview, and add "What's New". If TestFlight already holds a build ≥ 11, raise the build number before archiving.

SPEC IMPACT: None
