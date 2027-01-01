import Link from 'next/link';
import { studioHubHref } from '@/lib/studio-hub';

import { ADD_ONS, addOnHref } from '@/lib/add-ons-catalog';
import { getKwentoDensity, type KwentoDensityRow } from '@/lib/kwento-density';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';
import { partIsClosed, photosAreOpen } from '@/lib/part-closed.server';
import { PartClosed } from '../_components/part-closed';
import { getCurrentUser } from '@/lib/auth';
import { fetchEventViewer, isDelegateWithoutArea } from '@/lib/event-viewer.server';
import { displayUrlForStoredAsset } from '@/lib/uploads';
import { logQueryError } from '@/lib/supabase/error-detect';
import { ReadRefusedNotice } from '@/app/dashboard/[eventId]/_components/read-refused-notice';
import { PageMasthead } from '@/app/_components/page-masthead';

/**
 * Alaala — the couple's living-memory hub (Lane 2 of the Alaala embed).
 *
 * Owner 2026-06-15: make the Living-Memories pillar ("Alaala" — Tagalog for
 * memory/keepsake) the app's winning piece, embedded throughout. The Studio hub
 * (/add-ons) is the *store*; this is the *story* — it lays out the arc of the
 * day (opening → moment → people → stories → look & sound → kept forever) so the
 * couple sees their wedding as one living memory being assembled, not a flat
 * grid of SKUs. Each stage links into the real catalog feature that fills it.
 *
 * Server component, catalog-driven (no per-event data yet — ownership/"watch it
 * fill with real content" is a follow-up). Calm v2.1 surface, --m-* tokens.
 * Canonical pillar def: spec corpus `03_Strategy/Alaala_Pillar_2026-06-15.md`.
 */

export const metadata = { title: 'Memories' };
export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ eventId: string }> };

// A chip is a catalog feature (by `key`) or an explicit label+href. `note`
// adds a small qualifier (e.g. "free with Papic" for Kwento, which isn't its
// own SKU). `label` overrides the catalog label when set.
type Chip = { key?: string; label?: string; href?: string; note?: string };

type Stage = { eyebrow: string; title: string; line: string; chips: ReadonlyArray<Chip> };

// The arc of the day. Each stage = a memory role; chips = the features that
// fill it. Feeling first; the feature is the quiet means, not the headline.
const ARC: ReadonlyArray<Stage> = [
  {
    eyebrow: 'The opening',
    title: 'How it begins',
    line: 'The first glimpse — your save-the-date and the branded invite that set the tone before anyone arrives.',
    chips: [{ key: 'save-the-date' }],
  },
  {
    eyebrow: 'The moment',
    title: 'What the day actually was',
    line: 'Candid capture by the people right beside you — the reactions and laughter the one camera up front will always miss.',
    // Patiktok left 6 Dec 2026 — a retired name (consolidation audit § 2.8: "alaala still says Patiktok").
    chips: [{ key: 'papic' }],
  },
  {
    eyebrow: 'The people',
    title: 'Everyone who couldn’t be there',
    line: 'Brought into the room — your lola who couldn’t travel, the family overseas — to see your day as if they were standing in it.',
    chips: [{ key: 'panood' }],
  },
  {
    eyebrow: 'The stories',
    title: 'The night, told back to you',
    line: 'The small moments you never saw — your guests leave them for you, in their own words, beside the photo it happened in.',
    chips: [{ key: 'papic', label: 'Photo Notes', note: 'free with Papic' }],
  },
  {
    eyebrow: 'The look & the sound',
    title: 'Unmistakably yours',
    line: 'Your palette, your logo, and your wedding’s own song — woven through every piece so it could only be yours.',
    chips: [
      { key: 'mood-board' },
      { key: 'animated-monogram' },
      // Music Maker (pakanta) left 8 Dec 2026: retired, no longer sold (owner, Phase 8 Q40).
      { key: 'playlist' },
    ],
  },
  {
    eyebrow: 'Kept together',
    title: 'Your front-page story',
    line: 'One living page that moves and grows — yours to keep, and to hold in your hands when you want to.',
    chips: [{ key: 'landing-page' }, { key: 'photo-delivery' }, { key: 'indoor-blueprint' }],
  },
];

