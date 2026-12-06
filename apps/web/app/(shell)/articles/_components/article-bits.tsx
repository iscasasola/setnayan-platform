import Link from 'next/link';
import { BadgeCheck, CalendarCheck, CircleCheck } from 'lucide-react';
import { eventLineText, type EventLine } from '@/lib/article-event-line';
import type { Byline, LinkCard } from '@/lib/articles.server';
import { segmentParagraph } from '@/lib/article-links';
import { UNNAMED_MEMBER } from '@/lib/article-byline';
import { postingNameHref, shopArticlesHref } from '@/lib/journal-move';

/**
 * Small, server-rendered pieces shared by the feed and the article page (drawing v15 · Articles · An article).
 * Text and links only: a setnayan.com link becomes a card read from our own data (where we can place it); an
 * outside link is ONLY a link — no card, no preview, no outside image (owner 2026-11-17).
 */

/** "2h" · "3d" · "17 Nov" — the feed's own short time, in Manila. A Journal post always shows its date (drawing). */
export function articleWhen(iso: string | null, now: Date = new Date(), dated = false): string {
  if (!iso) return '';
  if (dated) return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'Asia/Manila' });
  const ms = now.getTime() - new Date(iso).getTime();
  if (ms < 60_000) return 'now';
  if (ms < 3_600_000) return `${Math.floor(ms / 60_000)}m`;
  if (ms < 86_400_000) return `${Math.floor(ms / 3_600_000)}h`;
  if (ms < 7 * 86_400_000) return `${Math.floor(ms / 86_400_000)}d`;
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'Asia/Manila' });
}

/**
 * The writer's name — a shop wears the Supplier mark; Setnayan's own posts read `JOURNAL_BYLINE` ("Setnayan"); an
 * anonymous writer reads "Anonymous 1". `you` adds the small "You" the writer alone sees on their own words.
 * A posting name opens its own page, a shop its Articles page (Stage 4); "Anonymous" and an unnamed member open nothing.
 */
export function BylineName({ byline, you = false }: { byline: Byline; you?: boolean }) {
  const href =
    byline.kind === 'person' && byline.name !== UNNAMED_MEMBER
      ? postingNameHref(byline.name)
      : byline.kind === 'shop' && byline.slug
        ? shopArticlesHref(byline.slug)
        : null;
  const face = (
    <>
      {byline.name}
      {you ? (
        <span className="rounded-full bg-ink/[0.06] px-1.5 py-0.5 text-sn-xs font-semibold text-ink/80">You</span>
      ) : null}
      {byline.kind === 'shop' ? (
        <span className="inline-flex items-center gap-0.5 rounded-full bg-ink/[0.06] px-1.5 py-0.5 text-sn-xs font-semibold text-ink/80">
          <BadgeCheck aria-hidden className="h-3 w-3" strokeWidth={2} />
          Supplier
        </span>
      ) : null}
    </>
  );
  const look = `inline-flex items-center gap-1 font-medium ${byline.kind === 'journal' ? 'text-mulberry' : 'text-ink'}`;
  return href ? (
    <Link href={href} className={`${look} hover:underline`}>
      {face}
    </Link>
  ) : (
    <span className={look}>{face}</span>
  );
}

export function TagChips({ tags }: { tags: string[] }) {
  if (tags.length === 0) return null;
  return (
    <span className="flex flex-wrap gap-1.5">
      {tags.map((t) => (
        <Link
          key={t}
          href={`/articles?tag=${encodeURIComponent(t)}`}
          className="rounded-full bg-ink/[0.06] px-2 py-0.5 text-sn-sm font-medium text-ink/80 hover:bg-ink/[0.1]"
        >
          {t}
        </Link>
      ))}
    </span>
  );
}

/** One paragraph, with setnayan.com links made clickable and outside links left as words. */
export function ArticleParagraph({ text }: { text: string }) {
  return (
    <p className="whitespace-pre-line text-sn-lg leading-relaxed text-ink/90">
      <Segments text={text} />
    </p>
  );
}

function Segments({ text }: { text: string }) {
  return (
    <>
      {segmentParagraph(text).map((seg, i) =>
        seg.kind === 'text' ? (
          <span key={i}>{seg.text}</span>
        ) : seg.kind === 'setnayan' ? (
          <Link key={i} href={seg.path} className="text-link underline decoration-ink/25 underline-offset-2">
            {seg.text}
          </Link>
        ) : (
          // An outside link is ONLY a link (owner 2026-11-17: "Outside link will only be a link"): no card, no
          // preview, nothing fetched. Opened in a new tab, and `nofollow ugc` because a reader wrote it, not us.
          <a
            key={i}
            href={/^https?:\/\//i.test(seg.text) ? seg.text : `https://${seg.text}`}
            target="_blank"
            rel="nofollow ugc noopener noreferrer"
            className="break-all text-link underline decoration-ink/25 underline-offset-2"
          >
            {seg.text}
          </a>
        ),
      )}
    </>
  );
}

/** A setnayan.com link as a card — its picture read from that page's own row (a shop's logo), never from outside. */
export function LinkCardView({ card }: { card: LinkCard }) {
  return (
    <Link
      href={card.path}
      className="sn-frame flex items-center gap-3 p-3"
      data-link-card={card.kind}
    >
      {card.imageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- a presigned R2 URL; next/image re-signs per render
        <img src={card.imageUrl} alt="" className="h-12 w-12 shrink-0 rounded-lg object-cover" />
      ) : (
        <span aria-hidden className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-ink/[0.06] text-sm font-semibold text-ink/70">
          {card.title.slice(0, 1).toUpperCase()}
        </span>
      )}
      <span className="min-w-0">
        <span className="block text-sn-sm text-ink/70">{card.kind === 'shop' ? 'Shop' : 'Article'} · setnayan.com</span>
        <span className="block truncate text-sm font-semibold text-ink">{card.title}</span>
        {card.line ? <span className="block truncate text-sn-sm text-ink/70">{card.line}</span> : null}
      </span>
    </Link>
  );
}

/** Two letters for a reply's round mark ("tagaytaybride" → "TA", "Taal Vista Hotel" → "TV"). */
export function initialsOf(name: string): string {
  const words = name.replace(/[._]+/g, ' ').trim().split(/\s+/).filter(Boolean);
  const two = words.length > 1 ? words[0]![0]! + words[1]![0]! : (words[0] ?? '?').slice(0, 2);
  return two.toUpperCase();
}

/**
 * A proof mark beside a byline (Stage 5b, screens 25 · 30): "Hosted a wedding on Setnayan" or "Booked this supplier ·
 * completed". Words only, never a number; read from the writer's own events by the database.
 */
export function ProofMark({ text }: { text: string }) {
  const Icon = text.startsWith('Booked') ? CircleCheck : CalendarCheck;
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-success-300 px-1.5 py-0.5 text-sn-xs font-semibold text-success-700" data-proof-mark> {/* no-card-ok: a mark chip beside a byline, not a frame */}
      <Icon aria-hidden className="h-3 w-3" strokeWidth={2} />
      {text}
    </span>
  );
}

/** The writer's event as they chose to show it (Stage 5b, screens 34 · 35): ranges and the month only. */
export function EventLineView({ line }: { line: EventLine }) {
  return (
    <p className="flex items-start gap-1.5 text-sn-md text-ink/70" data-event-line>
      <CalendarCheck aria-hidden className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} />
      <span>{eventLineText(line)}</span>
    </p>
  );
}
