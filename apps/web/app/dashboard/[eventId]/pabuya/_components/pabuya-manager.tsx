'use client';

import { useMemo, useState, useTransition } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Eye,
  EyeOff,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { FileUpload } from '@/app/_components/file-upload';
import {
  PabuyaCardList,
  PabuyaTrustNote,
  type PabuyaMethodCard,
} from '@/app/_components/pabuya/pabuya-card-list';
import {
  EGIFT_METHOD_KINDS,
  egiftKindMeta,
  type EgiftMethodKind,
} from '@/lib/egift-kinds';
import {
  deleteEgiftMethod,
  moveEgiftMethod,
  saveEgiftMethod,
  setEgiftMethodEnabled,
  type EgiftActionResult,
} from '../actions';
import { MERGE_BASE_FIELD } from '@/lib/merge-base-field';

import { InfoTip } from '@/app/_components/info-tip';
/** A saved method as handed down from the server page. */
export type ManagerMethod = {
  egift_method_id: string;
  method_kind: EgiftMethodKind;
  label: string;
  account_name: string | null;
  handle: string | null;
  qr_r2_key: string | null;
  note: string | null;
  is_enabled: boolean;
  qrDisplayUrl: string | null;
  /** "Changed by … · <day, time>" (`readEgiftStampLines`); null when nothing is kept or it couldn't be read. */
  stampLine: string | null;
};

/** A way to give as the Maker's own editor reads it: it says nothing about who changed it. */
export type StudioMethod = Omit<ManagerMethod, 'stampLine'>;

type DraftState = {
  kind: EgiftMethodKind;
  label: string;
  accountName: string;
  handle: string;
  note: string;
  /** r2://… ref (new upload or seeded existing), or '' for none. */
  qrRef: string;
};

const EMPTY_DRAFT: DraftState = {
  kind: 'gcash',
  label: egiftKindMeta('gcash').defaultLabel,
  accountName: '',
  handle: '',
  note: '',
  qrRef: '',
};