// EVERY chip key must name a real add-on. `resolve()` below falls through to
// `chip.key` when the catalog has no entry, so a stale key does NOT error — it
// renders the RAW SLUG as the button's label ("led", lowercase, mid-sentence)
// and links to a page that 404s. That is exactly what shipped on 2026-08-11
// when the LED wall backdrop was removed and this list was not swept: on the
// one screen whose whole job is to feel finished, a couple saw a button
// labelled "led" and tapping it took them nowhere.
//
// A chip carrying its OWN label + href (the Kwento chip) is legitimately
// keyless-in-catalog and is exempt. Static data, so this can only fire while
// editing — it fails `next build`, never a visitor's page load.
{
  const known = new Set(ADD_ONS.map((a) => a.key));
  const stale = ARC.flatMap((s) => s.chips)
    .filter((c) => c.key && !c.label && !known.has(c.key))
    .map((c) => c.key);
  if (stale.length > 0) {
    throw new Error(
      `memories: chip key(s) ${stale.join(', ')} are not in ADD_ONS. They would render ` +
        `as their raw slug and link to a 404. Remove the chip, or give it an explicit ` +
        `label + href.`,
    );
  }
}

export default async function AlaalaPage({ params }: Props) {
  const { eventId } = await params;
  const byKey = new Map(ADD_ONS.map((a) => [a.key, a]));
  // ⚠ THIS PAGE HAD NO IDEA WHO WAS LOOKING AT IT. It carried no
  // `getCurrentUser`, no membership read and no gate of any kind — the
  // dashboard layout's own comment says the per-area question is left to "the
  // moderator RLS policies", which is true for a page that reads through the
  // caller's session and false for one that reads through the service role.
  const viewerUser = await getCurrentUser();
  if ((await partIsClosed(eventId, 'photos')) || !(await photosAreOpen(eventId))) return <PartClosed part="photos" />;
  // ⚠ FAILS CLOSED WITH NO USER. `fetchEventViewer` on a missing id reads as a
  // stranger, and a stranger is not a delegate — so asking it that way would
  // have answered "yes, name them" for a caller with no session at all. The
  // absence of a user is decided here, not inside the helper.
  const mayNameGuests = viewerUser
    ? !isDelegateWithoutArea(
        await fetchEventViewer(await createClient(), eventId, viewerUser.id),
        'guest_list',
      )
    : false;

  // Fetch density map and recent approved stories in parallel.
  // If either fails (Papic not active, no data), we silently hide the sections.
  const admin = createAdminClient();
  // M-08 (final check): a failed read used to make both sections vanish, exactly like an event with no stories yet.
  // It is now marked, and the page says it could not read them.
  let densityFailed = false;
  const [densityRows, { data: recentStories, error: recentStoriesError }] = await Promise.all([
    getKwentoDensity(eventId, 5).catch(() => {
      densityFailed = true;
      return [];
    }),
    admin
      .from('photo_messages')
      .select('message_id, body_text, source_id, guest_id')
      .eq('event_id', eventId)
      .eq('status', 'approved')
      .order('updated_at', { ascending: false })
      .limit(3)
      .then((r) => r, () => ({ data: null, error: { message: 'photo_messages read threw' } })),
  ]);
  const storiesReadFailed = densityFailed || Boolean(recentStoriesError);
  if (recentStoriesError) {
    logQueryError('AlaalaPage.recentStories', recentStoriesError, { event_id: eventId }, 'graceful_degrade');
  }

  // Resolve thumbnail URLs for the top density photos.
  type DensityCard = {
    photoId: string;
    density: number;
    preview: string | null;
    thumbUrl: string | null;
  };

  const densityCards: DensityCard[] = densityRows.length
    ? await Promise.all(
        densityRows.map(async (row: KwentoDensityRow) => {
          // ⚠ `r2_key` DOES NOT EXIST on papic_guest_captures — the keys are
          // `thumb_r2_key` / `display_r2_key` / `r2_object_key`. PostgREST
          // 42703s the whole query on an unknown column, so `cap` was always
          // null and EVERY Kwento density card rendered without its thumbnail.
          // The try/catch could not help: PostgREST returns the error in the
          // result, it does not throw.
          //
          // Prefer the cheapest usable rendition, same chain the library uses
          // (photos-albums.ts): thumb → display → original. The original is
          // skipped once `full_res_dropped_at` is stamped, because that key no
          // longer resolves.
          let thumbUrl: string | null = null;
          try {
            const { data: cap, error: capError } = await admin
              .from('papic_guest_captures')
              .select('thumb_r2_key, display_r2_key, r2_object_key, full_res_dropped_at')
              .eq('capture_id', row.photoId)
              // A photo its guest deleted leaves no picture; the words on it stay.
              .is('guest_deleted_at', null)
              // 🛡 screened only — an unscreened shot is unseen, not safe
              // (review 2026-10-23); the card keeps its badge, no thumbnail.
              .eq('moderation_state', 'clean')
              .maybeSingle();
            if (capError) {
              logQueryError('alaala:densityThumb', capError, {
                eventId,
                captureId: row.photoId,
              });
            }
            const key =
              (cap?.thumb_r2_key as string | null) ??
              (cap?.display_r2_key as string | null) ??
              (cap?.full_res_dropped_at ? null : (cap?.r2_object_key as string | null));
            if (key) {
              thumbUrl = await displayUrlForStoredAsset(key, {
                ttlSeconds: 60 * 60,
              });
            }
          } catch {
            // no thumbnail — card still shows density badge
          }
          return { ...row, thumbUrl };
        }),
      )
    : [];

  // Resolve guest names for the Mga Boses pull-quotes.
  type VoiceQuote = {
    messageId: string;
    text: string;
    authorName: string;
  };

  const voiceQuotes: VoiceQuote[] = [];
  if (recentStories && recentStories.length > 0) {
    const guestIds = [...new Set((recentStories as Array<{ guest_id: string | null }>).map((r) => r.guest_id).filter(Boolean) as string[])];
    // 🔒 THE BYLINE IS A GUEST'S NAME, AND THIS READ IS ON THE SERVICE ROLE.
    // Service role bypasses RLS, so the 2026-08-25 rule — a delegate reads the
    // guest list only where the host granted it — cannot reach this query. The
    // dashboard layout admits every accepted delegate, so without asking, a
    // helper the couple shared nothing with would read the names of everyone
    // who left a story. A refused viewer still sees the stories; they are just
    // not told who wrote them.
    const { data: guests } = guestIds.length && mayNameGuests
      ? await admin
          .from('guests')
          .select('guest_id, first_name, display_name')
          .in('guest_id', guestIds)
      : { data: [] };
    const guestMap = new Map(
      (guests ?? []).map((g: { guest_id: string; first_name?: string; display_name?: string }) => [
        g.guest_id,
        (g.display_name as string) || (g.first_name as string) || 'A guest',
      ]),
    );
    for (const row of recentStories as Array<{
      message_id: string;
      body_text: string;
      guest_id: string | null;
    }>) {
      voiceQuotes.push({
        messageId: row.message_id,
        text: (row.body_text ?? '').slice(0, 200),
        authorName: row.guest_id ? (guestMap.get(row.guest_id) ?? 'A guest') : 'A guest',
      });
    }
  }

  function resolve(chip: Chip) {
    const entry = chip.key ? byKey.get(chip.key) : undefined;
    const label = chip.label ?? entry?.label ?? chip.key ?? '';
    const href = chip.href ?? (chip.key ? addOnHref(chip.key, eventId) : undefined);
    const comingSoon = entry ? entry.status === 'coming_soon' : false;
    return { label, href, comingSoon, note: chip.note };
  }

  return (
    <section className="space-y-10 tab:mx-auto tab:w-full tab:max-w-3xl">
      {/* ── Header — name the pillar + the promise + the guardrail ── */}
      <PageMasthead
        title="Your wedding, kept alive."
      />

      {storiesReadFailed ? <ReadRefusedNotice what="your guests' stories" /> : null}

      {/* ── Most storied moments (only when Kwentos exist) ── */}
      {densityCards.length > 0 ? (
        <div className="space-y-3">
          <p
            className="sn-eye text-terracotta-800"
          >
            Most storied moments
          </p>
          <ul className="flex gap-3 overflow-x-auto pb-1">
            {densityCards.map((card) => (
              <li
                key={card.photoId}
                className="relative shrink-0 w-28 rounded-xl overflow-hidden border"
                style={{ borderColor: 'var(--m-line)', background: 'var(--m-paper-2)' }}
              >
                {card.thumbUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={card.thumbUrl}
                    alt=""
                    loading="lazy"
                    className="h-28 w-28 object-cover"
                  />
                ) : (
                  <div className="h-28 w-28" style={{ background: 'var(--m-paper)' }} />
                )}
                <div
                  className="absolute top-1.5 right-1.5 rounded-full px-1.5 py-0.5 font-mono text-[10px] font-semibold"
                  style={{
                    // Palette-locked gold, not stock amber: terracotta-800 #5C4726
                    // (hottest) and the LIGHT value of terracotta-700 #8C6932 — white
                    // at 10px bold measures 8.81:1 / 5.02:1, both past the 4.5:1 AA
                    // floor the ambers skirted.
                    // ⚠ THESE MUST STAY LITERALS. `bg-terracotta-700` is THEMED and
                    // flips to #A88340 in dark, where this white count would read
                    // 3.51:1 — an AA FAIL. "Tokenize it" is the obvious change and it
                    // is the wrong one; the literal is what keeps dark mode legal.
                    background: card.density >= 3 ? '#5C4726' : card.density === 2 ? '#8C6932' : 'rgba(0,0,0,0.45)',
                    color: '#fff',
                  }}
                >
                  {card.density}
                </div>
                {card.preview ? (
                  <p
                    className="px-2 py-1.5 text-[11px] leading-tight line-clamp-2"
                    style={{ color: 'var(--m-slate)' }}
                  >
                    {card.preview}
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {/* ── The arc of the day ── */}
      <ol className="space-y-4">
        {ARC.map((stage, i) => (
          <li
            key={stage.eyebrow}
            className="rounded-2xl border p-5 sm:p-6"
            style={{ borderColor: 'var(--m-line)', background: 'var(--m-paper-2)' }}
          >
            {/* terracotta-800 (#5C4726, 7.87:1 on this card), as a CLASS not an
                inline var. It was --m-orange-3 #CBA766 = 2.03:1 — worse than the
                3.37:1 gold the W4-A sweep existed to remove, and invisible to that
                sweep because this page paints in vars, not class names. */}
            <span className="font-mono text-[11px] tabular-nums text-terracotta-800">
              {String(i + 1).padStart(2, '0')}
            </span>

            <h2 className="mt-2 text-xl font-semibold tracking-tight" style={{ color: 'var(--m-ink)' }}>
              {stage.title}
            </h2>
            <p className="mt-1.5 max-w-prose text-[14.5px] leading-relaxed" style={{ color: 'var(--m-slate)' }}>
              {stage.line}
            </p>

            <div className="mt-4 flex flex-wrap gap-2">
              {stage.chips.map((chip, j) => {
                const r = resolve(chip);
                const inner = (
                  <>
                    <span style={{ color: 'var(--m-ink)', fontWeight: 500 }}>{r.label}</span>
                    {r.note ? (
                      <span style={{ color: 'var(--m-slate-2)' }}> · {r.note}</span>
                    ) : null}
                    {r.comingSoon ? (
                      <span data-coming-soon style={{ color: 'var(--m-slate-2)' }}> · soon</span>
                    ) : null}
                  </>
                );
                const chipClass =
                  'inline-flex items-center rounded-full border px-3 py-1.5 text-[13px] transition-colors';
                return r.href && !r.comingSoon ? (
                  <Link
                    key={`${chip.key ?? r.label}-${j}`}
                    href={r.href}
                    className={`${chipClass} hover:border-[var(--m-orange)]`}
                    style={{ borderColor: 'var(--m-line)', background: 'var(--m-paper)' }}
                  >
                    {inner}
                  </Link>
                ) : (
                  <span
                    key={`${chip.key ?? r.label}-${j}`}
                    // A "· soon" chip is hidden inside the app before first
                    // paint (lib/store-shell.ts COMING_SOON_ATTR); the web keeps it.
                    data-coming-soon={r.comingSoon ? '' : undefined}
                    className={chipClass}
                    style={{ borderColor: 'var(--m-line-soft)', background: 'var(--m-paper)' }}
                  >
                    {inner}
                  </span>
                );
              })}
            </div>
          </li>
        ))}
      </ol>

      {/* ── Mga Boses — what your guests are saying (only when stories exist) ── */}
      {voiceQuotes.length > 0 ? (
        <div className="space-y-3">
          <div className="flex items-baseline justify-between">
            <p
              className="sn-eye text-terracotta-800"
            >
              Mga Boses · what your guests are saying
            </p>
            <Link
              href={`/dashboard/${eventId}/studio/papic/moderation`}
              className="text-[12px] text-terracotta-800"
            >
              See all →
            </Link>
          </div>
          <ul className="space-y-3">
            {voiceQuotes.map((q) => (
              <li
                key={q.messageId}
                className="rounded-xl border p-4"
                style={{ borderColor: 'var(--m-line)', background: 'var(--m-paper-2)' }}
              >
                <p
                  className="text-[14px] leading-relaxed italic"
                  style={{ color: 'var(--m-slate)' }}
                >
                  &ldquo;{q.text}{q.text.length >= 200 ? '…' : ''}&rdquo;
                </p>
                <p
                  className="mt-1.5 text-[12px] font-medium"
                  style={{ color: 'var(--m-slate-2)' }}
                >
                  — {q.authorName}
                </p>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {/* ── Story Assignments entry-point ── */}
      <div
        className="rounded-2xl border p-5 sm:p-6"
        style={{ borderColor: 'var(--m-line)', background: 'var(--m-paper-2)' }}
      >
        <p
          className="sn-eye text-terracotta-800"
        >
          Story Assignments
        </p>
        <h2 className="mt-2 text-base font-semibold" style={{ color: 'var(--m-ink)' }}>
          Ask the right person to tell each story
        </h2>
        <p className="mt-1 max-w-prose text-[13.5px] leading-relaxed" style={{ color: 'var(--m-slate)' }}>
          Assign a guest to each of the 10 locked editorial moments — the Bridal March, the First
          Dance, the Money Dance and more. They&rsquo;ll get a gentle nudge to write what they
          witnessed, in their own words.
        </p>
        <Link
          href={`/dashboard/${eventId}/alaala/assignments`}
          className="mt-4 inline-flex items-center rounded-full px-4 py-2 text-[13px] font-medium transition"
          style={{ background: 'var(--m-mulberry)', color: 'rgb(var(--sn-on-accent))' }}
        >
          Manage assignments →
        </Link>
      </div>

      {/* ── Close — every piece adds to the Alaala ── */}
      <footer className="rounded-2xl border p-5 text-center sm:p-6" style={{ borderColor: 'var(--m-line)' }}>
        <p className="text-[15px]" style={{ color: 'var(--m-slate)' }}>
          Every piece you add becomes part of your <span className="italic">Memories</span>.
        </p>
        <div className="mt-4">
          <Link
            href={studioHubHref(eventId)}
            className="inline-flex items-center rounded-full px-5 py-2.5 text-sm font-medium"
            style={{ background: 'var(--m-mulberry)', color: 'rgb(var(--sn-on-accent))' }}
          >
            Add to your Memories
          </Link>
        </div>
      </footer>
    </section>
  );
}
