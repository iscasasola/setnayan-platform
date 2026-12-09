# Dress code looks that twirl: the plan

> Drawing and plan only. No product code is in this PR. Fable drew it; Opus builds it after the owner's OK.
> The drawing is `index.html` beside this file (script-free, light and dark).
> Owner, 9 Dec 2026: "on our gown maker, we have an animation called twirl… is it possible that we display an
> animation of their dress code doing the twirl or the spin effect? So that will be the new outfit look of the
> different avatars for each dress code."

## 1 · The answer

**Yes. Film each look once, colour it on the phone.**

We render every look's twirl one time, on our side, from the real gown maker stage. Each look becomes one small
muted clip in plain ivory. The guest's phone plays the clip and lays the couple's exact colours over it, the same
way today's flat figure is coloured (`RoleFigure`: a drawing, the role's colour clipped to a mask and multiplied).
No 3D engine runs on the guest's phone. Nothing is rendered, uploaded or stored per event.

## 2 · What exists, what is missing (RULE 0)

| | Where | State |
|---|---|---|
| The 3D figure, dressed, with the Twirl | `app/_components/plan3d/kit/gown-figure-3d.tsx`, `lib/gown/motion/turn.ts` (`GOWN_TWIRL_STYLES`, `gownStartTwirl`, `gownStepTurn`) | **Exists.** Women only. |
| Each role's outfit as a gown maker design | `lib/gown/role-looks.ts` (`GOWN_OUTFIT_LOOKS`, `gownRoleDesign`) | **Exists** for bride, ninang, bridesmaid, flower girl, guest (woman): 30 role outfits. |
| A lab that draws them | `/dev/gown-maker-lab?view=roles` (`app/dev/gown-maker-lab/lab.tsx`); proof shots in `build-sessions/gown-role-looks/` | **Exists.** |
| The dress code figure and its colouring | `app/_components/role-figure.tsx`, `lib/role-figure.ts` (`zoneTints`), `lib/attire-figures.ts` (`FIGURE_ART`, the artwork seam) | **Exists.** Flat drawings, 7 to 9 KB each. |
| The bridge from a dress code pick to an outfit | `lib/seat-plan-look.ts` (`seatLookRoleOf`, `allowedOutfits`, `VARIANT_OUTFIT`) | **Exists.** |
| A standing 3D man | none | **Missing.** `role-looks.ts`: "Men's outfits (suits, barong) are outside the Gown Maker". The only 3D man is the seat plan's seated bake (`public/seat-plan/carmina-figs.json`), paused by the owner on 3 Dec (`SEAT_MANNEQUIN_READY = false`). His source is in the corpus: `prototypes/gown_maker_2026-11-27/mannequin/male.json` and `prototypes/carmina_seat_plan_3d_2026-12-02/bake/`. |
| A clip of a twirl, and a player for it | none | **Missing.** This plan. |

**Delta:** the pictures change (through the seam that already exists), and a small player is added. No stored data,
row, word, colour rule or layout changes.

## 3 · The look

- Each figure in the dress code is the gown maker's plain mannequin (no face, no skin tone) in that role's shape
  and the couple's colours.
- It stands still at first paint. It turns once when its row first comes onto the screen, and again on a tap.
- Women and girls **twirl**: the gown maker's "Classic" twirl. Its real pace curve
  (`gownStepTurn`: `1.0 + 2.6 · sin(π · u)` radians a second over one full turn) runs **2.68 s**: the side at
  0.87 s, the back at 1.34 s, three-quarters at 1.82 s. The skirt opens at the peak and settles at the end.
- Men and boys **spin**: the same turn and pace, no flare.
- The last frame is the first frame, and both are the still already on the page. Nothing jumps.
- It never loops.

Roles drawn (the real rows, `ATTIRE_ROWS` in `lib/attire-rows.ts`): the celebrant, Bride, Groom, VIP and
Immediate Family, Principal Sponsors, Secondary Sponsors, Nikah principals, Maid and Matron of Honor, Best Man
and Best Woman, Bridesmaids, Groomsmen, Bearers and Flower Girl, Officiants, Guest. A row of two shows two
figures, as today.

