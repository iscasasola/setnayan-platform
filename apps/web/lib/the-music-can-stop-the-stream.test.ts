/**
 * the-music-can-stop-the-stream.test.ts — LS7, 2026-09-03.
 *
 * ── THE FACT THIS GUARDS ────────────────────────────────────────────────────
 * YouTube runs Content ID against a LIVE stream in real time
 * (support.google.com/youtube/answer/3367684). On a match it replaces the
 * broadcast with a placeholder image and warns the host to stop; if the content
 * keeps playing the stream is "temporarily interrupted or terminated". And it
 * catches LICENSED music: unless the rights holder has allowlisted that channel,
 * "your live stream can be interrupted even if you've licensed the third-party
 * content".
 *
 * 🔑 WHY THIS NEEDED ITS OWN GUARD RATHER THAN A LINE IN THE EXISTING ONES. The
 * three notices already on the buy sheet all fail BEFORE the day — payment lead
 * time, YouTube's 24-hour activation, the laptop. Late, but survivable. This one
 * fails at the processional, in front of everyone watching from abroad, and the
 * moment does not come back. A Filipino wedding plays licensed music
 * continuously, so it is the default path, not an edge case.
 *
 * ── THE TWO WAYS THIS COPY GOES BACK TO BEING USELESS ───────────────────────
 *   1. It gets shortened to "don't use copyrighted music" — the version every
 *      other product ships and every couple ignores, and which a couple who PAID
 *      for a licence will correctly read as not being about them. So the
 *      licensed-music clause is pinned separately from the interruption itself.
 *   2. It gets written as a disclaimer instead of a precaution. A couple can act
 *      on this — they choose the processional music — so the alternative (live
 *      musicians, royalty-free tracks) is pinned as hard as the risk.
 *
 * ── AND THE HALF THAT IS NOT THE BUYER'S RISK AT ALL ────────────────────────
 * A strike on a SETNAYAN POOL channel lands on a channel that also holds OTHER
 * couples' archives, and YouTube terminates a channel at three strikes with
 * "all your videos will be taken down". One couple's processional can delete
 * another couple's wedding film. `live-studio-roam-provision.ts` has known this
 * since Wave 9 — "isolates concurrency + copyright-strike blast radius" — in a
 * DOCBLOCK nobody on either side of the decision ever read. Both the couple
 * buying the hosted channel and the ADMIN placing an event on one are pinned
 * here, because the admin is the person who actually creates the exposure.
 *
 * Its own file so it cannot conflict with a concurrent PR (same reason
 * `changelog.d/` fragments are per-PR files).
 *
 * Run from apps/web: `pnpm test:unit`
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '@/lib/strip-comments';
import { MUSIC_RIGHTS_NOTICE } from './live-studio-readiness';
import {
  POOL_CHANNEL_SHARED_STRIKE_NOTICE,
  mayBroadcastOnSharedChannel,
} from './live-studio-pool-only';

const HERE = dirname(fileURLToPath(import.meta.url));
// STRIPPED. Every assertion below is about code or rendered copy, never about a
// docblock — and a comment that merely TALKS ABOUT the music risk must not be
// able to satisfy a check that the copy reaches a human. That is the exact
// failure mode `strip-comments.ts` exists for.
const src = (rel: string) => stripComments(readFileSync(join(HERE, rel), 'utf8'));

const BUY_PAGE = '../app/dashboard/[eventId]/studio/live-studio-control/page.tsx';
// 🧭 Phase 8 (owner Q35, 8 Dec 2026): the hosted-channel add-on and the channel step's warning moved from the Live
// Watch page into the control room, so the page that sells Live Watch has ONE button.
const HOSTED_CHANNEL_UPSELL = '../app/_components/live-studio/hosted-channel-upsell.tsx';
const CONTROL_ROOM = '../app/panood/control/[eventId]/page.tsx';
const PUBLIC_PAGE = '../app/(shell)/panood/page.tsx';
const ADMIN_BOARD = '../app/admin/live-studio-channels/page.tsx';
const SETUP_PAGE = '../app/dashboard/[eventId]/studio/panood/setup/page.tsx';
const GO_LIVE_ACTION = '../app/dashboard/[eventId]/studio/panood/setup/actions.ts';

/* ── 1 · The notice itself says all four things ───────────────────────────── */

