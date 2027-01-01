import { eventDateWords, knownEventDay } from '@/lib/event-date-words';
import { PartClosed } from '@/app/dashboard/[eventId]/_components/part-closed';
import { partIsClosed } from '@/lib/part-closed.server';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  Compass,
  ExternalLink,
  FileText,
  ScrollText,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { PartControls } from '../_components/closed-controls';
import { getCurrentUser } from '@/lib/auth';
import { FileUpload } from '@/app/_components/file-upload';
import { StayForm } from '@/app/_components/stay-form';
import { SubmitButton } from '@/app/_components/submit-button';
import { displayUrlForPrivateStoredAsset } from '@/lib/uploads';
import { paperworkScanPolicy } from '@/lib/r2-client-ref';
import {
  DOCUMENT_META,
  DOCUMENTS_BY_CEREMONY_TYPE,
  STATUS_LABEL,
  STATUS_TONE,
  completeByDate,
  deadlineTone,
  expiryTone,
  readEventPaperwork,
  formatLongDate,
  paperworkDocAnchor,
  resolveCeremonyType,
  summarize,
  type DeadlineTone,
  type PaperworkDocumentType,
  type PaperworkRow,
} from '@/lib/paperwork';
import {
  WEDDING_TRADITIONS_GUIDE,
  DIMENSION_LABEL,
  fetchTraditionItems,
  type TraditionGuideKey,
  type TraditionItem,
} from '@/lib/wedding-traditions';
import { isChineseWedding, isChineseOverlay } from '@/lib/chinese-wedding';
import { PageMasthead } from '@/app/_components/page-masthead';
import { LandsAtHash } from '@/app/_components/lands-at-hash';
import { ReadRefusedNotice } from '../_components/read-refused-notice';
import {
  markPaperworkReceived,
  markPaperworkRequested,
  seedPaperworkForEvent,
  setPaperworkNotes,
  setPaperworkStatus,
  uploadPaperworkScan,
} from './actions';

export const metadata = { title: 'Wedding paperwork' };

type Props = { params: Promise<{ eventId: string }> };

