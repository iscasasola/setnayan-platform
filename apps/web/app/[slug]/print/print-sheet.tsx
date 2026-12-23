// ============================================================================
// A3 broadsheet print keepsake — the sheet render (pure server markup)
// ============================================================================
//
// NO scripts, NO <video>, NO animations. The couple's mark renders in its
// STILLEST form (a static frame). Clips render as their poster still with a
// "scan to watch" caption. The QR colophon is ALWAYS the last element on the
// last side. Front = always full; back = only when `hasBack` (needsBackPage).
// ============================================================================

import { type ReactElement, type ReactNode } from 'react';
import { HeroMonogram } from '@/app/_components/hero-monogram';
import type { HeroMonogramData } from '@/lib/hero-monogram-data';
import { watchLiveOccasion } from '@/lib/watch-live-occasion';
import type { ComposedCopy } from '../_components/editorial/compose';
import type { EditorialData, DayChapter } from '../_components/editorial/data';
import type { EventWords } from '../_lib/event-words';
import type { DrawnSheet } from '@/lib/story-pages';
import { refsOnSheets, withoutPlacedMedia } from '@/lib/story-sheet';
import { mastheadEdition } from '@/lib/story-spine';
import { PRINTED_STAMP_LIMIT } from '@/lib/a-withdrawal-reaches-every-copy';
import {
  nameplate,
  editionCenter,
  prettyCategory,
  needsBackPage,
  splitChapters,
  orderSheetsForPrint,
} from './keepsake-layout';
import { ArrangedSheet } from '../_components/story/arranged-sheet';

// ── small presentational helpers ─────────────────────────────────────────────

function SectionRule({ title, note }: { title: string; note?: string }): ReactElement {
  return (
    <>
      <div className="k-section-rule">
        <span className="k-section-title">{title}</span>
      </div>
      {note ? <p className="k-section-note">{note}</p> : null}
    </>
  );
}

/** The couple's mark, STILL. The bespoke/uploaded SVG (a clean static frame) or
 *  the couple's real static lockup via HeroMonogram with animation forced off;
 *  the text-circle is HeroMonogram's own fallback for events with no mark. */
function StillMonogram({ mono, fallback }: {
  mono: HeroMonogramData | null;
  fallback: { text: string; color: string };
}): ReactElement {
  if (mono) {
    return (
      <div className="k-monogram">
        {/* animatedMonogram=false forces every HeroMonogram branch to its static
            render (no StudioRevealPlayer / AnimatedMonogramHero / WebGL). */}
        <HeroMonogram
          event={mono.design}
          monogram={mono.monogram}
          animatedMonogram={false}
          bespokeSvg={mono.bespokeSvg}
        />
      </div>
    );
  }
  return (
    <div className="k-monogram">
      <div
        aria-hidden
        style={{
          display: 'flex',
          height: '20mm',
          width: '20mm',
          alignItems: 'center',
          justifyContent: 'center',
          borderRadius: '9999px',
          border: `2px solid ${fallback.color}`,
          background: 'var(--k-cream)',
          fontFamily: 'var(--k-display)',
          fontStyle: 'italic',
          fontSize: '16pt',
          color: fallback.color,
        }}
      >
        {fallback.text}
      </div>
    </div>
  );
}

function ChapterCard({ chapter, names }: { chapter: DayChapter; names: string }): ReactElement | null {
  const lead = chapter.media[0];
  if (!lead) return null;
  // A clip prints as its poster still (no <video>); a photo prints as its still.
  const still = lead.type === 'clip' ? lead.posterUrl ?? lead.url : lead.url;
  return (
    <figure className="k-chapter">
      <div className="k-chapter-media">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={still} alt={`${names} — a moment from the day`} loading="eager" decoding="sync" />
        {lead.type === 'clip' ? (
          <figcaption className="k-chapter-clipcap">&#9654; living moment — scan to watch</figcaption>
        ) : null}
      </div>
      {chapter.time ? <p className="k-chapter-time">{chapter.time}</p> : null}
      {chapter.title ? <figcaption className="k-chapter-title">{chapter.title}</figcaption> : null}
      {chapter.writeUp ? <p className="k-chapter-writeup">{chapter.writeUp}</p> : null}
    </figure>
  );
}

