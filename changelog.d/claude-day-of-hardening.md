## 2026-12-13 · fix(day-of): weak signal, the photo heal, and fewer round trips at the door

Getting ready for the first real wedding on 18 Dec (`cale-ice`, about 100–300 guests on phones, venue Wi-Fi and data may be weak).

- **Lie-fi at the venue** (`public/sw.js`). Venue Wi-Fi often shows "connected" while no data gets through. The browser still reports online, and a fetch can wait more than a minute without answering or failing. A guest who had saved their Event Hub (Me, Find my seat, the ticket) was left looking at a blank page while the saved copy sat in the cache. Now a kept page or kept ticket gives the network **6 s** (`OFFLINE_SLOW_NAV_MS`). After that, the saved copy opens, marked as a saved copy just as it is offline. The late network answer still refreshes it, or ends it if the page is no longer sealed to this guest (a rotated QR, a removed guest). A page nobody kept is unchanged: it waits on the network as before. Who may open a copy and the leak rules are unchanged.
- **Papic photos stuck "unscreened"** (`lib/papic-upload/guest-lane.server.ts`, `vendor-lane.server.ts`). Sometimes a photo's first safety screen fails to finish (for example, the classifier times out on bad signal). That photo stays hidden from the live wall and from the couple until it is re-screened. Until now, re-screening ran only when someone opened `/admin`. Each camera's record step now starts the same re-screen in `after()`. A database claim inside the job still limits it to one run every ~20 minutes.
- **Door check-in** (`checkInGuest`). The membership read and the guest read now start at the same time as the helper gate, instead of after it. Every verdict is still checked in the same order as before, so no refusal changes. That saves about two round trips per scan.
- **The guest's QR picture** (`/api/guest/qr`). The event is now read at the same time as the guest, and the owner's address and the QR look are read together. That saves two round trips per save.
- Tests:
  - 🔒 `tests/e2e/the-day-works-with-no-signal.spec.ts`: Find my seat opens offline; on lie-fi, Me (with its ticket) and Find my seat open from the saved copy in under 12 s; on slow 3G with signal, the fresh page from the network wins. Confirmed failing on the old `sw.js`.
  - 🔒 `lib/papic-nsfw-rescreen-sweep.test.ts`
  - 🔒 `lib/the-door-reads-start-together.test.ts`
  - The service-worker unit harnesses now use real timers for the worker's long waits and add `clearTimeout`.

SPEC IMPACT: None. No product decision changed. These fixes make the existing offline and Papic rules hold on a weak network.