export default async function PaperworkPage({ params }: Props) {
  const { eventId } = await params;
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(`/dashboard/${eventId}/paperwork`)}`);
  if (await partIsClosed(eventId, 'papers')) return <PartClosed part="papers" />;
  const supabase = await createClient();

  // Pull the event + paperwork rows in parallel — same one-round-trip
  // pattern as /budget.
  const [eventRes, rowsRead] = await Promise.all([
    supabase
      .from('events')
      .select(
        'event_id, display_name, event_date, event_date_precision, ceremony_type, secondary_ceremony_type, event_type',
      )
      .eq('event_id', eventId)
      .maybeSingle(),
    readEventPaperwork(supabase, eventId),
  ]);

  const event = eventRes.data as
    | {
        event_id: string;
        display_name: string;
        event_date: string | null;
        event_date_precision: string | null;
        ceremony_type: string | null;
        secondary_ceremony_type: string | null;
        event_type: string | null;
      }
    | null;

  if (!event) {
    // Event-host RLS denied access OR event was deleted. Redirect home
    // — the dashboard layout's outer auth gate handles the broader
    // "wrong account" case, so this only fires on stale URLs.
    redirect('/dashboard');
  }

  // Iteration 0053 P4 Unit 1: the entire paperwork checklist below is the
  // PH-marriage statutory pack ("Your wedding paperwork" — PSA/CENOMAR/license/
  // Pre-Cana). Only marriage-profile events have it; 'wedding' is the only type
  // with statutoryPackKey 'ph_marriage', so this direct check is the exact
  // equivalent. Non-wedding events get a generic "no statutory paperwork" state
  // and skip the wedding render entirely (wedding path byte-identical).
  if (((event.event_type as string | null) ?? 'wedding') !== 'wedding') {
    return (
      <section className="sn-col sn-col-wide space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <BackLink eventId={eventId} />
        </div>
        <PageMasthead
        title="Paperwork"
      />
        {/* A2-I9: never a blank page. Only a wedding carries statutory paperwork; say so, and point to where the
            event's other papers live. */}
        <p className="text-sm text-ink/70">
          This event has no government paperwork to track. Contracts and receipts are in{' '}
          <Link href={`/dashboard/${eventId}/documents`} className="font-semibold text-terracotta-700 hover:underline">
            Documents
          </Link>
          .
        </p>
      </section>
    );
  }

  // A2-I8: a refused paperwork read is never "Start your checklist" (paperwork already received would read as never
  // started, and building the checklist again would seed a second copy).
  if (rowsRead === null) {
    return (
      <section className="sn-col sn-col-wide space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <BackLink eventId={eventId} />
        </div>
        <PageMasthead title="Your wedding paperwork" />
        <ReadRefusedNotice what="your paperwork" />
      </section>
    );
  }
  const rows = rowsRead;

  const ceremony = resolveCeremonyType(event.ceremony_type);

  // Chinese (Tsinoy) wedding — primary 'chinese' OR (the common case) a
  // church/civil primary with secondary_ceremony_type='chinese' (overlay).
  // Gates the tea-ceremony helper link (PR-F) + the BaZi date-specialist
  // deep-link (PR-G), and — when it's the OVERLAY case — surfaces the rich
  // Chinese traditions body (敬茶 tea ceremony, betrothal gifts, 上頭 hair-
  // combing, lauriat, skip-table-4) ALONGSIDE the primary rite's guide, instead
  // of replacing it. When 'chinese' is the PRIMARY rite, the single guide below
  // already renders the Chinese body — overlay is the only second-guide case.
  const isChinese = isChineseWedding({
    ceremony_type: event.ceremony_type,
    secondary_ceremony_type: event.secondary_ceremony_type,
  });
  const chineseOverlay = isChineseOverlay({
    ceremony_type: event.ceremony_type,
    secondary_ceremony_type: event.secondary_ceremony_type,
  });

  // Per-religion traditions: admin-editable rows from wedding_tradition_items
  // when present, else the code defaults in TraditionsGuide. Null on
  // empty/absent/error (pre-migration or before an admin loads starter content).
  // For overlay couples we also pull the 'chinese' rows in the SAME round-trip
  // (one Promise.all, no extra serial hop) so we can render a second guide.
  const [traditionItems, chineseTraditionItems] = await Promise.all([
    fetchTraditionItems(supabase, ceremony),
    chineseOverlay ? fetchTraditionItems(supabase, 'chinese') : Promise.resolve(null),
  ]);
  const expectedDocs = DOCUMENTS_BY_CEREMONY_TYPE[ceremony];

  // Resolve r2 display URLs for any existing uploads. The FileUpload
  // widget needs these to render the existing thumbnail/filename row.
  const uploadedRefs = rows
    .map((r) => r.document_r2_key)
    .filter((v): v is string => typeof v === 'string' && v.length > 0);
  const displayUrlByRef: Record<string, string> = {};
  for (const ref of uploadedRefs) {
    try {
      // 🔒 Scans live in the PRIVATE vendor-contracts bucket; signed only from
      // THIS event's `paperwork/<eventId>/` folder (the write policy's own).
      const url = await displayUrlForPrivateStoredAsset(ref, paperworkScanPolicy(eventId));
      if (url) displayUrlByRef[ref] = url;
    } catch (e) {
      // Don't kill the page if a single signed URL fails — the host
      // still sees the row + can re-upload. Brand voice elsewhere
      // handles the user-facing "couldn't render preview" path; here
      // we just skip silently and the FileUpload widget shows a
      // generic file chip instead of a thumbnail.
      console.warn('[paperwork] displayUrl failed for', ref, e);
    }
  }

  // Group existing rows by document_type for fast lookup. Hosts who
  // haven't seeded yet (or whose ceremony changed) will see ROWS that
  // belong to expectedDocs but have no DB row yet — the page renders
  // those as inline "Mark as requested / Upload scan" forms that POST
  // to the seed action implicitly via the action's idempotent path.
  const rowByDocument = new Map<PaperworkDocumentType, PaperworkRow>();
  for (const r of rows) rowByDocument.set(r.document_type, r);

  // First-visit seed: if the host has zero rows for this event AND we
  // know the expected document set, ship a sub-form they can submit
  // once to populate the table.
  const needsSeed = rows.length === 0 && expectedDocs.length > 0;

  const summary = summarize(rows, event.event_date);

  return (
    <section className="sn-col sn-col-wide space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <BackLink eventId={eventId} />
        {/* YOUR PLAN consolidation 2026-05-22 — every paper artifact also
         *  lives in the consolidated /documents view alongside contracts,
         *  Setnayan creations, and receipts. */}
        <Link
          href={`/dashboard/${eventId}/documents`}
          className="inline-flex items-center gap-1 text-xs font-medium text-terracotta-700 hover:text-terracotta-800"
        >
          See all documents <ArrowRight aria-hidden className="h-3 w-3" strokeWidth={2} />
        </Link>
      </div>
      <PageMasthead
        title="Your wedding paperwork"
      />
      {/* The deadline prompt is page CONTENT pegged to a real date, not a
          title-row control — it keeps its own place, one level out. */}
      <div className="mt-3">
        {!event.event_date ? (
          <NoDatePrompt eventId={eventId} />
        ) : (
          <DeadlineHint eventDate={event.event_date} precision={event.event_date_precision} />
        )}
      </div>

      <TraditionsGuide
        ceremony={ceremony}
        items={traditionItems}
        // Chinese helper links (tea-ceremony serving order PR-F + BaZi date-
        // specialist PR-G) live on the guide whose BODY actually describes the
        // Chinese rite. When 'chinese' is the PRIMARY ceremony the links belong
        // here. When it's the OVERLAY (church/civil primary + Chinese secondary)
        // they move to the SECOND guide below — pinning the tea-ceremony note to
        // the Catholic/civil body would be incoherent. So: links here only when
        // Chinese is the primary rite (isChinese && NOT overlay).
        teaCeremonyHref={
          isChinese && !chineseOverlay ? `/dashboard/${eventId}/guests/tea-ceremony` : null
        }
        baziSpecialistHref={
          isChinese && !chineseOverlay ? `/explore?category=date_fengshui_consultant` : null
        }
      />

      {/* Overlay couples (church/civil primary + secondary 'chinese') get a
       *  SECOND guide rendering the full Chinese traditions body — 敬茶 tea
       *  ceremony, betrothal gifts, 上頭 hair-combing, lauriat, skip-table-4 —
       *  alongside the primary rite's "What to expect", plus the tea-ceremony +
       *  BaZi helper links (which belong with the Chinese body, not the primary
       *  one). For a chinese-PRIMARY event this never renders — the single guide
       *  above already carries the Chinese body + its links. */}
      {chineseOverlay ? (
        <TraditionsGuide
          ceremony={'chinese'}
          items={chineseTraditionItems}
          teaCeremonyHref={`/dashboard/${eventId}/guests/tea-ceremony`}
          baziSpecialistHref={`/explore?category=date_fengshui_consultant`}
        />
      ) : null}

      <PartControls area={null} say className="space-y-6">
      {needsSeed ? (
        <SeedPrompt eventId={eventId} ceremonyLabel={ceremonyLabel(ceremony)} />
      ) : null}

      {rows.length > 0 ? (
        <SummaryStrip summary={summary} />
      ) : null}

      {expectedDocs.length > 0 ? (
        <ul className="space-y-4">
          {expectedDocs.map((docType) => {
            const row = rowByDocument.get(docType);
            return (
              // 🔗 A checklist task opens THIS card (`paperworkDocAnchor`, lib/checklist.ts CHECKLIST_TASK_DOORS).
              <li key={docType} id={paperworkDocAnchor(docType)} className="scroll-mt-24">
                <LandsAtHash id={paperworkDocAnchor(docType)} />
                <DocumentCard
                  eventId={eventId}
                  eventDate={event.event_date}
                  documentType={docType}
                  row={row}
                  displayUrlByRef={displayUrlByRef}
                />
              </li>
            );
          })}
        </ul>
      ) : (
        <UnknownCeremonyPrompt eventId={eventId} />
      )}

      {/* Document types the host has rows for that aren't in the
       *  current expectedDocs set (e.g., they switched ceremony_type
       *  from Catholic to Civil and want to keep their Pre-Cana row
       *  for reference). Show them in a "Also tracking" section so
       *  nothing is silently dropped. */}
      <ExtraRowsSection
        eventId={eventId}
        eventDate={event.event_date}
        expectedDocs={expectedDocs}
        rows={rows}
        displayUrlByRef={displayUrlByRef}
      />
      </PartControls>
    </section>
  );
}

// ---------------------------------------------------------------------
// Components
// ---------------------------------------------------------------------

/**
 * Per-religion traditions & process overview (the "follow the traditions of
 * each religion" surface). Data lives in lib/wedding-traditions.ts, keyed by
 * the same ceremony_type as the document checklist below. Renders nothing for
 * an unset ceremony (the header + document prompts already cover that case).
 */
function TraditionsGuide({
  ceremony,
  items,
  teaCeremonyHref,
  baziSpecialistHref,
}: {
  ceremony: TraditionGuideKey;
  items?: TraditionItem[] | null;
  /** When set (Chinese events), renders a link from the tea-ceremony note to
   *  the actionable serving-order helper. null for every other ceremony. */
  teaCeremonyHref?: string | null;
  /** When set (Chinese events, PR-G), renders an ADVISORY link to the BaZi
   *  date/feng-shui specialist (the `date_fengshui_consultant` vendor leaf).
   *  The app never computes a clash verdict — this routes to a real reader.
   *  null for every other ceremony. */
  baziSpecialistHref?: string | null;
}) {
  const guide = WEDDING_TRADITIONS_GUIDE[ceremony];
  if (!guide) return null;
  // Admin-edited rows from wedding_tradition_items override the code defaults
  // when present; otherwise fall back to the seeded WEDDING_TRADITIONS_GUIDE.
  const display = items && items.length > 0 ? items : guide.items;
  if (display.length === 0) return null;
  return (
    <section className="py-2 space-y-4">
      <div className="space-y-1">
        <h2 className="sn-eye">
          What to expect
        </h2>
        <p className="text-lg font-semibold tracking-tight text-ink">
          Your {guide.label} wedding
        </p>
        <p className="max-w-prose text-sm text-ink/70">{guide.overview}</p>
      </div>
      <ul className="grid gap-3 sm:grid-cols-2">
        {display.map((item) => (
          <li
            key={`${item.dimension}-${item.label}`}
            className="sn-row p-3"
          >
            <span className="inline-block rounded-full bg-ink/5 px-2 py-0.5 text-xs uppercase tracking-[0.06em] text-ink/70">
              {DIMENSION_LABEL[item.dimension]}
            </span>
            <p className="mt-1.5 text-sm font-medium text-ink">{item.label}</p>
            <p className="mt-0.5 text-xs text-ink/65">{item.note}</p>
          </li>
        ))}
      </ul>
      {teaCeremonyHref || baziSpecialistHref ? (
        <div className="flex flex-wrap gap-2">
          {teaCeremonyHref ? (
            <Link
              href={teaCeremonyHref}
              className="ab ab-brand inline-flex min-h-11 items-center justify-center gap-1.5"
            >
              <ScrollText className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden />
              Plan your tea-ceremony serving order
              <ArrowRight className="h-3.5 w-3.5 shrink-0" strokeWidth={2} aria-hidden />
            </Link>
          ) : null}
          {baziSpecialistHref ? (
            <Link
              href={baziSpecialistHref}
              className="ab ab-brand inline-flex min-h-11 items-center justify-center gap-1.5"
            >
              <Compass className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden />
              Find a date / feng-shui specialist
              <ArrowRight className="h-3.5 w-3.5 shrink-0" strokeWidth={2} aria-hidden />
            </Link>
          ) : null}
        </div>
      ) : null}
      {baziSpecialistHref ? (
        <p className="text-xs text-ink/70">
          A traditional Four Pillars (BaZi) reading weighs each partner&apos;s birth
          date and time of birth against the wedding day. It&apos;s a blessing a
          specialist gives — we never calculate compatibility for you.
        </p>
      ) : null}
      {guide.confirmWith ? (
        <p className="text-xs text-ink/70">
          General guidance to help you plan — traditions vary by family, parish,
          and region. Confirm the specifics with {guide.confirmWith}.
        </p>
      ) : null}
    </section>
  );
}

function BackLink({ eventId }: { eventId: string }) {
  return (
    <Link
      href={`/dashboard/${eventId}`}
      className="inline-flex items-center gap-1.5 text-xs uppercase tracking-[0.06em] text-ink/70 hover:text-terracotta"
    >
      <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden />
      Back to event home
    </Link>
  );
}

function NoDatePrompt({ eventId }: { eventId: string }) {
  return (
    <div className="border-l-[3px] border-l-[rgb(var(--color-warn))] py-2 pl-3 text-sm text-warn-800">
      <p className="font-medium">Set a wedding date to unlock deadline math.</p>
      <p className="mt-1 text-warn-900/80">
        Once your date is in, every paperwork row gets a &ldquo;complete
        by&rdquo; target anchored to PSA + LGU + parish lead times.
      </p>
      <Link
        href={`/dashboard/${eventId}/date-selection`}
        className="mt-2 inline-flex items-center gap-1 text-xs uppercase tracking-[0.06em] text-warn-900 underline"
      >
        Set wedding date
      </Link>
    </div>
  );
}

function DeadlineHint({ eventDate, precision }: { eventDate: string; precision: string | null }) {
  // Only a month or a year picked: the dates below are counted from its first day, and the line says so.
  const from = knownEventDay(eventDate, precision) ? formatLongDate(eventDate) : `the start of ${eventDateWords(eventDate, precision)}`;
  return (
    <p className="text-xs uppercase tracking-[0.06em] text-ink/70">
      Dates count back from {from}
    </p>
  );
}

function SeedPrompt({
  eventId,
  ceremonyLabel,
}: {
  eventId: string;
  ceremonyLabel: string;
}) {
  return (
    <StayForm
      door="paperwork.seedPaperworkForEvent" action={seedPaperworkForEvent}
      className="py-2"
    >
      <input type="hidden" name="event_id" value={eventId} />
      <h2 className="sn-eye">
        Start your checklist
      </h2>
      <p className="mt-2 text-sm text-ink/75">
        We&rsquo;ll list the documents a {ceremonyLabel} ceremony needs.
        Mark each one as you go, and keep a scan when it arrives.
      </p>
      <SubmitButton
        className="ab ab-brand ab-main inline-flex min-h-11 items-center justify-center gap-1.5 mt-3 disabled:opacity-70"
        pendingLabel="Setting up…"
      >
        <ScrollText className="h-4 w-4" strokeWidth={1.75} />
        Build my checklist
      </SubmitButton>
    </StayForm>
  );
}

function UnknownCeremonyPrompt({ eventId }: { eventId: string }) {
  return (
    <div className="py-2 text-sm text-ink/70">
      <p>
        Pick a ceremony type on your event so we can show the document set that
        applies. Catholic, Civil, INC, and Muslim each carry distinct paperwork.
      </p>
      <Link
        href={`/dashboard/${eventId}/date-selection`}
        className="mt-2 inline-flex items-center gap-1 text-xs uppercase tracking-[0.06em] text-terracotta underline"
      >
        Choose ceremony type
      </Link>
    </div>
  );
}

function SummaryStrip({
  summary,
}: {
  summary: ReturnType<typeof summarize>;
}) {
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      <SummaryTile label="Received" value={`${summary.received}/${summary.total}`} tone="good" />
      <SummaryTile label="In progress" value={summary.inProgress.toString()} tone={summary.inProgress > 0 ? 'warn' : 'default'} />
      <SummaryTile label="Overdue" value={summary.overdueCount.toString()} tone={summary.overdueCount > 0 ? 'bad' : 'good'} />
      <SummaryTile
        label="License status"
        value={
          summary.hasMarriageLicenseExpiring
            ? 'Expiring soon'
            : '—'
        }
        tone={summary.hasMarriageLicenseExpiring ? 'warn' : 'default'}
      />
    </ul>
  );
}

function SummaryTile({
  label,
  value,
  tone = 'default',
}: {
  label: string;
  value: string;
  tone?: 'default' | 'warn' | 'good' | 'bad';
}) {
  return (
    <li className="sn-row p-4">
      <p className="sn-eye">{label}</p>
      <p
        className={`mt-1 font-mono text-xl font-semibold tracking-tight ${
          tone === 'bad'
            ? 'text-danger-700'
            : tone === 'warn'
              ? 'text-warn-800'
              : tone === 'good'
                ? 'text-success-700'
                : 'text-ink'
        }`}
      >
        {value}
      </p>
    </li>
  );
}

function DocumentCard({
  eventId,
  eventDate,
  documentType,
  row,
  displayUrlByRef,
}: {
  eventId: string;
  eventDate: string | null;
  documentType: PaperworkDocumentType;
  row: PaperworkRow | undefined;
  displayUrlByRef: Record<string, string>;
}) {
  const meta = DOCUMENT_META[documentType];
  const status = row?.status ?? 'not_started';
  const completeBy = completeByDate(documentType, eventDate);
  const tone = deadlineTone(completeBy, status);
  const expires =
    documentType === 'marriage_license' && row?.expires_at
      ? row.expires_at
      : null;
  const expireTone = expiryTone(expires);

  // The status pill, the deadline copy color, and the card border all
  // read the same tone — keeps every card visually consistent without
  // a separate "danger level" axis per element.
  const borderClass =
    status === 'received'
      ? 'border-success-300/50 bg-success-50/40'
      : tone === 'overdue'
        ? 'border-danger-300/50 bg-danger-50/40'
        : tone === 'soon'
          ? 'border-warn-300/50 bg-warn-50/40'
          : 'border-ink/10 bg-cream';

  return (
    <article className={`overflow-hidden rounded-xl border ${borderClass}`}>
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-ink/10 px-5 py-4">
        <div className="min-w-0 space-y-1">
          <h2 className="text-base font-semibold tracking-tight text-ink sm:text-lg">
            {meta.label}
          </h2>
          <p className="text-sm text-ink/70">{meta.helper}</p>
        </div>
        <StatusPill status={status} />
      </header>

      <div className="grid gap-3 px-5 py-4 sm:grid-cols-3">
        <Field
          label="Complete by"
          value={completeBy ? formatLongDate(completeBy) : '—'}
          tone={tone}
          icon="deadline"
        />
        <Field
          label="Processing time"
          value={meta.processingHint}
          tone="default"
          icon="clock"
        />
        {documentType === 'marriage_license' && expires ? (
          <Field
            label="License expires"
            value={formatLongDate(expires)}
            tone={expireTone}
            icon="expire"
          />
        ) : (
          <Field
            label="Status"
            value={STATUS_LABEL[status]}
            tone="default"
            icon="clock"
          />
        )}
      </div>

      {documentType === 'marriage_license' && expires && expireTone !== 'fine' ? (
        <ExpiryWarning expires={expires} tone={expireTone} />
      ) : null}

      <div className="border-t border-ink/10 bg-cream/40 px-5 py-4">
        <p className="sn-eye">
          Where to go
        </p>
        <p className="mt-1 text-sm text-ink/75">{meta.whereToGo}</p>
      </div>

      <div className="border-t border-ink/10 px-5 py-4">
        <ActionsBlock
          eventId={eventId}
          documentType={documentType}
          row={row}
          displayUrlByRef={displayUrlByRef}
        />
      </div>
    </article>
  );
}

function StatusPill({ status }: { status: PaperworkRow['status'] }) {
  return (
    <span
      className={`shrink-0 rounded-full px-2 py-0.5 text-xs uppercase tracking-[0.06em] ${STATUS_TONE[status]}`}
    >
      {STATUS_LABEL[status]}
    </span>
  );
}

function Field({
  label,
  value,
  tone,
  icon,
  collapsible = false,
}: {
  label: string;
  value: string;
  tone: DeadlineTone | 'default';
  icon: 'deadline' | 'clock' | 'expire' | 'pin';
  collapsible?: boolean;
}) {
  // The "Where to go" field can get long; collapse it to 2 lines with
  // line-clamp on mobile so the card stays compact.
  const valueClass = collapsible
    ? 'text-sm text-ink/75 line-clamp-2 sm:line-clamp-none'
    : 'text-sm font-medium text-ink';
  const toneClass =
    tone === 'overdue'
      ? 'text-danger-700'
      : tone === 'soon'
        ? 'text-warn-800'
        : tone === 'fine'
          ? 'text-success-700'
          : 'text-ink';

  return (
    <div className="space-y-1">
      <p className="sn-eye">
        {icon === 'deadline' ? (
          <Clock className="h-3 w-3" strokeWidth={1.75} aria-hidden />
        ) : icon === 'clock' ? (
          <Clock className="h-3 w-3" strokeWidth={1.75} aria-hidden />
        ) : icon === 'expire' ? (
          <AlertCircle className="h-3 w-3" strokeWidth={1.75} aria-hidden />
        ) : (
          <FileText className="h-3 w-3" strokeWidth={1.75} aria-hidden />
        )}
        {label}
      </p>
      <p className={`${valueClass} ${tone !== 'default' && icon === 'deadline' ? toneClass : tone !== 'default' && icon === 'expire' ? toneClass : ''}`}>
        {value}
      </p>
    </div>
  );
}

function ExpiryWarning({
  expires,
  tone,
}: {
  expires: string;
  tone: DeadlineTone;
}) {
  const formatted = formatLongDate(expires);
  const message =
    tone === 'overdue'
      ? `Your marriage license expired on ${formatted}. You'll need to request a fresh one before the wedding.`
      : `Your marriage license is valid until ${formatted}. Keep it close — the parish/officiant needs it on the day.`;
  return (
    <div
      className={`mx-5 mb-4 rounded-md border px-3 py-2 text-xs ${
        tone === 'overdue'
          ? 'border-danger-300/50 bg-danger-50/60 text-danger-900'
          : 'border-warn-300/50 bg-warn-50/60 text-warn-900'
      }`}
    >
      {message}
    </div>
  );
}