/**
 * The QR colophon — ALWAYS the last element on the last side.
 *
 * ══ THE VERSION STAMP (`07` Q6, owner-ruled 2026-09-09 · `04` §3) ═══════════
 *
 * 🔑 WHAT THE STAMP CAN DO: tell a person holding this paper the exact moment it
 * was true, so they can scan the code beside it and see whether the story has
 * moved on.
 *
 * ⛔ WHAT IT CANNOT DO, AND WHY THE COPY SAYS SO OUT LOUD: reach a printed page.
 * A guest can withdraw their photograph at any time and it comes down from the
 * story within seconds — and it stays on every copy already printed, for ever.
 * **Paper cannot be recalled.** A copy printed BEFORE this shipped carries no
 * stamp at all and can never know anything. So the sentence beneath the date
 * offers the reader an ACTION (scan and look) instead of a reassurance we are
 * not able to keep, and no copy on this sheet may imply that a printed page is
 * updated, corrected, recalled or kept current.
 *
 * ⚠ NO STAMP ⇒ NO LINE, never today's date. An unstamped story is exactly the
 * pre-S14 case; printing "as it stood today" for it would invent the one fact
 * this whole feature exists to make honest.
 */
/** Exported so the A4 booklet's closing page can share the identical
 *  colophon rather than a second hand-copied one — see a4-sheet.tsx. */
export function Colophon({
  qrSvg,
  hideWatermark,
  stampLine,
}: {
  qrSvg: string;
  hideWatermark: boolean;
  stampLine: string | null;
}): ReactElement {
  return (
    <footer className="k-colophon">
      {/* Inline QR SVG string generated server-side from the existing QR
          machinery (lib/qr renderUrlQrSvg). dangerouslySetInnerHTML is the
          standard way this codebase inlines its QR SVGs. */}
      <div className="k-colophon-qr" aria-hidden dangerouslySetInnerHTML={{ __html: qrSvg }} />
      <div className="k-colophon-copy">
        <p className="k-colophon-lead">
          Scan to return to the living story — the clips, the voices, the whole night.
        </p>
        {stampLine ? (
          <p className="k-colophon-stamp">
            {stampLine} {PRINTED_STAMP_LIMIT}
          </p>
        ) : null}
        {!hideWatermark ? <p className="k-colophon-brand">Powered by Setnayan</p> : null}
      </div>
    </footer>
  );
}

/**
 * ONE PAGE, ONE HAND-ARRANGED MOMENT (step 7) — the A3 sheet's counterpart to
 * the A4 booklet's per-page arranged render. A full composed sheet does not
 * fit the compact chapter grid the front/back curation uses, so each one gets
 * its own full broadsheet side instead, in the story's own time order
 * (`orderSheetsForPrint`) — after the curated front/back, before the close.
 * Renders the SAME `ArrangedSheet` the public page draws, `stills` so a
 * snippet prints as its poster still.
 */
function ArrangedSheetPage({
  sheet,
  data,
  words,
  isLast,
  moreAfter,
  qrSvg,
  hideWatermark,
  stampLine,
}: {
  sheet: DrawnSheet;
  data: EditorialData;
  words: EventWords;
  /** The last printed side overall gets the locked close + colophon — the
   *  same "always the last element on the last side" rule the curated sheet
   *  follows. */
  isLast: boolean;
  /** Another printed side follows this one — force a page break after it. */
  moreAfter: boolean;
  qrSvg: string;
  hideWatermark: boolean;
  stampLine: string | null;
}): ReactElement {
  const label = `${sheet.name ?? 'A page of the day'} — as the ${words.host} laid it out`;
  return (
    <section className={`keepsake-sheet k-arranged-sheet${moreAfter ? ' k-more-after' : ''}`}>
      <div className="k-rule-double" />
      <div className="k-dateline">
        <span>{nameplate(data.displayName)}</span>
        <span className="k-dateline-center">{sheet.name ?? editionCenter(data)}</span>
        <span>As Arranged</span>
      </div>
      <div className="k-rule-thick" />
      <div className="k-section" style={{ display: 'flex', justifyContent: 'center' }}>
        <ArrangedSheet sheet={sheet} names={data.firstNames} stills label={label} />
      </div>
      {isLast ? <LockedClose words={words} data={data} /> : null}
      {isLast ? <Colophon qrSvg={qrSvg} hideWatermark={hideWatermark} stampLine={stampLine} /> : null}
    </section>
  );
}