test('⭐ the notice names the MID-STREAM interruption, not a vague policy warning', () => {
  // "You are responsible for the music you play" is a disclaimer. The thing a
  // couple has to understand is that the broadcast STOPS, while it is happening.
  assert.match(
    MUSIC_RIGHTS_NOTICE,
    /cut it off mid-ceremony|stop(s|ped)? (the|your) (stream|broadcast)/i,
    'never says the stream is cut — reads as a policy footnote, not a risk',
  );
  assert.match(
    MUSIC_RIGHTS_NOTICE,
    /processional|first dance/i,
    'never names WHEN it bites, which is what makes it real to a couple',
  );
});

test('⭐ the notice names the LICENSED-MUSIC trap — the half everyone omits', () => {
  // Without this clause the notice is the generic "don't use copyrighted music"
  // line, which the couple who paid for a licence reads and correctly ignores.
  // They are exactly who this exists to protect.
  assert.match(
    MUSIC_RIGHTS_NOTICE,
    /even with music you have PAID to license|even if you.{0,3}ve licensed/i,
    'the licensed-music trap is gone — this is now the version everybody ignores',
  );
  assert.match(
    MUSIC_RIGHTS_NOTICE,
    /allowlist/i,
    'never says WHY a licence does not help, so the claim reads as wrong',
  );
});

test('⭐ the notice is a PRECAUTION — it names what to play instead', () => {
  // Copy that states a risk without an action is legal cover. The couple picks
  // the processional music; this is a decision they can still make.
  assert.match(
    MUSIC_RIGHTS_NOTICE,
    /live musicians/i,
    'no alternative offered — the notice teaches nobody anything',
  );
  assert.match(
    MUSIC_RIGHTS_NOTICE,
    /royalty-free/i,
    'no alternative offered for recorded music',
  );
});

test('⭐ the notice covers the RECORDING too, which fails on a different clock', () => {
  // Content ID also runs over the archive, so a stream that survived the day can
  // still be claimed afterwards. /panood promises "you can keep the recording";
  // this is the caveat on that promise.
  assert.match(
    MUSIC_RIGHTS_NOTICE,
    /recording can still be claimed or muted/i,
    'a surviving stream still loses its archive, and nobody is told',
  );
});

/* ── 2 · It reaches the buy sheet, in the array, by name ──────────────────── */

test('⭐ the buy sheet receives the notice BEFORE the money moves', () => {
  // A constant nobody renders is not a warning. Matched through the whole array
  // shape rather than a substring: that is what stops a future edit dropping one
  // of the other three while this one still passes.
  const page = src(BUY_PAGE);
  assert.match(
    page,
    /notice: \[LEAD_TIME_NOTICE, YOUTUBE_READY_NOTICE, ENCODER_BUY_NOTICE, MUSIC_RIGHTS_NOTICE\]/,
    'the fourth pre-purchase fact never reaches the buy sheet',
  );
  assert.match(
    page,
    /from '@\/lib\/live-studio-readiness'/,
    'not imported from the shared module — a second copy will drift',
  );
});

/* ── 3 · The public page answers it ───────────────────────────────────────── */

test('⭐ /panood answers the music question, with the failure AND the fix', () => {
  // Same rule as the notice: naming the risk without naming what to play instead
  // is a disclaimer. A couple reads this page while deciding whether to buy.
  const page = src(PUBLIC_PAGE);
  assert.match(page, /What about the music\?/, 'the public page never raises it at all');
  const faq = page.slice(page.indexOf('What about the music?'));
  const answer = faq.slice(0, faq.indexOf('},'));
  assert.match(
    answer,
    /stop it altogether|cut/i,
    'the answer never says the stream stops — the whole point of asking',
  );
  assert.match(
    answer,
    /paid to license/i,
    'the answer omits the licensed-music trap',
  );
  assert.match(
    answer,
    /live musicians|royalty-free/i,
    'the answer names no alternative, so it teaches nobody anything',
  );
});

/* ── 4 · The pool-channel shared risk, on BOTH surfaces ───────────────────── */

test('⭐ the shared-strike sentence names the OTHER couples and the termination', () => {
  // The risk of a pool channel is not the buyer's — it is every other couple's.
  // Both halves are load-bearing: "shared" alone sounds like bandwidth.
  assert.match(
    POOL_CHANNEL_SHARED_STRIKE_NOTICE,
    /other couples/i,
    'never says whose weddings are also on the channel',
  );
  assert.match(
    POOL_CHANNEL_SHARED_STRIKE_NOTICE,
    /three strikes/i,
    'never states YouTube’s actual threshold',
  );
  assert.match(
    POOL_CHANNEL_SHARED_STRIKE_NOTICE,
    /takes down every video|all your videos/i,
    'never states the consequence — one couple can delete another couple’s film',
  );
});

