'use client';

import { useId, useRef, useState, useTransition, type ReactNode } from 'react';
import { useRevealOnOpen } from '@/app/_components/reveal-on-open';
import { formatCount } from '@/lib/format-number';
import { ChevronRight, ClipboardList, FolderOpen, Plus, Send } from 'lucide-react';
import { Sheet } from '@/app/_components/sheet';
import { ThumbRow } from '@/components/thumb-row';
import { ActionButton } from '@/components/action-button';
import { SupplierThumbRow } from '@/app/vendor-dashboard/_components/supplier-thumb-row';
import { draftItemOf, formsForThisClient, sentFormState, titleForCouple, usedWithLine, type ClientFormGroup, type FormDraft, type FormItemDraft } from '@/lib/vendor-forms';
import type { EventFormsRead, ShopForm, SuggestionsRead } from '@/lib/vendor-forms.server';
import { formsAction, type FormsActionState } from '../actions';
import { SwipeToDelete } from '@/app/_components/swipe-to-delete';
import { deleteWithUndo } from '@/app/_components/undo/delete-with-undo';
import { UndoToastHost } from '@/app/dashboard/[eventId]/guests/_components/undo-toast';
import { FormMaker, type FormMakerCard, type FormMakerLocks } from './form-maker';
import { FormViewSheet } from './form-view-sheet';
import { NOT_THROUGH, notThroughWith } from '@/lib/not-through';

type EventForms = Extract<EventFormsRead, { status: 'ok' }>;
type Suggestions = Extract<SuggestionsRead, { status: 'ok' }>;

const H2 = 'text-[17px] font-semibold text-ink';
const ROW =
  'flex min-h-14 w-full items-center justify-between gap-3 rounded-xl bg-ink/[0.04] px-3.5 py-2.5 text-left';

/**
 * 📋 The Forms page's own parts (THE ONE BUILD · C3, v113 `page=forms`), under the shipped "Questions for the couple":
 * forms sent to this couple · the library · the forms added from the cards they booked · the thumb row (Load a form ·
 * ＋ New form) · the Forms Maker sheet · the Form Maker. Also mounted with no event (a shop's library on its own).
 *
 * Honest states: `null` data = the read was refused → "couldn't load", never "no forms yet".
 */