## 4 · The delivery decision

Numbers measured on `origin/main` (`50f54f1832`), 9 Dec 2026.

| | (a) Live 3D on the guest's phone | (b) A clip per look, made when the couple saves, on R2 | (c) One clip per look, made once by us, coloured on the phone |
|---|---|---|---|
| **Bytes before the first twirl** | About **0.9 MB** compressed, once: the stage's code is 1,297,972 bytes minified and **393,936 gzip** (three.js is 779,501 of it; esbuild bundle of `gown-figure-3d.tsx`, React left out), `public/gown/female.glb` is 618,604 bytes and **465,085 gzip**, `shoe-pump.json` is 52,748 bytes. | About 60 KB per look (estimate, see below). First paint is the still. | About 60 KB per look (estimate), plus about 2 KB of player code. First paint is a still the size of today's. |
| **A whole dress code** | No more bytes. | About 18 figures in a wedding with every row filled: about 1.1 MB if the guest scrolls past all of them. | The same at most. A look shared by two rows is fetched once. The files are the same for every event, so they stay cached. |
| **Phone CPU and GPU** | High. Each look is built on the phone, then the cloth is moved every frame. 18 looks is 18 builds. | Low: the video chip decodes. | Low: the video chip decodes, and one small draw per frame lays the colour on. |
| **Battery** | High while the section is on screen. | Low: 2.7 s per figure. | Low: 2.7 s per figure. |
| **Older Android** | Real risk. The house caps phone 3D (`lib/phone-gpu-budget.ts`) because the 3D plan crashed the iPhone app on 29 Oct. Many figures need many WebGL surfaces, and phones allow few. | Safe: baseline H.264. | Safe: baseline H.264 and a one-quad WebGL1 draw. If either is missing, the still stays. |
| **Guest-page round trips** | 0 new database reads. 3 new file requests. | 0 new reads only if the clip addresses ride in `dress_code_config`; otherwise 1 more. | **0 new reads.** One file request per look seen. `lib/guest-hub-speed.test.ts` keeps `hub: 8`, `me: 8`. |
| **Offline** | Still only, unless the 0.9 MB was cached. | Still only, unless that clip was seen. | Still only, unless that clip was seen. The still rides the image cache (`public/sw.js`, `setnayan-images`), as today's drawing does. |
| **The couple changes a colour** | Right at once. | **Wrong until re-made.** New clips each time, rendered on the couple's own device (which must load all of (a)), encoded, uploaded, the old ones cleaned up. A closed tab means no clip. Breaks "it adjusts real time with the event hub" (owner, 28 Sep). | Right at once: the colour was never in the clip. |
| **Men** | Not possible today. | Not possible today. | Possible: made on our side (step 2). |
| **New things to run** | None, but a heavy page. | A render-and-upload flow, an upload door, a place for addresses (new column or JSON key), a clean-up job, a migration. | One script we run when a look is added. Clips are plain files. No migration. |

**The clip size is an estimate, said plainly.** A stand-in encode (a real gown maker frame of the ninang's
Filipiniana, squeezed to fake a turn, 288 × 400, 72 frames, H.264 baseline, CRF 30) came to **19,977 bytes** for
one panel. Three panels are put at about 60 KB. Real cloth and lace will cost more than the stand-in. Step 1
measures real clips, and a test pins the ceiling at **90 KB a clip**. If a look cannot fit, it drops to 24 frames
a second before it drops quality.

### Recommendation: (c)

1. It is the only one that keeps the guest's first paint and round trips exactly as they are and still works on
   an old Android.
2. It is the only one where a colour change is right at once. The shapes are a fixed list. Only the colour is the
   couple's, and the phone already lays colour on for free.
3. It is the only one that can include the men, because the work happens on our side, not on a phone.