test('⭐ the hosted-channel BUYER is told before they add it', () => {
  // Inside the add-on section, not the footnote: this is the one thing about the
  // option a buyer cannot work out for themselves.
  const page = src(HOSTED_CHANNEL_UPSELL);
  // ⚠ MATCHED AS A JSX RENDER `{NAME}`, never as the bare symbol. The bare symbol is
  // satisfied by the IMPORT LINE ALONE, so a version of this guard that matched it
  // would stay green with the paragraph deleted — the constant present, imported,
  // and reaching no human. Caught by mutation-testing this very assertion.
  assert.match(
    page,
    /\{POOL_CHANNEL_SHARED_STRIKE_NOTICE\}/,
    'the hosted-channel add-on never RENDERS the shared-strike risk',
  );
  const upsell = page.slice(page.indexOf('function HostedChannelUpsell'));
  assert.match(
    upsell,
    /POOL_CHANNEL_SHARED_STRIKE_NOTICE/,
    'the sentence is on the page but NOT in the add-on section a buyer reads',
  );
});

test('⭐ the ADMIN placing an event on a shared channel is told too', () => {
  // The admin creates the exposure — this is the person who needs it most, and
  // the person the Wave 9 docblock has been silently keeping it from.
  // Same rule as above: the RENDER, not the import.
  assert.match(
    src(ADMIN_BOARD),
    /\{POOL_CHANNEL_SHARED_STRIKE_NOTICE\}/,
    'the channel-pool board never RENDERS what reuse costs',
  );
});

test('⭐ both surfaces use the SAME constant, so they cannot tell different stories', () => {
  // Same reason ENCODER_NOTICE and poolOnlyConnectNotice() are constants: two
  // inline copies of one fact is exactly how the buyer and the admin end up
  // believing different things about the same channel.
  for (const rel of [BUY_PAGE, ADMIN_BOARD]) {
    assert.match(
      src(rel),
      /from '@\/lib\/live-studio-pool-only'/,
      `${rel} does not import the shared constant — it holds its own copy`,
    );
  }
});

/* ── 5 · …and it must reach a host who never bought the add-on ────────────── */

/**
 * 🚨 WHY SECTION 4 WAS NOT ENOUGH, measured on origin/main 2026-09-03.
 *
 * LS7 placed the strike warning inside `HostedChannelUpsell`, on the premise that
 * buying the hosted-channel add-on is what puts a couple on a Setnayan channel.
 * The premise is false — `panood/setup/actions.ts` claims a pool channel under
 * `liveStudioRoamEnabled()` with NO entitlement check — and LS6 deactivated that
 * SKU the same day, so `if (!owns && !onSale) return null` made the whole section,
 * warning included, render as nothing for every host.
 *
 * 🔑 EVERY TEST IN SECTION 4 STAYED GREEN THROUGH THAT. They read source text, and
 * the source was intact; the pixel was not. These pin the surfaces that are NOT
 * gated on the dead SKU.
 */

test('⭐ the warning renders on a surface NOT gated on the hosted-channel add-on', () => {
  // The add-on section opens with `if (!owns && !onSale) return null`, so a pin on
  // it alone is satisfied by a section nobody can see.
  //
  // ⚠ AND NEITHER PAGE CAN BE PINNED BY THE BARE RENDER `{NOTICE}`. Mutation-testing
  // this very test found both holes:
  //   · BUY_PAGE also renders the notice inside HostedChannelUpsell — the dead
  //     section — so a page-wide match is satisfied by the copy that shows nobody.
  //     Scoped to YoutubeChannelPanel, the surface that actually renders.
  //   · SETUP_PAGE binds it to `const sharedChannelWarning`, so `{NOTICE}` matches
  //     the BINDING even when the value is mounted nowhere. Deleting either mount
  //     left this green. Counted instead — one mount per exit.
  // Scoped to the control room's channel step (`<section id="connect">`), where every host connects.
  const ctrl = src(CONTROL_ROOM);
  const at = ctrl.indexOf('id="connect"');
  assert.notEqual(at, -1, 'the control room has no channel step — re-derive where the warning must sit');
  const panel = ctrl.slice(at, ctrl.indexOf('</section>', at));
  assert.match(
    panel,
    /\{POOL_CHANNEL_SHARED_STRIKE_NOTICE\}/,
    'the channel step — the surface every host sees — never renders the warning',
  );
  assert.match(
    panel,
    /mayBroadcastOnSharedChannel\(ownsHostedChannel\)/,
    'the channel panel does not gate on the predicate the go-live action uses',
  );

  const setup = src(SETUP_PAGE);
  assert.match(
    setup,
    /mayBroadcastOnSharedChannel\(ownsHostedChannel\)/,
    'the setup page does not gate on the predicate the go-live action uses',
  );
  assert.match(
    setup,
    /\{POOL_CHANNEL_SHARED_STRIKE_NOTICE\}/,
    'the setup page never renders the shared-channel warning',
  );
});