function ActionsBlock({
  eventId,
  documentType,
  row,
  displayUrlByRef,
}: {
  eventId: string;
  documentType: PaperworkDocumentType;
  row: PaperworkRow | undefined;
  displayUrlByRef: Record<string, string>;
}) {
  // No row yet — the seed action ships the row once submitted, so the
  // host needs to seed first. We still surface the upload widget for
  // hosts who want to drop a scan they already have on hand; the
  // server action handles the no-existing-row case by short-circuiting
  // with a helpful error.
  if (!row) {
    return (
      <div className="text-sm text-ink/65">
        <p>This document will appear once you build your checklist above.</p>
      </div>
    );
  }

  const status = row.status;

  return (
    <div className="space-y-4">
      {/* Primary actions row — what the host clicks first */}
      <div className="flex flex-wrap gap-2">
        {status === 'not_started' ? (
          <StayForm door="paperwork.markPaperworkRequested" action={markPaperworkRequested}>
            <input type="hidden" name="event_id" value={eventId} />
            <input type="hidden" name="paperwork_id" value={row.id} />
            <SubmitButton
              className="ab ab-brand ab-main inline-flex min-h-11 items-center justify-center gap-1.5 disabled:opacity-70"
              pendingLabel="Saving…"
            >
              Mark as requested
            </SubmitButton>
          </StayForm>
        ) : null}

        {(status === 'requested' || status === 'in_processing') ? (
          <StayForm door="paperwork.markPaperworkReceived" action={markPaperworkReceived}>
            <input type="hidden" name="event_id" value={eventId} />
            <input type="hidden" name="paperwork_id" value={row.id} />
            <input type="hidden" name="document_type" value={documentType} />
            <SubmitButton
              className="inline-flex items-center gap-1.5 rounded-md bg-success-700 px-3 py-1.5 text-xs font-medium text-cream hover:bg-success-800 disabled:opacity-70"
              pendingLabel="Saving…"
            >
              <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={2} />
              Mark as received
            </SubmitButton>
          </StayForm>
        ) : null}

        {status === 'received' ? (
          <StayForm door="paperwork.setPaperworkStatus" action={setPaperworkStatus}>
            <input type="hidden" name="event_id" value={eventId} />
            <input type="hidden" name="paperwork_id" value={row.id} />
            <input type="hidden" name="status" value="not_started" />
            <SubmitButton
              className="ab ab-brand inline-flex min-h-11 items-center justify-center gap-1.5 disabled:opacity-70"
              pendingLabel="Resetting…"
            >
              Reset status
            </SubmitButton>
          </StayForm>
        ) : null}

        {/* Helpful external link to the PSA portal when relevant. */}
        {(documentType.startsWith('psa_birth_cert_') ||
          documentType.startsWith('cenomar_')) ? (
          <a
            href="https://psa.gov.ph"
            target="_blank"
            rel="noopener noreferrer"
            className="ab ab-brand inline-flex min-h-11 items-center justify-center gap-1.5"
          >
            <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden />
            Open PSA portal
          </a>
        ) : null}
        {documentType === 'cfo_counseling_complete' ? (
          <a
            href="https://www.cfo.gov.ph"
            target="_blank"
            rel="noopener noreferrer"
            className="ab ab-brand inline-flex min-h-11 items-center justify-center gap-1.5"
          >
            <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden />
            Open CFO site
          </a>
        ) : null}
      </div>

      {/* Tracking reference (PSA online order #) when one exists or can
       *  be added. Surfaces inside the requested form for visibility. */}
      {(status === 'requested' || status === 'in_processing') ? (
        <TrackingReferenceForm
          eventId={eventId}
          paperworkId={row.id}
          current={row.tracking_reference}
        />
      ) : null}

      {/* Upload */}
      <UploadBlock
        eventId={eventId}
        paperworkId={row.id}
        documentType={documentType}
        currentRef={row.document_r2_key}
        displayUrl={
          row.document_r2_key ? displayUrlByRef[row.document_r2_key] : undefined
        }
      />

      {/* Notes — small inline form */}
      <NotesForm
        eventId={eventId}
        paperworkId={row.id}
        currentNotes={row.notes}
      />
    </div>
  );
}