export function PabuyaManager({
  eventId,
  readOnlyWhy,
  coupleName,
  slug,
  visibility,
  eventWasRead,
  publicRouteEnabled,
  initialMethods,
  qrDisplayUrls,
  organizerPossessive,
  theOrganizer,
}: {
  eventId: string;
  /** Why this reader may not change the methods, or null when they may. Required: the page always asks. */
  readOnlyWhy: string | null;
  coupleName: string | null;
  slug: string | null;
  visibility: string | null;
  /**
   * Whether the event row was actually READ. False means the query was
   * refused, so `coupleName`, `slug` and `visibility` are all absent because
   * we could not look — NOT because they are unset.
   *
   * 🔒 REQUIRED, NOT OPTIONAL-WITH-A-DEFAULT. A default of `true` would let a
   * future caller silently re-acquire the bug this prop exists to kill: the
   * component would go back to reading "no visibility" as "private" and say so
   * out loud. A dropped prop is a typecheck failure, and that IS the guard.
   */
  eventWasRead: boolean;
  publicRouteEnabled: boolean;
  initialMethods: ManagerMethod[];
  qrDisplayUrls: Record<string, string>;
  /** The event's own possessive — 'the couple’s' · 'the family’s'. Threaded in
   *  because this is a client component and the words resolve on the server.
   *  Required, so the LIVE PREVIEW below can never drift from the guest page. */
  organizerPossessive: string;
  /** The event's own mid-sentence noun — 'the couple' · 'the family'. */
  theOrganizer: string;
}) {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  // Form state. `formOpen` shows the add/edit panel; `editingId` distinguishes
  // "edit this row" (non-null) from "add new" (null).
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<DraftState>(EMPTY_DRAFT);
  /* 👥 The way as it stood when the edit form opened — sent as the edit's base, so only the fields this screen changes
     are written (`lib/egift-method-merge.ts`, owner 2026-10-18: two hosts never overwrite each other). */
  const [opened, setOpened] = useState<ManagerMethod | null>(null);

  function openNew() {
    setEditingId(null);
    setDraft(EMPTY_DRAFT);
    setError(null);
    setFormOpen(true);
  }

  function openEdit(m: ManagerMethod) {
    setEditingId(m.egift_method_id);
    setOpened(m);
    setDraft({
      kind: m.method_kind,
      label: m.label,
      accountName: m.account_name ?? '',
      handle: m.handle ?? '',
      note: m.note ?? '',
      qrRef: m.qr_r2_key ?? '',
    });
    setError(null);
    setFormOpen(true);
  }

  function closeForm() {
    setFormOpen(false);
    setEditingId(null);
    setDraft(EMPTY_DRAFT);
  }

  // Run a server action from a plain FormData. Each one revalidates the page (`revalidateSurfaces`), so its own answer
  // re-reads the fresh set — no refresh after it. Surfaces the action's error on failure.
  function run(
    action: (fd: FormData) => Promise<EgiftActionResult>,
    fd: FormData,
    onOk?: () => void,
  ) {
    setError(null);
    startTransition(async () => {
      /* 📵 A request that never answered (no signal, a 5xx) is SAID here like any refusal, the form still open —
         thrown into this transition it replaced the whole page (in the Maker, the whole Maker) with the error screen. */
      let res: EgiftActionResult;
      try {
        res = await action(fd);
      } catch {
        res = { ok: false, error: 'That did not save. Please try again.' };
      }
      if (res.ok) {
        onOk?.();
      } else {
        setError(res.error);
      }
    });
  }

  function submitDraft() {
    const fd = new FormData();
    fd.set('event_id', eventId);
    if (editingId) fd.set('egift_method_id', editingId);
    fd.set('method_kind', draft.kind);
    fd.set('label', draft.label);
    fd.set('account_name', draft.accountName);
    fd.set('handle', draft.handle);
    fd.set('note', draft.note);
    fd.set('qr_r2_key', draft.qrRef);
    if (editingId && opened?.egift_method_id === editingId) {
      const { method_kind, label, account_name, handle, qr_r2_key, note } = opened;
      fd.set(MERGE_BASE_FIELD, JSON.stringify({ method_kind, label, account_name, handle, qr_r2_key, note }));
    }
    run(saveEgiftMethod, fd, closeForm);
  }

  function rowAction(
    action: (fd: FormData) => Promise<EgiftActionResult>,
    id: string,
    extra?: Record<string, string>,
  ) {
    const fd = new FormData();
    fd.set('event_id', eventId);
    fd.set('egift_method_id', id);
    for (const [k, v] of Object.entries(extra ?? {})) fd.set(k, v);
    run(action, fd);
  }

  // ---- Live preview: what guests will see ---------------------------------
  // Enabled saved methods, with the in-progress draft overlaid live: when
  // editing, the draft replaces its row; when adding, it's appended. So the
  // preview reflects the couple's typing before they even save.
  const previewCards: PabuyaMethodCard[] = useMemo(() => {
    const draftCard = (): PabuyaMethodCard => ({
      kind: draft.kind,
      label: draft.label || egiftKindMeta(draft.kind).defaultLabel,
      accountName: draft.accountName || null,
      handle: draft.handle || null,
      note: draft.note || null,
      qrUrl: draft.qrRef ? qrDisplayUrls[draft.qrRef] ?? null : null,
    });

    const base: PabuyaMethodCard[] = [];
    for (const m of initialMethods) {
      if (formOpen && editingId === m.egift_method_id) {
        base.push(draftCard()); // replace edited row with live draft
      } else if (m.is_enabled) {
        base.push({
          kind: m.method_kind,
          label: m.label,
          accountName: m.account_name,
          handle: m.handle,
          note: m.note,
          qrUrl: m.qrDisplayUrl,
        });
      }
    }
    if (formOpen && editingId === null) base.push(draftCard());
    return base;
  }, [initialMethods, formOpen, editingId, draft, qrDisplayUrls]);

  const publicHref = publicRouteEnabled && slug ? `/${slug}/pabuya` : null;
  /**
   * 🔑 THREE STATES, NOT TWO. `isPrivate` may only be TRUE when we actually
   * read the event. Before this, a refused read fell through `?? 'private'`
   * and the couple was told their published page was private — a confident
   * false statement produced by a failure, which is indistinguishable from the
   * real setting and so cannot be noticed.
   *
   * Fail-closed is right for a GATE and wrong for a SENTENCE: nothing here
   * gates anything, it only reports. When we did not read, we say we did not
   * read (see `eventWasRead`'s notice below) and claim nothing either way.
   */
  const isPrivate = eventWasRead && (visibility ?? 'private') === 'private';

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,380px)]">
      {/* ── LEFT: manager ──────────────────────────────────────────────── */}
      <div className="space-y-5">
        <PabuyaTrustNote audience={readOnlyWhy ? 'reader' : 'couple'} organizerPossessive={organizerPossessive} />

        {/* 🔑 THE MEASUREMENT MUST REACH THE RENDER. The refused read was
            already logged to Sentry with a call_site; what it never did was
            reach the couple, who instead got a page quietly missing their
            names and asserting the wrong privacy setting. A log line never
            changed a pixel. */}
        {!eventWasRead ? (
          <div role="status">
            <InfoTip labelAs="p" label="We couldn&rsquo;t load your event details just now. Your gift methods below are correct and saved" labelNode={<><span className="font-semibold"> We couldn&rsquo;t load your event details just now. </span>{' '} Your gift methods below are correct and saved</>} labelClassName="rounded-xl border border-warn-300/60 bg-warn-50 px-3 py-2 text-sm leading-relaxed text-warn-900" align="start">
              but your
              event&rsquo;s name and whether its page is live aren&rsquo;t
              shown on this screen until it loads. Reload in a moment; nothing
              here has changed.
            </InfoTip>
          </div>
        ) : null}

        {error ? (
          <p
            role="alert"
            className="rounded-xl border border-danger-200 bg-danger-50 px-3 py-2 text-sm text-danger-800"
          >
            {error}
          </p>
        ) : null}

        {/* Saved methods list */}
        <section aria-label={readOnlyWhy ? 'E-gift methods' : 'Your e-gift methods'} className="space-y-3">
          {initialMethods.length === 0 && !formOpen ? (
            <p className="rounded-2xl border border-dashed border-ink/20 bg-cream/60 px-4 py-8 text-center text-sm text-ink/70">
              {readOnlyWhy
                ? 'No e-gift methods yet.'
                : 'No e-gift methods yet. Add your first account so guests can send you a gift.'}
            </p>
          ) : null}

          {initialMethods.map((m, i) => {
            const meta = egiftKindMeta(m.method_kind);
            return (
              <article
                key={m.egift_method_id}
                className={`rounded-2xl border p-4 shadow-sm ${
                  m.is_enabled
                    ? 'border-ink/10 bg-raised'
                    : 'border-ink/10 bg-cream/70 opacity-70'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-display text-lg italic text-ink">
                      {m.label || meta.defaultLabel}
                      {!m.is_enabled ? (
                        <span className="ml-2 align-middle text-[12px] uppercase tracking-[0.15em] text-ink/70">
                          Hidden
                        </span>
                      ) : null}
                    </p>
                    <p className="mt-0.5 text-[12px] uppercase tracking-[0.18em] text-ink/70">
                      {meta.defaultLabel}
                    </p>
                    {m.account_name ? (
                      <p className="mt-1 text-sm text-ink/70">{m.account_name}</p>
                    ) : null}
                    {m.handle ? (
                      <p className="mt-0.5 break-all font-mono text-[13px] text-mulberry">
                        {m.handle}
                      </p>
                    ) : null}
                    {m.qr_r2_key ? (
                      <p className="mt-1 text-xs text-ink/70">QR code attached</p>
                    ) : null}
                  </div>
                  {m.qrDisplayUrl ? (
                    <span className="inline-flex h-16 w-16 shrink-0 overflow-hidden rounded-lg border border-ink/10 bg-cream">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={m.qrDisplayUrl}
                        alt=""
                        className="h-full w-full object-contain"
                      />
                    </span>
                  ) : null}
                </div>

                {m.stampLine ? (
                  <p className="mt-2 text-sn-sm text-ink/70" data-egift-stamp="">
                    {m.stampLine}
                  </p>
                ) : null}

                {readOnlyWhy ? null : (
                <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-ink/10 pt-3">
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => openEdit(m)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-ink/15 bg-cream px-3 py-1.5 text-xs font-medium text-ink/75 transition-colors hover:border-terracotta hover:text-terracotta-700 disabled:opacity-50"
                  >
                    <Pencil aria-hidden className="h-3.5 w-3.5" strokeWidth={1.75} />
                    Edit
                  </button>
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() =>
                      rowAction(setEgiftMethodEnabled, m.egift_method_id, {
                        is_enabled: (!m.is_enabled).toString(),
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded-full border border-ink/15 bg-cream px-3 py-1.5 text-xs font-medium text-ink/75 transition-colors hover:border-terracotta hover:text-terracotta-700 disabled:opacity-50"
                  >
                    {m.is_enabled ? (
                      <>
                        <EyeOff aria-hidden className="h-3.5 w-3.5" strokeWidth={1.75} />
                        Hide
                      </>
                    ) : (
                      <>
                        <Eye aria-hidden className="h-3.5 w-3.5" strokeWidth={1.75} />
                        Show
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    disabled={isPending || i === 0}
                    onClick={() =>
                      rowAction(moveEgiftMethod, m.egift_method_id, {
                        direction: 'up',
                      })
                    }
                    aria-label={`Move ${m.label} up`}
                    className="inline-flex items-center rounded-full border border-ink/15 bg-cream p-1.5 text-ink/75 transition-colors hover:border-terracotta hover:text-terracotta-700 disabled:opacity-40"
                  >
                    <ArrowUp aria-hidden className="h-3.5 w-3.5" strokeWidth={1.75} />
                  </button>
                  <button
                    type="button"
                    disabled={isPending || i === initialMethods.length - 1}
                    onClick={() =>
                      rowAction(moveEgiftMethod, m.egift_method_id, {
                        direction: 'down',
                      })
                    }
                    aria-label={`Move ${m.label} down`}
                    className="inline-flex items-center rounded-full border border-ink/15 bg-cream p-1.5 text-ink/75 transition-colors hover:border-terracotta hover:text-terracotta-700 disabled:opacity-40"
                  >
                    <ArrowDown aria-hidden className="h-3.5 w-3.5" strokeWidth={1.75} />
                  </button>
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => {
                      if (
                        typeof window !== 'undefined' &&
                        !window.confirm(`Remove “${m.label}” from your e-gifts?`)
                      )
                        return;
                      rowAction(deleteEgiftMethod, m.egift_method_id);
                    }}
                    className="ml-auto inline-flex items-center gap-1.5 rounded-full border border-danger-200 bg-danger-50 px-3 py-1.5 text-xs font-medium text-danger-800 transition-colors hover:border-danger-300 disabled:opacity-50"
                  >
                    <Trash2 aria-hidden className="h-3.5 w-3.5" strokeWidth={1.75} />
                    Remove
                  </button>
                </div>
                )}
              </article>
            );
          })}
        </section>

        {/* Add / edit form */}
        {formOpen && !readOnlyWhy ? (
          <section
            aria-label={editingId ? 'Edit e-gift method' : 'Add e-gift method'}
            className="border-t border-ink/10 py-5"
          >
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-display text-xl italic text-ink/85">
                {editingId ? 'Edit e-gift method' : 'Add an e-gift method'}
              </h2>
              <button
                type="button"
                onClick={closeForm}
                aria-label="Close form"
                className="rounded-md p-1 text-ink/70 hover:bg-ink/5 hover:text-ink"
              >
                <X className="h-4 w-4" strokeWidth={1.75} />
              </button>
            </div>

            <div className="space-y-4">
              {/* Kind picker */}
              <div>
                <label className="text-[12px] uppercase tracking-[0.2em] text-ink/70">
                  Payment method
                </label>
                <div className="mt-2 flex flex-wrap gap-2">
                  {EGIFT_METHOD_KINDS.map((k) => {
                    const meta = egiftKindMeta(k);
                    const selected = draft.kind === k;
                    return (
                      <button
                        key={k}
                        type="button"
                        onClick={() =>
                          setDraft((d) => ({
                            ...d,
                            kind: k,
                            // Keep a custom label the couple typed; otherwise
                            // track the kind's default label.
                            label:
                              d.label.length === 0 ||
                              d.label === egiftKindMeta(d.kind).defaultLabel
                                ? meta.defaultLabel
                                : d.label,
                          }))
                        }
                        className={`rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors ${
                          selected
                            ? 'border-mulberry bg-mulberry text-cream'
                            : 'border-ink/15 bg-cream text-ink/75 hover:border-mulberry/50'
                        }`}
                      >
                        {meta.defaultLabel}
                      </button>
                    );
                  })}
                </div>
                <p className="mt-1.5 text-xs text-ink/70">
                  {egiftKindMeta(draft.kind).blurb}
                </p>
              </div>

              {/* Label */}
              <Field label="Label (shown to guests)">
                <input
                  type="text"
                  value={draft.label}
                  maxLength={60}
                  onChange={(e) =>
                    setDraft((d) => ({ ...d, label: e.target.value }))
                  }
                  placeholder={egiftKindMeta(draft.kind).defaultLabel}
                  className="input-field h-11"
                />
              </Field>

              {/* Account name */}
              <Field label="Account name (optional)">
                <input
                  type="text"
                  value={draft.accountName}
                  maxLength={80}
                  onChange={(e) =>
                    setDraft((d) => ({ ...d, accountName: e.target.value }))
                  }
                  placeholder="The name on the account"
                  className="input-field h-11"
                />
              </Field>

              {/* Handle */}
              <Field label={`${egiftKindMeta(draft.kind).handleLabel} (optional)`}>
                <input
                  type="text"
                  value={draft.handle}
                  maxLength={200}
                  onChange={(e) =>
                    setDraft((d) => ({ ...d, handle: e.target.value }))
                  }
                  placeholder={egiftKindMeta(draft.kind).handlePlaceholder}
                  className="input-field h-11"
                />
              </Field>

              {/* QR upload */}
              <div>
                <FileUpload
                  bucket="thread-files"
                  pathPrefix={`pabuya-qr/${eventId}`}
                  label="QR code image (optional)"
                  help="Upload the QR from your GCash / Maya / bank app so guests can scan to send."
                  acceptedTypes={['image/png', 'image/jpeg', 'image/webp']}
                  maxSizeMB={5}
                  variant="square"
                  currentValue={draft.qrRef || null}
                  initialDisplayUrls={qrDisplayUrls}
                  onChange={(v) =>
                    setDraft((d) => ({
                      ...d,
                      qrRef: typeof v === 'string' ? v : '',
                    }))
                  }
                />
              </div>

              {/*
                ⚖ "NOTE FOR THIS ACCOUNT", not "note for guests" — owner
                2026-09-15, "move the message off the bank card".

                🔑 THIS LABEL IS WHY HIS WORDS ENDED UP HERE. "Note for guests"
                is exactly what a couple reads when they want to say why they
                are asking, so he typed his whole 171-character message into a
                per-account field and it became the bank card's property.

                The page-level box ("Your own words") is the WHY. This one is
                per-account plumbing — which name to put in the reference, which
                account is for what. They must not read as two boxes holding the
                same kind of sentence.
              */}
              <Field label="Note for this account (optional)">
                <input
                  type="text"
                  value={draft.note}
                  maxLength={240}
                  onChange={(e) =>
                    setDraft((d) => ({ ...d, note: e.target.value }))
                  }
                  className="input-field h-11"
                />
              </Field>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={submitDraft}
                  disabled={isPending}
                  className="ab ab-brand ab-main disabled:cursor-not-allowed"
                >
                  {isPending
                    ? 'Saving…'
                    : editingId
                      ? 'Save changes'
                      : 'Add method'}
                </button>
                <button
                  type="button"
                  onClick={closeForm}
                  disabled={isPending}
                  className="ab ab-neutral"
                >
                  Cancel
                </button>
              </div>
            </div>
          </section>
        ) : readOnlyWhy ? (
          <p className="text-sm text-ink/70" data-egift-read-only="">
            {readOnlyWhy}
          </p>
        ) : (
          <button
            type="button"
            onClick={openNew}
            disabled={isPending}
            className="ab ab-brand ab-main"
          >
            <Plus aria-hidden className="h-4 w-4" strokeWidth={2} />
            Add an e-gift method
          </button>
        )}
      </div>

      {/* ── RIGHT: live preview ────────────────────────────────────────── */}
      <aside className="lg:sticky lg:top-24 lg:self-start">
        <div className="border-t border-ink/10 py-4">
          <div className="mb-3 flex items-center justify-between">
            <p className="text-[12px] uppercase tracking-[0.2em] text-ink/70">
              Guest preview
            </p>
            {publicHref ? (
              <a
                href={publicHref}
                target="_blank"
                rel="noreferrer"
                className="text-[12px] uppercase tracking-[0.15em] text-terracotta hover:underline"
              >
                Open ↗
              </a>
            ) : null}
          </div>

          <div className="rounded-2xl bg-raised/60 p-4">
            <div className="mb-4 text-center">
              <p className="text-[12px] uppercase tracking-[0.24em] text-gold-deep">
                Pabuya
              </p>
              <p className="mt-1 font-display text-xl italic text-ink">
                {coupleName ? `E-Gifts for ${coupleName}` : `E-Gifts for ${theOrganizer}`}
              </p>
            </div>
            <PabuyaCardList
              methods={previewCards}
              emptyHint={
                readOnlyWhy ? 'Nothing for guests to see yet.' : 'Add a method to see how guests will send you a gift.'
              }
            />
            <div className="mt-4">
              <PabuyaTrustNote audience="guest" organizerPossessive={organizerPossessive} />
            </div>
          </div>

          {/* ⚠ THREE STATES, NOT TWO. This branched on private-vs-public only,
              so with the public e-gift route still switched off it told the
              couple "This is what guests see on your event page" while every
              guest following that link got a 404 (lib/egift.ts — the route
              returns notFound until PABUYA_PUBLIC_ROUTE_ENABLED is set). The
              hardest gate is checked FIRST: launching a private event page does
              not open this surface, so the private sentence alone would still
              promise something that cannot happen yet.
              `publicRouteEnabled` was already a prop — it drives `publicHref`
              above and simply was not consulted here. */}
          <p className="mt-3 text-center text-[12px] leading-relaxed text-ink/70">
            {/* Hardest gate first, then the honest gap, then the two real
                readings. `!eventWasRead` sits ABOVE both of those because
                neither of them is knowable without the row — saying either
                one here would be inventing the answer. */}
            {!publicRouteEnabled
              ? 'This is a preview. The guest gift page isn’t switched on yet, so guests can’t open it — your set-up is saved and ready for when it is.'
              : !eventWasRead
                ? 'This is a preview. We couldn’t check whether your event page is live, so we’re not saying either way — reload to see.'
                : isPrivate
                  ? 'Your event page is private — launch it to make this live for guests.'
                  : 'This is what guests see on your event page.'}
          </p>
        </div>
      </aside>
    </div>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    // The box sits inside its label: a tap on the words opens it, and a screen reader says them.
    <label className="block space-y-1.5">
      <span className="block text-[12px] uppercase tracking-[0.2em] text-ink/70">{label}</span>
      {children}
    </label>
  );
}
