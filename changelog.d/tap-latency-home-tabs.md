## 2026-12-10 · fix(motion): a tab answers the finger at once, no slide waits for the server, and Home's tabs move like the event's

Owner, 10 Dec, on his phone: "pressing a button is not realtime. there is like a 1 second delay" · "facebook's buttons responds instantaneously". And: "on user home dashboard, the pages did not make the same transition as the events dashboard".

- **A tab lights under the finger.** The pill and the ink used to move only once the next page had landed. Now the press of another tab lights it from the pointerdown (`going` in `BottomNavFlat`).
  - Only the look moves: `aria-current` stays the address's.
  - A press taken back gives the look back after 400 ms; a tap whose page never lands gives it back after 30 s, a safety net only.
- **No slide waits for the server.** The tab slide held the old frame for up to 600 ms, and a bar-set change for up to 1.2 s, waiting for the route. On a phone network the route rarely came that fast, so nothing moved for about a second.
  - Both now hold the frame for at most `SHAPE_BUDGET_MS` (100 ms, `lib/page-arrival.ts`): long enough for the new page's prefetched `loading.tsx` or its kept copy.
  - Past the budget the slide is let go, and the old page stays live.
  - The page comes in from the tab's side when it lands (`noteTabArrival` → `tab-fwd` / `tab-back`, Move on Settle at the Push's safe distance). One arrival, never a frozen frame.
- **Home's tabs move like the event's.** Events · People · Memories are one page, `/dashboard?seg=…`.
  - `NavSlideController` used to let a press that kept the path go through unslid, and Home's body played its own 28 px slide (`SlideIn`, `home-seg-in`).
  - Now a tab that changes only the query takes the same slide (`tabMove` in `lib/nav-slide.ts`). It waits for the section's `PageEnter` to mount (`whenNextPageMounts`), under the same shape budget.
  - `HomeSegBody` is that `PageEnter`, keyed by section. Its own slide is gone.
  - `?seg=` addresses, deep links, Back and the bar's scroll memory are unchanged.
- **Guards** (each sabotage seen red):
  - `app/_components/nav/a-tap-answers-at-once.test.ts`: the press lights at once; every View Transition starter is bounded by the shape budget; a late page comes from the tab's side; no bar link opts out of prefetch; every tab's page has a loading boundary, or is named with its reason.
  - `app/_components/nav/home-tabs-move-like-event-tabs.test.ts`
- **Labs:** `/dev/arrival-lab` and `/dev/home-arrival-lab`, dev only.
- No migration, no server action, no new words.

SPEC IMPACT: None. It applies MOTION_STANDARD § 5 #29 (Slide) and § 5 #30 (Push distance), the #8952 arrival rule, and the 24 Oct "one tab slide on every dashboard" ruling, as written. The owner's 10 Dec quotes set the target: a tab answers on the pointerdown.