function TrackingReferenceForm({
  eventId,
  paperworkId,
  current,
}: {
  eventId: string;
  paperworkId: string;
  current: string | null;
}) {
  return (
    <StayForm
      door="paperwork.markPaperworkRequested" action={markPaperworkRequested}
      className="flex flex-wrap items-center gap-2 rounded-md border border-ink/10 bg-ink/[0.02] px-3 py-2"
    >
      <input type="hidden" name="event_id" value={eventId} />
      <input type="hidden" name="paperwork_id" value={paperworkId} />
      <label
        htmlFor={`tracking-${paperworkId}`}
        className="sn-eye"
      >
        Tracking reference
      </label>
      <input
        id={`tracking-${paperworkId}`}
        name="tracking_reference"
        defaultValue={current ?? ''}
        placeholder="PSA order # or batch number"
        maxLength={120}
        className="h-8 min-w-[12rem] flex-1 rounded-md border border-ink/15 bg-cream px-2 text-xs text-ink placeholder:text-ink/40"
      />
      <SubmitButton
        className="ab ab-brand inline-flex min-h-11 items-center justify-center gap-1.5 disabled:opacity-70"
        pendingLabel="Saving…"
      >
        Save
      </SubmitButton>
    </StayForm>
  );
}

function UploadBlock({
  eventId,
  paperworkId,
  documentType,
  currentRef,
  displayUrl,
}: {
  eventId: string;
  paperworkId: string;
  documentType: PaperworkDocumentType;
  currentRef: string | null;
  displayUrl: string | undefined;
}) {
  return (
    <StayForm door="paperwork.uploadPaperworkScan" action={uploadPaperworkScan} className="space-y-2">
      <input type="hidden" name="event_id" value={eventId} />
      <input type="hidden" name="paperwork_id" value={paperworkId} />
      <input type="hidden" name="document_type" value={documentType} />
      <FileUpload
        bucket="vendor-contracts"
        pathPrefix={`paperwork/${eventId}/${documentType}`}
        name="document_r2_key"
        unsavedHint="press Save scan below"
        label="Upload scan"
        help="PDF or photo of the document. PNG, JPEG, WebP, HEIC, or PDF up to 20 MB."
        maxSizeMB={20}
        acceptedTypes={[
          'image/png',
          'image/jpeg',
          'image/webp',
          'image/heic',
          'image/heif',
          'application/pdf',
        ]}
        variant="wide"
        currentValue={currentRef ?? undefined}
        initialDisplayUrls={
          currentRef && displayUrl ? { [currentRef]: displayUrl } : undefined
        }
      />
      <SubmitButton
        className="ab ab-brand inline-flex min-h-11 items-center justify-center gap-1.5 disabled:opacity-70"
        pendingLabel="Saving…"
      >
        Save scan
      </SubmitButton>
    </StayForm>
  );
}