(b) is (c) plus a per-event render that nothing needs. (a) is right for the gown maker, where one person
designs one gown, and wrong for a page where 18 figures greet every guest on mobile data.

## 5 · How (c) works

**One clip per look.** Three panels side by side in one H.264 file, each 256 × 384:

| Panel | Holds | Used for |
|---|---|---|
| 1 | The figure shaded, the cloth in plain ivory | The picture |
| 2 | Her outline, white on black | Cutting her out, so she stands on any Event Hub theme |
| 3 | Where each colour zone is, as grey steps | Laying the couple's colours on (`a` garment, `t` tie, `s` shirt, `v` vest, `p` pants: the zones `zoneTints` already uses) |

**One still per look.** Frame 0 of the same render, as a WebP with a mask per zone. It is the same kind of file
`FIGURE_ART` holds today, so `RoleFigure` draws it with no new code.

**The player** is a small client piece. For a figure whose row is on screen it:

1. fetches the clip (`preload="none"` until then; muted, `playsinline`);
2. draws each frame into a canvas laid exactly over the still: colour × panel 1 where panel 3 says so, cut out
   by panel 2 (one WebGL1 quad from one shared hidden canvas, copied to the figure's own 2D canvas);
3. at the last frame, removes the canvas and lets the clip go. The still is all that is left.

At most two clips play at once. The rest wait their turn.

## 6 · Honest states

| State | What the guest sees |
|---|---|
| **Loading** | The still, from first paint. No spinner, no grey box, no layout shift. The clip is asked for only when the row is on screen. |
| **A phone that can't run it** (no video, no WebGL, the clip fails or stalls for 4 s) | The still. No message: nothing the guest needs is missing. |
| **Reduced motion** | The still. No clip is fetched. A tap does nothing. |
| **Data saver** (`navigator.connection.saveData`) | The still. A tap fetches and plays that one clip. |
| **Low Power Mode on iPhone** (self-starting video can be refused) | The still. A tap plays it. |
| **Offline** | The still, from the image cache. A clip seen before may play from cache. |
| **A look with no render yet** | Today's flat drawing, exactly as shipped. A row changes to the new look only when every figure in it has one, so a row never mixes the two kinds of picture. |
| **Not said yet** (Studio only) | The dotted outline, as today. It never twirls. |
| **Nothing picked** | Nothing, as today ("nothing picked, nothing shown"). |

The "fallback is today's flat figure" rule in the brief holds for a look with no render. For a phone that cannot
play the clip, the fallback is the new still, which costs the same bytes as today's drawing and matches its row.

## 7 · What the couple sees

Studio, Palette + Dress Code, the Attire row (`mood-board-studio.tsx`, `palette-section.tsx`):

- Nothing new to press. Nothing to wait for. Nothing to save beyond what they save today.
- Picking a Wear changes the figure, and it turns once in the new outfit.
- Changing a colour recolours it at once, with no turn.
- The Event Hub Maker's canvas shows exactly what the guest will see, because it draws the same component.

## 8 · The build, file by file (for Opus)

Three steps. Each is its own PR. Guests see no change until step 3.

### Step 1 · Make her clips, and prove the size (no guest-facing change)

| File | Change |
|---|---|
| `apps/web/app/_components/plan3d/kit/gown-figure-3d.tsx` | One optional prop for the lab only (suggested: `bake?: { fps: number; onFrame: (n: number) => void; pass: 'beauty' \| 'zones' }`): step the stage by a fixed `1 / fps` instead of the clock, and offer a flat zone pass. Default path untouched. If the stage can be stepped from outside without a prop, do that instead. |
| `apps/web/app/dev/gown-maker-lab/lab.tsx` | New `?view=twirl-bake&fx=<role>&body=<outfit>`: the stage alone on a clear ground, neutral ivory (`gownRoleDesign(role, outfit, '#EFE9DC')`), Sharp quality, the Classic twirl, stepped by frame. |
| `apps/web/scripts/gen-attire-twirls.mjs` (new) | Drives the lab with Playwright, grabs each frame's three panels, packs them with ffmpeg (H.264 baseline, `+faststart`, no audio), writes frame 0 as the still and its zone masks, and writes the manifest. Run by hand when a look is added. Not a lint baseline. |
| `apps/web/public/attire/twirl/` (new) | `<look>.<hash>.mp4`, `<look>.webp`, `<look>-<zone>.webp`. Hashed names, so they cache for good. |
| `apps/web/lib/attire-twirls.ts` (new, generated) | The manifest: per look its clip, frames, frame rate, panel size, zones. Pure data. |
| `apps/web/lib/attire-twirls.test.ts` (new) | Every clip ≤ 90 KB. Every still ≤ 12 KB. Every manifest file exists. Every look in `GOWN_OUTFIT_LOOKS` that a dress code can pick has a clip, or is on a short listed-with-reason gap list. |

The look list for step 1 is the 30 role outfits `gownRolePreset` returns for `GOWN_ROLE_LOOK_ROLES`.
A women's pantsuit and a women's barong are not gowns: they stay flat until step 2 covers trousers.

**Gate before step 2:** a contact sheet of the real stills and three real clips in `build-sessions/`, with the
measured bytes, for the owner's eye.

### Step 2 · Make his spin (no guest-facing change)

| File | Change |
|---|---|
| Corpus `prototypes/carmina_seat_plan_3d_2026-12-02/bake/` | A standing pose beside the seated one (skip the seat and chair fit), from `mannequin/male.json`. The outfits (`outfits.mjs`) are the body's own surface pushed out, so they stand as they sit. DECISION_LOG row first. |
| `apps/web/app/dev/seat-plan-3d-lab/` | A `twirl-bake` view: one standing man, plain three.js, the same pace curve (`gownStepTurn`), the same three panels. |
| `apps/web/scripts/gen-attire-twirls.mjs` | A second source for men and boys. Same output. |
| `apps/web/public/attire/twirl/`, `lib/attire-twirls.ts` | The 14 men's outfits (`suit`, `three_piece`, `double_breasted`, `slim`, `tuxedo`, `vest_tie`, `vest_bow`, `barong`, `polo_barong`, `jusi`, `mandarin`, `shirt_chinos`, `polo_slacks`, `shirt_slacks`). |

**Gate before step 3:** the owner looks at the standing men. He paused the seated mannequin on 3 Dec ("not yet
ready"); this must pass his eye before any guest sees it.

### Step 3 · Show it (the guest-facing change)

| File | Change |
|---|---|
| `apps/web/lib/attire-figures.ts` | `FigureArt` gains optional `twirl` (from `lib/attire-twirls.ts`). `FIGURE_ART` points a look's still at its 3D render when one exists. This is the seam the file already names: "New drawings replace the files and the size table; nothing else moves." Add `rowHasTwirls(people)`: true only when every figure in the row has a render. |
| `apps/web/lib/role-figure.ts` | `roleFigurePeople` picks the 3D art only when `rowHasTwirls` is true for the row. `zoneTints` unchanged. |
| `apps/web/app/_components/role-figure.tsx` | New prop `twirl?: 'seen' \| 'change' \| 'off'` (default `off`). When on and the art has a clip, each person is wrapped in the player. It stays a server component with no hooks. |
| `apps/web/app/_components/role-figure-twirl.tsx` (new, `'use client'`) | The player in § 5. Loaded with `next/dynamic` (`ssr: false`), so the page's first bundle does not grow. No `three` import. `IntersectionObserver` at 0.6, a queue of two, reduced motion, `saveData`, the 4 s give-up, tap to replay (pointer only: the figure stays `aria-hidden`, as today, because the words beside it say what to wear). |
| `apps/web/lib/twirl-compositor.ts` (new) | The one-quad WebGL1 draw, about 40 lines. Pure of React. Returns null where WebGL1 is missing. |
| `apps/web/app/[slug]/_components/dress-code-widget.tsx` | `twirl="seen"` on: the reader's own look (`mineFigure`), each row's figures, and the two hero figures of `GuestsBoard`. **Not** on the small 104 px design pictures. |
| `apps/web/app/dashboard/[eventId]/studio/mood-board/_components/mood-board-studio.tsx`, `palette-section.tsx` | `twirl="change"` on the Attire figures: once when the Wear changes. |
| `apps/web/lib/guest-hub-speed.test.ts` | No change. It must still pass at `hub: 8`, `me: 8`. |
| `apps/web/lib/dress-code-twirl-is-free-at-first-paint.test.ts` (new) | Source guard: the player is a dynamic import; nothing under `app/[slug]` imports `three` or `gown-figure-3d` for it; the clip is `preload="none"`; reduced motion and `saveData` fetch nothing; a row mixes no two kinds of art. |
| `apps/web/lib/the-dress-code-shows-every-pick.test.ts` and its neighbours | Must pass unchanged: rows, words and dots do not move. |
| `changelog.d/<branch>.md` | `SPEC IMPACT:` a DECISION_LOG row for the owner's approval and the retired illustrations. |

Not touched: `events.dress_code_config`, `events.role_palette`, any migration, any server action, the prints
(`lib/print-set.server.ts`), the reminders, the 3D seat plan, the gown maker's own screens, the Ugat map
(no new page, table or door).

## 9 · Reused, not re-made

- `RoleFigure` stays the one figure. `FIGURE_ART` stays the one artwork seam. `zoneTints` stays the one colour rule.
- The twirl is the gown maker's own (`gownStartTwirl`, `gownStepTurn`): the clip is that stage, filmed.
- The shapes are `GOWN_OUTFIT_LOOKS`; a pick lands on one through `seatLookRoleOf` and `allowedOutfits`.
- The lab is the shipped `/dev/gown-maker-lab`. The men's source is the corpus bake.
- No new button, sheet, input or setting.

## 10 · What this removes

- A look's illustrated figure, once its 3D still and clip exist. The file stays in `public/attire/` as the
  fallback until every row is covered, then a clean-up PR removes the unused ones.
- Nothing else.

## 11 · Proof the build must show (Part E)

- Real frames beside this drawing: still, mid-twirl, end, at 375 px light and dark, and desktop.
- A phone with reduced motion on: no request for any `.mp4` (network log).
- A phone with Data saver on: no `.mp4` until a tap.
- First paint: the same requests as today plus nothing (network log, before any scroll).
- `pnpm preflight` green; `lib/guest-hub-speed.test.ts` unchanged.
- The measured size of every clip, in the hand-over.

## 12 · For the owner to decide

| | Recommended | The other choice |
|---|---|---|
| **1 · The look** | The plain mannequin replaces the illustrated people, look by look. | Keep the illustrated people; no twirl. |
| **2 · The men** | Go live once, when both her twirl and his spin have passed your eye (steps 1 and 2 are invisible to guests). | Go live after step 1 with the women-only rows (Bride, Bridesmaids). Every row with a man stays flat until step 2. |
| **3 · When it moves** | Once when first seen, again on a tap. Never a loop. | Only on a tap (no clip is fetched until asked). |

## 13 · Not verified, said plainly

- **No real twirl was filmed for this drawing.** The frames in `index.html` are drawings of the figure. The dev
  server on this Mac did not answer, and this worktree has no install. The real stills shown are the shipped
  proof shots in `build-sessions/gown-role-looks/`.
- **The clip size is an estimate** from a stand-in encode (§ 4). Step 1 measures it.
- **The live-3D code size** is an esbuild bundle, not the Next.js production chunk. The real chunk will differ a
  little; the scale (about 0.9 MB with the body file) will not.
- **Phone CPU for live 3D was not timed.** It is described from the code (a build per look, cloth each frame, the
  frame governor, Battery saver), not measured on a device.
- **Low Power Mode refusing self-starting video** is known iPhone behaviour, not tested here. The plan does not
  depend on it: a refused play leaves the still.
- **The standing man** does not exist yet. Step 2 is real work with its own owner gate.
