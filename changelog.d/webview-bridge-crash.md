## 2026-12-04 · fix(telemetry): an in-app browser's own bridge errors are no longer counted as page crashes

The Problems list showed "page crashes" on /start (`WebViewJavascriptBridge is not defined`) and /for-suppliers (`Error invoking postMessage: Java object is gone`), the two pages the Facebook ads open inside Facebook's own browser. Neither is ours: no code of ours names either bridge, they are the in-app browser's injected scripts, and the page stays usable (checked at 375 px with Facebook Android and iOS user agents). The crash observer now skips a listed in-app bridge message only when it also came from outside our bundle (no `/_next/` file or stack frame); the same words from our bundle are still a crash. Each crash row now also stores where its script lives (`script`, `ours`, `line`), and the "Uncaught " prefix is dropped so the name scrub no longer stores "Uncaught Error" as "[name]". Held by `in-app-browser-bridge-noise.test.ts`.

SPEC IMPACT: None