function NotesForm({
  eventId,
  paperworkId,
  currentNotes,
}: {
  eventId: string;
  paperworkId: string;
  currentNotes: string | null;
}) {
  return (
    <StayForm door="paperwork.setPaperworkNotes" action={setPaperworkNotes} className="space-y-1">
      <input type="hidden" name="event_id" value={eventId} />
      <input type="hidden" name="paperwork_id" value={paperworkId} />
      <label
        htmlFor={`notes-${paperworkId}`}
        className="sn-eye"
      >
        Notes (private)
      </label>
      <textarea
        id={`notes-${paperworkId}`}
        name="notes"
        defaultValue={currentNotes ?? ''}
        rows={2}
        maxLength={2000}
        className="block w-full rounded-md border border-ink/15 bg-cream px-3 py-2 text-sm text-ink placeholder:text-ink/40"
      />
      <div>
        <SubmitButton
          className="ab ab-brand inline-flex min-h-11 items-center justify-center gap-1.5 disabled:opacity-70"
          pendingLabel="Saving…"
        >
          Save note
        </SubmitButton>
      </div>
    </StayForm>
  );
}

function ExtraRowsSection({
  eventId,
  eventDate,
  expectedDocs,
  rows,
  displayUrlByRef,
}: {
  eventId: string;
  eventDate: string | null;
  expectedDocs: ReadonlyArray<PaperworkDocumentType>;
  rows: ReadonlyArray<PaperworkRow>;
  displayUrlByRef: Record<string, string>;
}) {
  const expectedSet = new Set(expectedDocs);
  const extras = rows.filter((r) => !expectedSet.has(r.document_type));
  if (extras.length === 0) return null;

  return (
    <section className="space-y-3 pt-4">
      <h2 className="sn-eye">
        Also tracking
      </h2>
      <p className="text-xs text-ink/65">
        Documents from a previous ceremony pick. Your current ceremony doesn&rsquo;t
        require these — kept here in case you want to keep the records.
      </p>
      <ul className="space-y-4">
        {extras.map((r) => (
          <li key={r.id} id={paperworkDocAnchor(r.document_type)} className="scroll-mt-24">
            <LandsAtHash id={paperworkDocAnchor(r.document_type)} />
            <DocumentCard
              eventId={eventId}
              eventDate={eventDate}
              documentType={r.document_type}
              row={r}
              displayUrlByRef={displayUrlByRef}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}

function ceremonyLabel(ceremony: ReturnType<typeof resolveCeremonyType>): string {
  switch (ceremony) {
    case 'catholic':
      return 'Catholic';
    case 'civil':
      return 'Civil';
    case 'inc':
      return 'INC (Iglesia ni Cristo)';
    case 'christian':
      return 'Christian (non-Catholic)';
    case 'muslim':
      return 'Muslim';
    case 'cultural':
      return 'cultural';
    case 'chinese':
      return 'Chinese';
    case 'aglipayan':
      return 'Aglipayan (IFI)';
    case 'lds':
      return 'LDS (Latter-day Saints)';
    case 'sda':
      return 'Seventh-day Adventist';
    case 'jw':
      return "Jehovah's Witnesses";
    case 'hindu':
      return 'Hindu';
    case 'sikh':
      return 'Sikh';
    case 'buddhist':
      return 'Buddhist';
    case 'orthodox':
      return 'Orthodox Christian';
    case 'mixed':
      return 'mixed-faith';
    default:
      return 'Filipino';
  }
}
