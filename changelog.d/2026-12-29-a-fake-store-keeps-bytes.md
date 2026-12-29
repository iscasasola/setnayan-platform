## 2026-12-29 · test(offline): the service-worker tests' fake store keeps bytes, not a live Response

- `sw-offline-copies.test.ts` failed now and then: with no signal a saved script came back `undefined`. The worker had not lost it. The file was still in the store, but reading it threw "Body has already been consumed".
- Cause: the fake store kept one `Response` and handed out clones. In Node, when an unread clone is garbage collected, the original is spent too. A browser's cache builds a new `Response` on every read.
- `lib/stored-response.test-helper.ts` keeps the bytes and builds a new `Response` per read. All five service-worker test files use it. `lib/stored-response.test.ts` forces a garbage collection, and refuses a live `Response` store in those files.
- `public/sw.js` is unchanged, and no assertion was changed.

SPEC IMPACT: None