export function FormsPageBody({
  eventId,
  coupleName,
  canSend,
  returnPath,
  library,
  eventForms = null,
  cards,
  event,
  bookedUnread,
  suggestions,
  locks,
  answersOpen,
  shopId,
  clientCardIds,
  mayWrite = true,
}: {
  eventId: string | null;
  coupleName: string;
  canSend: boolean;
  returnPath: string;
  library: ShopForm[] | null;
  /** 📋 Piece 3a: the forms made for THIS event (an Edit from this page saves one). `null` = the read was refused. */
  eventForms?: ShopForm[] | null;
  cards: FormMakerCard[];
  event: EventForms | null;
  bookedUnread: boolean;
  suggestions: Suggestions | null;
  locks: FormMakerLocks;
  answersOpen: boolean;
  shopId: string;
  /**
   * 📋 The cards THIS client asked about or booked (owner 18 Nov 2026) — the client's page lists only those cards'
   * forms plus the chat forms (`formsForThisClient`). `null` = the read was refused ("couldn't load", never the whole
   * library); absent = no client (the lab's library alone).
   */
  clientCardIds?: string[] | null;
  /** False: this reader only looks at the client. They read what was sent and answered; no form is made, edited or sent. */
  mayWrite?: boolean;
}) {
  const loadTitle = useId();
  // The forms this client may be sent: null while either read is refused.
  const theirs = clientCardIds === undefined ? null : library === null || clientCardIds === null ? null : formsForThisClient(library, clientCardIds);
  const isCardForm = (formId: string) => theirs?.some((f) => f.formId === formId && f.group === 'card') ?? false;
  const [maker, setMaker] = useState<{ open: boolean; draft: FormDraft | null }>({ open: false, draft: null });
  const [loadOpen, setLoadOpen] = useState(false);
  const [openSent, setOpenSent] = useState<string | null>(null);
  const [using, startUse] = useTransition();
  const [said, setSaid] = useState<string | null>(null);

  const [viewing, setViewing] = useState<ShopForm | null>(null);
  const edit = (f: ShopForm) =>
    setMaker({ open: true, draft: { formId: f.formId, title: f.title, items: f.items.map(draftItemOf), serviceIds: f.serviceIds } });
  const sentOf = (formId: string) => event?.sent.find((x) => x.formId === formId) ?? null;
  /**
   * 📋 Piece 3a — "view first; an edit saves a NEW form" (DECISION_LOG 2026-11-12). On a client's page a form opens
   * read-only; its Edit opens the Maker on a COPY for this event. The one exception: this event's own form that was
   * never sent is still only this event's draft, so it is edited in place.
   */
  const editFromView = (f: ShopForm) => {
    setViewing(null);
    if (eventId && f.forEventId === eventId && !sentOf(f.formId)) {
      setMaker({ open: true, draft: { formId: f.formId, title: f.title, items: f.items.map(draftItemOf), serviceIds: [], forEventId: eventId, inLibrary: f.inLibrary } });
      return;
    }
    if (!eventId) return edit(f);
    setMaker({
      open: true,
      draft: {
        title: titleForCouple(f.title, coupleName),
        items: f.items.map((r) => {
          const { id: _id, ...rest } = draftItemOf(r);
          return rest as FormItemDraft;
        }),
        serviceIds: [],
        forEventId: eventId,
        editedFromFormId: f.formId,
        inLibrary: false,
      },
    });
  };
  const openForm = (f: ShopForm) => (eventId ? setViewing(f) : edit(f));
  const fresh = () => setMaker({ open: true, draft: null });
  /* 🔁 SEND AGAIN (owner 18 Nov 2026): the same send, so their answers stay on it — they re-pick in the chat. */
  const [againing, startAgain] = useTransition();
  const sendAgain = (formId: string) =>
    startAgain(async () => {
      if (!eventId) return;
      const fd = new FormData();
      fd.set('op', 'send');
      fd.set('again', '1');
      fd.set('form_id', formId);
      fd.set('event_id', eventId);
      fd.set('return_path', returnPath);
      const r = await formsAction({ status: 'idle' }, fd).catch(notThroughWith<FormsActionState>({ status: 'error', message: NOT_THROUGH }));
      setSaid(r.status === 'error' ? r.message : r.status === 'sent' ? r.message : null);
    });
  const copySuggestion = (templateKey: string) =>
    startUse(async () => {
      const fd = new FormData();
      fd.set('op', 'use');
      fd.set('template_key', templateKey);
      fd.set('return_path', returnPath);
      const r = await formsAction({ status: 'idle' }, fd).catch(notThroughWith<FormsActionState>({ status: 'error', message: NOT_THROUGH }));
      // The action revalidated this page — its answer already carries the new render (no second refresh).
      setSaid(r.status === 'error' ? r.message : r.status === 'saved' ? r.message : null);
    });

  return (
    <div className="space-y-8" data-forms-body>
      {eventId ? (
        <section className="space-y-3" aria-labelledby="forms-sent-h">
          <h2 id="forms-sent-h" className={H2}>
            Forms sent to {coupleName}
          </h2>
          {event === null ? (
            <Unread what="the forms you sent" />
          ) : event.sent.length === 0 ? (
            <p className="text-sm text-ink/70">{mayWrite ? 'None yet. Load a form and send it to the chat — they answer in their event.' : 'None yet.'}</p>
          ) : (
            <ul className="space-y-2" data-forms-sent>
              {event.sent.map((s) => (
                <li key={s.formId}>
                  <SentHead open={openSent === s.formId} onToggle={() => setOpenSent((k) => (k === s.formId ? null : s.formId))}>
                    <span className="min-w-0">
                      <span className="block truncate text-[15px] font-medium text-ink">{s.title}</span>
                      <span className="block text-xs text-ink/70">
                        {s.sentBy === 'on_booking' ? 'Sent on booking' : 'Sent'} · {formatDay(s.sentAt)}
                      </span>
                    </span>
                    <span
                      className={`flex-none rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        sentFormState(s).key === 'open' || sentFormState(s).key === 'some' ? 'bg-warn-100 text-warn-900' : 'bg-success-100 text-success-800'
                      }`}
                      data-forms-sent-state={sentFormState(s).key}
                    >
                      {s.total === 0 && !s.locked ? 'No questions' : sentFormState(s).words}
                    </span>
                  </SentHead>
                  {canSend && !s.locked && isCardForm(s.formId) ? (
                    <div className="mt-1 flex justify-end">
                      <ActionButton
                        tone="neutral"
                        icon={Send}
                        label="Send again"
                        disabled={againing}
                        onClick={() => sendAgain(s.formId)}
                        className="!h-11"
                        data-forms-send-again={s.formId}
                      />
                    </div>
                  ) : null}
                  {openSent === s.formId ? (
                    <div className="mt-1 space-y-2 rounded-xl bg-ink/[0.03] px-3.5 py-3" data-forms-answers={s.formId}>
                      {!answersOpen ? (
                        <p className="text-sm text-ink/70">Their answers open with the event, once the booking fee is settled.</p>
                      ) : (
                        s.items
                          .filter((i) => i.item_kind === 'question')
                          .map((i) => (
                            <div key={i.question_id}>
                              <p className="text-[13px] font-medium text-ink">{i.prompt}</p>
                              <p className={`text-sm ${s.answers[i.question_id] ? 'text-ink/80' : 'text-ink/70'}`}>
                                {s.answers[i.question_id] ?? 'Not answered yet.'}
                              </p>
                            </div>
                          ))
                      )}
                    </div>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}

      {eventId ? (
        <section className="space-y-3" aria-labelledby="forms-event-h" data-forms-this-event>
          <h2 id="forms-event-h" className={H2}>
            This event&rsquo;s forms{eventForms === null ? null : <> · {formatCount(eventForms.length)}</>}
          </h2>
          {eventForms === null ? (
            <Unread what="this event’s forms" />
          ) : eventForms.length === 0 ? (
            <p className="text-sm text-ink/70">{mayWrite ? `None yet. Open a form from your library and tap Edit — the edit is saved for ${coupleName} as a new form.` : 'None yet.'}</p>
          ) : (
            <ul className="space-y-2">
              {eventForms.map((f) => {
                const sent = sentOf(f.formId);
                return (
                  <li key={f.formId}>
                    <button type="button" className={ROW} onClick={() => setViewing(f)} data-forms-event-row={f.formId}>
                      <span className="min-w-0">
                        <span className="block truncate text-[15px] font-medium text-ink">{f.title}</span>
                        <span className="block text-xs text-ink/70">
                          {f.sizeLine} · {sent ? sentFormState(sent).words : 'Not sent yet'}
                          {f.inLibrary ? ' · in your library' : ''}
                        </span>
                      </span>
                      <ChevronRight className="h-4 w-4 flex-none text-ink/70" aria-hidden />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      ) : null}

      {!mayWrite ? null : clientCardIds !== undefined ? (
        <section className="space-y-3" aria-labelledby="forms-lib-h" data-forms-for-client="">
          <h2 id="forms-lib-h" className={H2}>
            Forms for {coupleName}
          </h2>
          <ClientFormsList forms={theirs} coupleName={coupleName} onOpen={openForm} />
        </section>
      ) : (
      <section className="space-y-3" aria-labelledby="forms-lib-h">
        <h2 id="forms-lib-h" className={H2}>
          Your forms · the library
        </h2>
        <p className="text-sm text-ink/70">{LIBRARY_RULE}</p>
        {library === null ? (
          <Unread what="your forms" />
        ) : library.length === 0 ? (
          <p className="text-sm text-ink/70">No forms yet. Tap ＋ New form to make your first.</p>
        ) : (
          <ul className="space-y-2" data-forms-library>
            {library.map((f) => (
              <li key={f.formId}>
                <button type="button" className={ROW} onClick={() => openForm(f)}>
                  <span className="min-w-0">
                    <span className="block truncate text-[15px] font-medium text-ink">{f.title}</span>
                    <span className="block text-xs text-ink/70">
                      {f.sizeLine} · {usedWithLine(f.usedWith)}
                    </span>
                  </span>
                  <ChevronRight className="h-4 w-4 flex-none text-ink/70" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
      )}

      {eventId && mayWrite ? (
        <section className="space-y-3" aria-labelledby="forms-booked-h">
          <h2 id="forms-booked-h" className={H2}>
            Added from the service cards they booked
          </h2>
          {bookedUnread || event === null ? (
            <Unread what="the cards they booked" />
          ) : event.linkedToBooked.length === 0 ? (
            <p className="text-sm text-ink/70">No form is linked to a card they booked. Link one in the Form Maker — it is sent by itself when they book.</p>
          ) : (
            <ul className="space-y-2" data-forms-booked>
              {event.linkedToBooked.map((l) => (
                <li key={l.formId} className={ROW}>
                  <span className="min-w-0">
                    <span className="block truncate text-[15px] font-medium text-ink">{l.cardTitles.join(' · ')}</span>
                    <span className="block text-xs text-ink/70">Its card’s form · {l.title}</span>
                  </span>
                  <span className={`flex-none rounded-full px-2.5 py-0.5 text-xs font-semibold ${l.sent ? 'bg-success-100 text-success-800' : 'bg-ink/[0.06] text-ink/70'}`}>
                    {l.sent ? 'Attached' : 'Sends on booking'}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}

      {said ? (
        <p role="status" className="text-sm text-ink/70">
          {said}
        </p>
      ) : null}

      {!mayWrite ? null : <SupplierThumbRow
        name="client-forms"
        label="Form tools"
        row={
          <ThumbRow
            name="client-forms"
            right={[{ icon: FolderOpen, label: 'Load a form', onClick: () => setLoadOpen(true), testId: 'forms-load' }]}
            action={{ node: <ActionButton tone="brand" main icon={Plus} label="New form" onClick={fresh} data-testid="forms-new" className="!h-11" /> }}
          />
        }
      />}

      <Sheet open={loadOpen} onClose={() => setLoadOpen(false)} labelledById={loadTitle} rise page>
        <div className="space-y-5 px-4 pb-4 pt-3" data-forms-load>
          <h2 id={loadTitle} className="pr-12 text-[19px] font-semibold text-ink">
            Forms Maker
          </h2>
          {clientCardIds !== undefined ? (
            // 📋 A client's Load a form lists only their two groups — no suggestions, no other cards' forms.
            <ClientFormsList
              forms={theirs}
              coupleName={coupleName}
              onOpen={(f) => {
                setLoadOpen(false);
                openForm(f);
              }}
            />
          ) : (
            <FormsLibraryList
              library={library}
              suggestions={suggestions}
              onEdit={(f) => {
                setLoadOpen(false);
                openForm(f);
              }}
              onUse={copySuggestion}
              busy={using}
            />
          )}
          <ActionButton
            tone="brand"
            main
            icon={Plus}
            label="New form"
            className="w-full !h-11"
            onClick={() => {
              setLoadOpen(false);
              fresh();
            }}
          />
        </div>
      </Sheet>

      <FormMaker
        open={maker.open}
        onClose={() => setMaker((m) => ({ ...m, open: false }))}
        initial={maker.draft}
        cards={cards}
        locks={locks}
        eventId={eventId && canSend ? eventId : null}
        returnPath={returnPath}
        shopId={shopId}
        coupleName={coupleName}
      />
      {eventId ? (
        <FormViewSheet
          form={viewing}
          sent={viewing ? sentOf(viewing.formId) : null}
          open={viewing !== null}
          onClose={() => setViewing(null)}
          onEdit={mayWrite ? editFromView : null}
          eventId={eventId}
          canSend={canSend}
          returnPath={returnPath}
          answersOpen={answersOpen}
        />
      ) : null}
    </div>
  );
}

/**
 * 📋 THE FORMS MAKER'S LIST — your forms (tap = open in the Form Maker) · Suggested for <service> · Also useful for
 * <group> · the one-line rule. ONE drawing, mounted by the Load-a-form sheet above and by Shop › Makers' Forms Maker
 * panel (`ShopFormsMaker`, Build 2 §10 #33), so the two never drift.
 */
export function FormsLibraryList({
  library,
  suggestions,
  onEdit,
  onUse,
  busy,
  onRetire,
}: {
  library: ShopForm[] | null;
  suggestions: Suggestions | null;
  onEdit: (f: ShopForm) => void;
  onUse: (templateKey: string) => void;
  busy: boolean;
  /** 🗑 Swipe left deletes, with Undo (Shop › Makers and Templates — owner 2026-11-04 rows rule). Absent = no swipe
   *  (the Load-a-form sheet on a client's page, where a tap only loads). */
  onRetire?: (f: ShopForm) => void;
}) {
  return (
    <>
      <div className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-[0.08em] text-ink/70">Your forms · saved to your library</p>
        {library === null ? (
          <Unread what="your forms" />
        ) : library.length === 0 ? (
          <p className="text-sm text-ink/70">No forms yet.</p>
        ) : (
          library.map((f) => {
            const row = (
              <button key={f.formId} type="button" className={ROW} onClick={() => onEdit(f)} data-form-library-row={f.formId}>
                <span className="min-w-0">
                  <span className="block truncate text-[15px] font-medium text-ink">{f.title}</span>
                  <span className="block text-xs text-ink/70">
                    {f.sizeLine} · {usedWithLine(f.usedWith)}
                  </span>
                </span>
                <ChevronRight className="h-4 w-4 flex-none text-ink/70" aria-hidden />
              </button>
            );
            return onRetire ? (
              <SwipeToDelete key={f.formId} label={`Delete ${f.title}`} onDelete={() => onRetire(f)} surfaceClass="bg-cream">
                {row}
              </SwipeToDelete>
            ) : (
              row
            );
          })
        )}
      </div>
      <SuggestionList
        heading={`Suggested for ${suggestions?.serviceLabel ?? 'your service'}`}
        items={suggestions?.own ?? null}
        emptyLine="No suggested forms for this service yet"
        onUse={onUse}
        busy={busy}
      />
      {suggestions && suggestions.alsoUseful.length > 0 ? (
        <SuggestionList
          heading={`Also useful for ${suggestions.groupLabel ?? 'your service'}`}
          items={suggestions.alsoUseful}
          emptyLine=""
          onUse={onUse}
          busy={busy}
        />
      ) : null}
      <p className="text-[13px] text-ink/70">{LIBRARY_RULE}</p>
    </>
  );
}

/**
 * 🛠 SHOP › MAKERS › FORMS MAKER (Build 2 §10 #33 — C3's Form Maker mounted inside the in-body panel): the shop's
 * library with no client picked — the list above, ＋ New form, and the SAME `FormMaker` sheet (above the panel, as every
 * pop-up opened from inside it). Nothing is sent from here: a form reaches a couple from their chat or with a card.
 */
export function ShopFormsMaker({
  library,
  cards,
  suggestions,
  locks,
  returnPath,
  shopId,
}: {
  library: ShopForm[] | null;
  cards: FormMakerCard[];
  suggestions: Suggestions | null;
  locks: FormMakerLocks;
  returnPath: string;
  shopId: string;
}) {
  const [maker, setMaker] = useState<{ open: boolean; draft: FormDraft | null }>({ open: false, draft: null });
  const [using, startUse] = useTransition();
  const [said, setSaid] = useState<string | null>(null);
  // 🗑 A swiped form hides at once; it is retired only when the Undo window closes (`deleteWithUndo`). Sends and
  // answers stay — a retired form only leaves the library (`formsAction` op `retire`).
  const [gone, setGone] = useState<ReadonlySet<string>>(() => new Set());
  const retire = (f: ShopForm) =>
    deleteWithUndo({
      label: `${f.title} deleted`,
      hide: () => setGone((g) => new Set(g).add(f.formId)),
      restore: () =>
        setGone((g) => {
          const n = new Set(g);
          n.delete(f.formId);
          return n;
        }),
      commit: async () => {
        const fd = new FormData();
        fd.set('op', 'retire');
        fd.set('form_id', f.formId);
        fd.set('return_path', returnPath);
        const r = await formsAction({ status: 'idle' }, fd).catch(notThroughWith<FormsActionState>({ status: 'error', message: NOT_THROUGH }));
        return r.status === 'error' ? { ok: false, error: r.message } : { ok: true };
      },
      failed: 'Couldn’t delete that form. It’s back — try again.',
    });
  const copySuggestion = (templateKey: string) =>
    startUse(async () => {
      const fd = new FormData();
      fd.set('op', 'use');
      fd.set('template_key', templateKey);
      fd.set('return_path', returnPath);
      const r = await formsAction({ status: 'idle' }, fd).catch(notThroughWith<FormsActionState>({ status: 'error', message: NOT_THROUGH }));
      setSaid(r.status === 'error' ? r.message : r.status === 'saved' ? r.message : null);
    });
  return (
    <div className="space-y-5" data-shop-forms-maker="">
      <FormsLibraryList
        library={library ? library.filter((f) => !gone.has(f.formId)) : null}
        suggestions={suggestions}
        onEdit={(f) => setMaker({ open: true, draft: { formId: f.formId, title: f.title, items: f.items.map(draftItemOf), serviceIds: f.serviceIds } })}
        onUse={copySuggestion}
        busy={using}
        onRetire={retire}
      />
      <UndoToastHost />
      {said ? (
        <p role="status" className="text-sm text-ink/70">
          {said}
        </p>
      ) : null}
      <ActionButton tone="brand" main icon={Plus} label="New form" className="w-full !h-11" onClick={() => setMaker({ open: true, draft: null })} />
      <FormMaker
        open={maker.open}
        onClose={() => setMaker((m) => ({ ...m, open: false }))}
        initial={maker.draft}
        cards={cards}
        locks={locks}
        eventId={null}
        returnPath={returnPath}
        shopId={shopId}
      />
    </div>
  );
}

/**
 * 📋 The rule a library says (owner 18 Nov 2026 — replaces "Every form is open to every service"): a card's form shows
 * only for the clients who asked about that card; a form on no card is a chat form, for every client.
 */
const LIBRARY_RULE =
  'A form on a card shows only for clients who asked about that card. A form on no card is a chat form: no price, for every client. They answer in their event.';

type ClientForm = ShopForm & { group: ClientFormGroup };

/** 📋 The two groups one client's page lists (owner 18 Nov 2026): the forms on the cards they asked about · your chat forms. */
function ClientFormsList({ forms, coupleName, onOpen }: { forms: ClientForm[] | null; coupleName: string; onOpen: (f: ShopForm) => void }) {
  if (forms === null) return <Unread what="the forms for this client" />;
  const groups: { key: ClientFormGroup; heading: string; line: (f: ClientForm) => string; empty: string }[] = [
    {
      key: 'card',
      heading: 'From the cards they asked about',
      line: (f) => `${f.sizeLine} · Card form`,
      empty: `No form is linked to a card ${coupleName} asked about.`,
    },
    {
      key: 'chat',
      heading: 'Your chat forms · no price',
      line: (f) => `${f.sizeLine} · Chat form`,
      empty: 'No chat forms yet. Tap ＋ New form and link it to no card.',
    },
  ];
  return (
    <div className="space-y-4" data-forms-client-groups="">
      {groups.map((g) => {
        const rows = forms.filter((f) => f.group === g.key);
        return (
          <div key={g.key} className="space-y-2" data-forms-client-group={g.key}>
            <p className="text-xs font-semibold uppercase tracking-[0.08em] text-ink/70">{g.heading}</p>
            {rows.length === 0 ? (
              <p className="text-sm text-ink/70">{g.empty}</p>
            ) : (
              rows.map((f) => (
                <button key={f.formId} type="button" className={ROW} onClick={() => onOpen(f)} data-forms-client-row={f.formId}>
                  <span className="min-w-0">
                    <span className="block truncate text-[15px] font-medium text-ink">{f.title}</span>
                    <span className="block text-xs text-ink/70">{g.line(f)}</span>
                  </span>
                  <ChevronRight className="h-4 w-4 flex-none text-ink/70" aria-hidden />
                </button>
              ))
            )}
          </div>
        );
      })}
      <p className="text-[13px] text-ink/70">Forms from your other cards don&rsquo;t show here. {coupleName} never asked about those services.</p>
    </div>
  );
}

function SuggestionList({
  heading,
  items,
  emptyLine,
  onUse,
  busy,
}: {
  heading: string;
  items: { templateKey: string; title: string; itemCount: number }[] | null;
  emptyLine: string;
  onUse: (key: string) => void;
  busy: boolean;
}) {
  return (
    <div className="space-y-2" data-forms-suggested>
      <p className="text-xs font-semibold uppercase tracking-[0.08em] text-ink/70">{heading}</p>
      {items === null ? (
        <Unread what="the suggestions" />
      ) : items.length === 0 ? (
        <p className="text-sm text-ink/70">{emptyLine}</p>
      ) : (
        items.map((s) => (
          <div key={s.templateKey} className={ROW}>
            <span className="min-w-0">
              <span className="block truncate text-[15px] font-medium text-ink">{s.title}</span>
              <span className="block text-xs text-ink/70">
                {formatCount(s.itemCount)} question{s.itemCount === 1 ? '' : 's'}
              </span>
            </span>
            <button
              type="button"
              disabled={busy}
              className="min-h-11 flex-none px-2 text-sm font-semibold text-sn-accent disabled:opacity-50"
              onClick={() => onUse(s.templateKey)}
            >
              Use this
            </button>
          </div>
        ))
      )}
    </div>
  );
}

function Unread({ what }: { what: string }) {
  return (
    <p role="alert" className="text-sm text-ink/70">
      <ClipboardList className="mr-1 inline h-4 w-4 align-[-2px] text-ink/70" aria-hidden />
      We couldn’t load {what}. Reload in a moment — nothing was lost.
    </p>
  );
}

function formatDay(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-PH', { day: 'numeric', month: 'short', timeZone: 'Asia/Manila' });
}

/** A sent form's head — opens its answers in place and glides them into view (the shared reveal-on-open). */
function SentHead({ open, onToggle, children }: { open: boolean; onToggle: () => void; children: ReactNode }) {
  const ref = useRef<HTMLButtonElement>(null);
  const intend = useRevealOnOpen(open, () => ({ head: ref.current, end: ref.current?.nextElementSibling ?? null }));
  return (
    <button
      ref={ref}
      type="button"
      className={ROW}
      aria-expanded={open}
      onClick={() => {
        intend();
        onToggle();
      }}
    >
      {children}
    </button>
  );
}