// ── the sheet ─────────────────────────────────────────────────────────────────

export function PrintSheet({
  data,
  words,
  copy,
  mono,
  qrSvg,
  hideWatermark,
  stampLine,
  sheets = [],
}: {
  words: EventWords;
  data: EditorialData;
  copy: ComposedCopy;
  mono: HeroMonogramData | null;
  /** Inline QR SVG string for https://www.setnayan.com/[slug]. */
  qrSvg: string;
  hideWatermark: boolean;
  /**
   * The moment this story was last true, already formatted in the celebration's
   * own time zone (`printedStampLine`). `null` when the story carries no
   * version — see the Colophon's docblock; the line is then omitted entirely.
   */
  stampLine: string | null;
  /**
   * THE MOMENTS THE HOST ARRANGED BY HAND (step 7) — already gated by
   * `loadStoryPages` (S3 + S14) and empty for a story in Automatic, so an
   * unarranged story prints exactly as before this step.
   */
  sheets?: readonly DrawnSheet[];
}): ReactElement {
  // One photograph, one place — same rule the public page enforces
  // (`story-spine.tsx`): a capture a sheet already shows leaves the chapter
  // grid's own media rather than printing twice, a page apart. The chapter
  // itself is never dropped, only the media that duplicates a sheet.
  const onSheets = refsOnSheets(sheets);
  const layoutData: EditorialData =
    sheets.length === 0
      ? data
      : { ...data, dayChapters: data.dayChapters.map((c) => withoutPlacedMedia(c, onSheets)) };
  const orderedSheets = orderSheetsForPrint(data.dayChapters, sheets);
  const hasSheets = orderedSheets.length > 0;

  const hasBack = needsBackPage(layoutData);
  const { front: frontChapters, back: backChapters } = splitChapters(layoutData, hasBack);

  /*
    🔴 THIS PRINTED "No. 1" FOR ANY STORY WITHOUT A NUMBER (`data.editionNo ?? 1`)
    — on the one surface a reader keeps. The edition is now stamped once at
    publish (`03` §2.4), so an unstamped story genuinely has no number, and a
    keepsake must say the Volume alone rather than assert a first edition that
    nobody granted. Same rule as the masthead, one function.
  */
  const editionLeft = mastheadEdition(
    data.eventDate,
    data.editionNo,
    data.editionNo != null,
    data.editionVolume,
  );
  const leadParagraphs = data.draft.leadParagraphs ?? [];

  // Primary vendor credits shown on the FRONT (first few); the full ledger, when
  // it's long, moves to the back.
  const frontVendors = data.vendors.slice(0, hasBack ? 3 : 8);
  const backVendors = hasBack ? data.vendors.slice(3) : [];

  const heroStill = data.heroPhotoUrl; // never a <video> — print is static

  // ── FRONT ────────────────────────────────────────────────────────────────
  // A hand-arranged page always follows, so the front (or the back, when
  // there is one) is never the true last side — moreAfter carries the page
  // break, and the locked close + colophon move to the last arranged page.
  const front: ReactNode = (
    <section className={`keepsake-sheet${hasBack ? ' k-has-back' : hasSheets ? ' k-more-after' : ''}`}>
      <div className="k-rule-double" />
      <header className="k-masthead">
        <StillMonogram mono={mono} fallback={{ text: data.monogramText, color: data.monogramColor }} />
        <p className="k-mono-eyebrow">Set na &rsquo;yan &middot; Commemorative Edition</p>
        <h1 className="k-nameplate">{nameplate(data.displayName)}</h1>
      </header>
      <div className="k-rule-thin" />
      <div className="k-dateline">
        <span>{editionLeft}</span>
        <span className="k-dateline-center">{editionCenter(data)}</span>
        <span>Keepsake</span>
      </div>
      <div className="k-rule-thick" />

      {/* Headline + deck + byline — NEVER cut. */}
      <div className="k-headline-block">
        <p className="k-super">{copy.superKicker}</p>
        <h2 className="k-headline">{copy.headline}</h2>
        {copy.deck ? <p className="k-deck">{copy.deck}</p> : null}
        <p className="k-byline">
          {copy.byline}
          {data.venueCity ? ` · ${data.venueCity}` : ''}
        </p>
      </div>

      {/* Hero photo — NEVER cut. */}
      {heroStill ? (
        <figure className="k-hero">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={heroStill} alt={`${data.firstNames}, from the ${words.eventWord}`} loading="eager" decoding="sync" />
          <figcaption>{data.firstNames}, from the {watchLiveOccasion(words.eventWord)} — captured on the day.</figcaption>
        </figure>
      ) : null}

      {/* Lead article — 2-col with drop cap. Truncates before the hero/headline. */}
      {leadParagraphs.length || copy.pullQuote ? (
        <div className="k-lead">
          {leadParagraphs.map((p, i) => (
            <p key={i} className={i === 0 ? 'k-dropcap' : undefined}>
              {p}
            </p>
          ))}
          {copy.pullQuote ? <p className="k-pullquote">&ldquo;{copy.pullQuote}&rdquo;</p> : null}
        </div>
      ) : null}

      {/* The day's moments — a compact grid (front cap). */}
      {frontChapters.length ? (
        <div className="k-section">
          <SectionRule title="As the Day Unfolded" note="photos and living moments, in order" />
          <div className="k-chapters">
            {frontChapters.map((c, i) => (
              <ChapterCard key={c.leadId ?? i} chapter={c} names={data.firstNames} />
            ))}
          </div>
        </div>
      ) : null}

      {/* Primary vendor credits (front strip). The full ledger moves to the back
          when there is one. */}
      {frontVendors.length ? (
        <div className="k-section">
          <SectionRule title="The Team Behind the Day" />
          <ul className="k-credits">
            {frontVendors.map((v, i) => (
              <li key={i} className="k-credit">
                <span className="k-credit-name">{v.name}</span>
                {v.category ? <span className="k-credit-cat">{prettyCategory(v.category)}</span> : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {/* LOCKED CLOSE (front only when there's no back AND no arranged pages
          follow it) — the couple's words then their song, per the
          editorial's pinned close. */}
      {!hasBack && !hasSheets ? <LockedClose words={words} data={data} /> : null}

      {/* Colophon is the last element on the last side → front only when
          nothing (no back, no arranged page) follows it. */}
      {!hasBack && !hasSheets ? (
        <Colophon qrSvg={qrSvg} hideWatermark={hideWatermark} stampLine={stampLine} />
      ) : null}
    </section>
  );

  const arrangedPages: ReactNode = hasSheets
    ? orderedSheets.map((sheet, i) => (
        <ArrangedSheetPage
          key={sheet.momentId}
          sheet={sheet}
          data={data}
          words={words}
          isLast={i === orderedSheets.length - 1}
          moreAfter={i < orderedSheets.length - 1}
          qrSvg={qrSvg}
          hideWatermark={hideWatermark}
          stampLine={stampLine}
        />
      ))
    : null;

  if (!hasBack) return <>{front}{arrangedPages}</>;

  // ── BACK (conditional) ─────────────────────────────────────────────────────
  const back: ReactNode = (
    <section className={`keepsake-sheet${hasSheets ? ' k-more-after' : ''}`}>
      <div className="k-rule-double" />
      <div className="k-dateline">
        <span>{nameplate(data.displayName)}</span>
        <span className="k-dateline-center">{editionCenter(data)}</span>
        <span>Continued</span>
      </div>
      <div className="k-rule-thick" />

      {/* Overflow chapters. */}
      {backChapters.length ? (
        <div className="k-section">
          <SectionRule title="More From the Day" />
          <div className="k-chapters">
            {backChapters.map((c, i) => (
              <ChapterCard key={c.leadId ?? i} chapter={c} names={data.firstNames} />
            ))}
          </div>
        </div>
      ) : null}

      {/* What They Whispered — top Kwento wishes. */}
      {data.kwentoQuotes.length ? (
        <div className="k-section">
          <SectionRule title="What They Whispered" note="best wishes, captured on the day" />
          <div className="k-cols-2">
            {data.kwentoQuotes.slice(0, 8).map((q, i) => (
              <figure key={i} className="k-quote">
                <blockquote className="k-quote-body">&ldquo;{q.body}&rdquo;</blockquote>
                {q.author ? <figcaption className="k-quote-author">&mdash; {q.author}</figcaption> : null}
              </figure>
            ))}
          </div>
        </div>
      ) : null}

      {/* What They Said — reviews (only when there's a wall of them). */}
      {data.reviews.length >= 3 ? (
        <div className="k-section">
          <SectionRule title="What They Said" />
          <div className="k-cols-2">
            {data.reviews.slice(0, 6).map((r, i) => (
              <figure key={i} className="k-quote">
                <blockquote className="k-quote-body">&ldquo;{r.quote}&rdquo;</blockquote>
                <figcaption className="k-quote-author">
                  &mdash; {r.author}
                  {r.role ? ` · ${r.role}` : ''}
                </figcaption>
              </figure>
            ))}
          </div>
        </div>
      ) : null}

      {/* Powered by Setnayan — the in-app services strip. */}
      {data.servicesAvailed.length ? (
        <div className="k-section">
          <SectionRule title="Powered by Setnayan" />
          <div className="k-services">
            {data.servicesAvailed.map((s, i) => (
              <span key={i} className="k-service-chip">
                {s}
              </span>
            ))}
          </div>
        </div>
      ) : null}

      {/* The full vendor credit ledger. */}
      {backVendors.length ? (
        <div className="k-section">
          <SectionRule title="Full Credits" />
          <ul className="k-credits">
            {backVendors.map((v, i) => (
              <li key={i} className="k-credit">
                <span className="k-credit-name">{v.name}</span>
                {v.category ? <span className="k-credit-cat">{prettyCategory(v.category)}</span> : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {/* LOCKED CLOSE — the couple's words then their song. Moves to the last
          arranged page when one follows this side. */}
      {!hasSheets ? <LockedClose words={words} data={data} /> : null}

      {/* Colophon is ALWAYS the last element on the last side. */}
      {!hasSheets ? (
        <Colophon qrSvg={qrSvg} hideWatermark={hideWatermark} stampLine={stampLine} />
      ) : null}
    </section>
  );

  return (
    <>
      {front}
      {back}
      {arrangedPages}
    </>
  );
}

/** The editorial's pinned close: "From the Couple" (or the celebrant, etc.)
 *  then "Their Song". Exported so the A4 booklet's closing page reuses it
 *  instead of a second hand-copied close — see a4-sheet.tsx. */
export function LockedClose({
  data,
  words,
}: {
  data: EditorialData;
  words: EventWords;
}): ReactElement | null {
  const hasMessage = Boolean(data.specialMessage);
  const hasSong = Boolean(data.song.label || data.song.url);
  if (!hasMessage && !hasSong) return null;
  return (
    <>
      {hasMessage ? (
        <div className="k-section">
          <SectionRule title={`From ${words.TheOrganizer.replace(/^The /, "The ")}`} />
          <blockquote className="k-couple-quote">
            <p>&ldquo;{data.specialMessage}&rdquo;</p>
            <footer>&mdash; {data.firstNames}</footer>
          </blockquote>
        </div>
      ) : null}
      {hasSong ? (
        <div className="k-section">
          <SectionRule title="Their Song" />
          <div className="k-song">
            {data.song.label ? <p className="k-song-title">&ldquo;{data.song.label}&rdquo;</p> : null}
            <p className="k-song-credit">
              {data.firstNames}
              {data.song.url ? ` · their ${words.eventWord} song` : ' · the song that follows them'}
            </p>
          </div>
        </div>
      ) : null}
    </>
  );
}