test('⭐ the warning is OUTSIDE the connect-state branch, not in one arm of it', () => {
  // 🔑 THE SECOND HALF OF THE SAME DEFECT, and it survived the first fix. The setup
  // page picks between FOUR connect states (not-ready / connected / unmeasured /
  // ConnectCTA). The warning first went inside ConnectCTA — one arm — so a host who
  // had ALREADY connected their own channel rendered `ConnectedPanel` and saw
  // nothing. That host is not safe: the go-live action resolves a POOL token FIRST
  // and only then falls back to their BYO grant, so a connected host lands on a
  // shared channel just as easily.
  //
  // Whether an event may be pooled is independent of which connect state is showing,
  // so the warning must not sit in any arm. Pinned by ABSENCE from the arms — a
  // presence check on the page cannot tell "rendered once for everyone" from
  // "rendered for one quarter of hosts".
  const setup = src(SETUP_PAGE);
  for (const arm of ['function ConnectCTA', 'function ConnectedPanel']) {
    const i = setup.indexOf(arm);
    assert.notEqual(i, -1, `${arm} is gone — re-derive where the warning must sit`);
    // Slice to the next top-level `function ` so the window is that component only.
    const rest = setup.slice(i + arm.length);
    const end = rest.indexOf('\nfunction ');
    const body = end === -1 ? rest : rest.slice(0, end);
    assert.ok(
      !body.includes('POOL_CHANNEL_SHARED_STRIKE_NOTICE'),
      `the warning moved back inside ${arm} — hosts in the other connect states lose it`,
    );
  }
});

test('⭐ the COPY and the ACTION share one predicate, so they cannot disagree', () => {
  // The whole 2026-09-03 defect was the copy believing an entitlement decides this
  // while the action asked the flag. Since 2026-10-02 (owner ruling 2026-09-14 — a
  // shared channel is never automatic) the ACTION asks the entitlement too, so the
  // copy moved with it, as this test always demanded.
  const action = src(GO_LIVE_ACTION);
  // ⚠ actions.ts has TWO `if (liveStudioRoamEnabled()) {` sites. Anchored on the one
  // that resolves the pool TOKEN, and bounded tightly enough that the other cannot
  // satisfy it — an unbounded [\s\S]* would let either site pass for the other.
  assert.match(
    action,
    /if \(liveStudioRoamEnabled\(\)\) \{\s*const pooled = await resolveEventBroadcastToken\(/,
    'the go-live action no longer claims the pool through resolveEventBroadcastToken — ' +
      'mayBroadcastOnSharedChannel() must be re-derived from whatever now decides it',
  );
  // …the ONE door onto the pool asks the hosted-channel entitlement before anything…
  const provision = src('./live-studio-roam-provision.ts');
  const checkout = provision.slice(provision.indexOf('export async function checkoutPoolChannel'));
  const gateAt = checkout.indexOf('await eventHoldsHostedChannel(admin, eventId)');
  const firstPoolRead = checkout.indexOf("from('live_studio_roam_channel_pool')");
  assert.ok(gateAt > -1, 'checkoutPoolChannel no longer asks for the hosted channel — the copy predicate lies again');
  assert.ok(gateAt < firstPoolRead, 'the hosted-channel check must run before any pool read or claim');
  // …and the predicate the copy uses is that same pair: the flag AND the ownership.
  const poolOnly = src('./live-studio-pool-only.ts');
  const fn = poolOnly.slice(poolOnly.indexOf('export function mayBroadcastOnSharedChannel'));
  assert.match(
    fn.slice(0, 200),
    /return liveStudioRoamEnabled\(\) && ownsHostedChannel === true;/,
    'the copy predicate drifted away from the one the action actually uses',
  );
});

test('⭐ the predicate is a real read of the flag AND the ownership, not a hardcoded value', () => {
  // A predicate stuck on `true` would warn every host on every surface forever,
  // which reads as working and is how the coupling above stops being checked.
  assert.equal(typeof mayBroadcastOnSharedChannel(true), 'boolean');
  // Whatever the flag says, an event without the hosted channel is never warned —
  // the server will never put it on a shared channel.
  assert.equal(mayBroadcastOnSharedChannel(false), false);
});
