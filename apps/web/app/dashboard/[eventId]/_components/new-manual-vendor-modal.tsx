'use client';

import { useSentId } from '@/app/_components/sent-once-field';
import Image from 'next/image';
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  useTransition,
  type ChangeEvent,
  type FormEvent,
  type MouseEvent,
} from 'react';
import { X, Check, Camera, AlertCircle, Upload, ArrowLeft, MapPin, RotateCw, Plus, UserCheck } from 'lucide-react';
import { routes } from '@/lib/routes';
import {
  addManualSupplier,
  createManualVendorInvite,
  updateSelfAddedSupplier,
  type SupplierInviteView,
  type SelfAddedSupplierPrefill,
  attachMarketplaceVendorToCategory,
  searchMarketplaceVendorsByName,
  updateVendorCosts,
  type MarketplaceVendorSuggestion,
  type UpdateSelfAddedSupplierResult,
} from '../vendors/actions';
import { priceDigitsForSheet, type PaidAtAdd } from '@/lib/self-added-payment-plan';
import { manilaTodayIso } from '@/lib/vendor-cashflow';
import { storageForRow, tileForCategory } from '@/lib/shortlist-taxonomy';
import { SwipeToDelete } from '@/app/_components/swipe-to-delete';
import { LINES_BOX_CLASS, LINE_INPUT_CLASS, LineGrip } from './sheet-lines';
import { PeekToast } from '@/app/_components/toast/peek-toast';
import { formatPhp } from '@/lib/php';
import { VENDOR_CATEGORY_LABEL, type VendorCategory } from '@/lib/vendors';
import {
  MANUAL_VENUE_ADDRESS_HINT,
  MANUAL_VENUE_ADDRESS_LABEL,
  MANUAL_VENUE_ADDRESS_MAX,
  MANUAL_VENUE_ADDRESS_PLACEHOLDER,
  manualVendorNeedsAddress,
} from '@/lib/manual-venue-address';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { goOnceLayerCloses } from '@/lib/use-back-closes';
import { usePortalHost } from '@/lib/use-portal-host';
import { Sheet } from '@/app/_components/sheet';
import { ActionButton } from '@/components/action-button';
import { FormRows, TypedRow, nudgeFormRows } from '@/app/_components/form-row';
import { AddressPinField } from './address-pin-field';
import { SupplierConnectPanel } from './supplier-connect-panel';
import { ServicesCoveredPicker } from './services-covered-picker';
import { PaymentPlanRows } from './payment-plan-rows';
import type { CoverCatalogFolder } from '@/lib/shortlist-taxonomy';
import { OWN_RECORD_BOOKED_PILL, OWN_RECORD_PILL } from '@/lib/add-your-own';
import { InfoTip } from '@/app/_components/info-tip';
import { RecordCardFolds, recordLines } from './record-card-folds';
import { CardStart } from '@/app/vendor-dashboard/services/_components/card-start';
import { openedJson } from '@/lib/record-save';
import {
  PAY_WAY_NEEDED_WORDS,
  parsePostedPayWays,
  payWaysNeeded,
  payWaysSummary,
  planPostsPayments,
} from '@/lib/self-added-pay-ways';
import { PayWaysEditor } from './pay-ways-editor';
import { PriceBasisRows } from './price-basis-rows';
import { AGREED_COUNT_FIELD, type SelfAddedBasis } from '@/lib/self-added-price-basis';

/** A Form row's keep: the sheet's own Save sends the form, so keeping has nothing to write. */
const KEEP = () => ({ ok: true as const });

// Modal for the "+ Add new manual vendor" path inside ManualVendorDropdown.
//
// Owner directive 2026-05-22: manual vendor input must capture Photo +
// Vendor Name + Contact Person + Contact Number. Photo is optional in
// the schema (host can skip and add later) but the form treats it as
// strongly encouraged — every other field is required.
//
// Owner directive 2026-05-22 (extended 2026-05-23): as the host types
// the vendor name, ALSO search the existing Setnayan marketplace.
// Matches surface in a debounced autocomplete below the input. Picking
// a match flips the modal into "linking" mode — the manual fields
// collapse, a confirmation card shows the picked vendor + Cancel
// affordance. Save inserts an event_vendors row with
// marketplace_vendor_id (not manual_vendor_id). Cross-category vendors
// (matched name doesn't list THIS card's category as a service) get an
// amber notice — host can still pick them but is informed.
//
// Two-step submit on Save (manual fallback path · unchanged):
//   1. createManualVendor → returns manual_vendor_id (incl. photo upload
//      if a file was picked)
//   2. attachManualVendorToCategory → wires the new row into the
//      current planning card
//
// Marketplace-link submit (new path):
//   1. attachMarketplaceVendorToCategory → inserts event_vendors row
//      with marketplace_vendor_id + service_id (when available)
//
// On success we call onCreated() so the parent dropdown closes + the
// page revalidates (server actions already revalidatePath the dashboard
// route — the post-submit refresh sweeps the new card into the picks
// list automatically).
//
// Brand voice: cream bg, terracotta accent, Cormorant italic for
// display name, Manrope body. WCAG 2.2 AA — focus traps via initial
// autoFocus on Vendor Name input; ESC closes; 44px tap targets.
//
// Responsive: mobile = full-width fixed bottom-sheet rising from the
// thumb-zone; desktop = centered modal on dim backdrop. Autocomplete
// dropdown scrolls if many matches; on mobile it doesn't overflow the
// modal (max-h capped + overflow-y-auto).

type Props = {
  eventId: string;
  category: string;
  /**
   * The Suppliers-page row the add was opened from. Posted as `category_key`,
   * so a row the enum cannot name (Food Truck stores `misc`) files the card
   * under itself, not under Everything else (owner 2026-10-20). Omitted (no
   * row — the plan accordion) → today's behaviour.
   */
  tile?: string | null;
  categoryLabel: string;
  onClose: () => void;
  onCreated: () => void;
  /**
   * DETAILS MODE (2026-09-21). Present when the sheet is opened by tapping a
   * self-added supplier's card on Your Team, not by "Add manually". Owner:
   * "with this we have the power to update [and] improve the purchase details
   * for that vendor." Same sheet, same eight fields, pre-filled from
   * `loadSelfAddedSupplier` and saved through `updateSelfAddedSupplier` — so
   * there is one form to add a supplier and the same one to complete them.
   */
  edit?: SelfAddedSupplierPrefill;
  /**
   * The "Also covers" list when the caller already holds the Suppliers page's
   * rows (the bench: `coverCatalogFromFolders(folders)`). Omitted → the picker
   * reads the same list for this event (`loadCoverCatalog`).
   */
  coverCatalog?: readonly CoverCatalogFolder[];
  /**
   * The edit save — `updateSelfAddedSupplier` unless a dev lab hands in a
   * stand-in (it has no session, so the real one cannot answer there). The
   * sheet treats the answer identically either way.
   */
  saveRecord?: (fd: FormData) => Promise<UpdateSelfAddedSupplierResult>;
  /** The link maker — `createManualVendorInvite` unless a dev lab hands in a stand-in (no session there). */
  makeLink?: typeof createManualVendorInvite;
  /** The add — `addManualSupplier` unless a dev lab hands in a stand-in (no session there). */
  addSupplier?: typeof addManualSupplier;
  /**
   * The event's date, when the caller has it — so a payment line can be dated "before the event". Absent → a line is
   * dated from today on ("after you book"), which is what the plan counts from until the couple locks.
   */
  eventDateIso?: string | null;
};

/** What one press may carry — the server action's own limit (`serverActions.bodySizeLimit`, next.config). */
const SEND_LIMIT_BYTES = 6 * 1024 * 1024;

// State machine for the modal's primary action.
// 'manual'  = host is typing or has typed a brand-new contact name —
//             Save creates an event_manual_vendors row + attaches.
// 'linked'  = host clicked a marketplace match — manual fields collapse,
//             confirmation card shows; Save inserts an event_vendors row
//             with marketplace_vendor_id. Cancel returns to 'manual'.
type ModalMode =
  | { kind: 'manual' }
  | { kind: 'linked'; vendor: MarketplaceVendorSuggestion };

/**
 * The sheet. A record saved over another host's change is drawn again from what stands now, with the line that says so:
 * the sheet must not go on showing a price the save itself just called old.
 */
export function NewManualVendorModal(props: Props) {
  const [again, setAgain] = useState<{ n: number; edit: SelfAddedSupplierPrefill; note: string } | null>(null);
  return (
    <ManualVendorSheet
      {...props}
      key={again?.n ?? 0}
      edit={again?.edit ?? props.edit}
      savedNote={again?.note ?? null}
      onSavedOver={(edit, note) => setAgain((a) => ({ n: (a?.n ?? 0) + 1, edit, note }))}
    />
  );
}

/** Everything the form would send, as words: has anybody changed it since it opened? */
function formWords(form: HTMLFormElement): string {
  return JSON.stringify([...new FormData(form)].map(([k, v]) => [k, typeof v === 'string' ? v : `${v.name} ${v.size}`]));
}

function ManualVendorSheet({
  eventId,
  category,
  tile,
  categoryLabel,
  edit,
  coverCatalog,
  saveRecord,
  makeLink,
  addSupplier,
  eventDateIso,
  onClose,
  onCreated,
  savedNote,
  onSavedOver,
}: Props & { savedNote: string | null; onSavedOver: (edit: SelfAddedSupplierPrefill, note: string) => void }) {
  const portalHost = usePortalHost();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  /** The record sheet stays open on what a save said: this line, and what the sheet starts from now. */
  const [note, setNote] = useState<string | null>(savedNote);
  const [opened] = useState(() => (edit ? openedJson(edit) : ''));
  const [after, setAfter] = useState<{ base: string; opened: string } | null>(null);
  const sent = useSentId();
  /* The two categories that ARE a place owe an exact address (owner
     2026-09-20). The same predicate `createManualVendor` re-asks server-side —
     this only decides the label, the hint and the `required` attribute. */
  // ── THE SUPPLIER'S OWN ROW (makers-match § 1, owner 2026-11-07) ──
  // The add sheet's Services are lines; the first line is the row the supplier is filed under. Untouched, it is the
  // row the sheet was opened from and the add posts exactly what it always did (`category` + `tile`); if the couple
  // swipes that one away, the next line becomes the row (`storageForRow`, the same writer a move uses).
  const openedFrom = tile ?? tileForCategory(category as VendorCategory) ?? null;
  const [homeTile, setHomeTile] = useState<string | null>(openedFrom);
  const onHome = useCallback((t: string | null) => setHomeTile(t), []);
  const filedUnder =
    edit || !homeTile || homeTile === openedFrom
      ? { category, tile: tile ?? null }
      : { category: storageForRow(homeTile).category as string, tile: homeTile };
  const addressRequired = manualVendorNeedsAddress(filedUnder.category);
  /* The price drives the payment plan's running total, so it is controlled
     here rather than left uncontrolled like the other text fields. */
  const isEdit = Boolean(edit);
  const [priceInput, setPriceInput] = useState(edit?.price ?? '');
  const priceNumber = (() => {
    const n = Number(priceInput.replace(/,/g, ''));
    return Number.isFinite(n) && n > 0 ? n : null;
  })();
  // ── HOW THE PRICE WORKS (v2, owner 2026-11-13) ── the total is typed for every basis (One price's Price, or Per
  // guest / Per hour's Total agreed) and posts as the shipped `total_cost_php`; Per guest / Per hour add the guests /
  // hours agreed, typed too — never read from the guest list or the schedule.
  const [basis, setBasis] = useState<SelfAddedBasis>(edit?.basis ?? 'fixed');
  const [countKept, setCountKept] = useState(edit?.agreedCount ?? '');
  /** What the payment plan adds up to: the typed total, whatever the basis. */
  const planTotal = priceNumber;
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const formRef = useRef<HTMLFormElement | null>(null);
  const formId = useId();
  // ── THE RECORD CARD'S FOLD LINES (Booked prototype v4: "the closed rows never lie") ──
  // Each closed fold says in one line what is inside, following what is typed: read from the form itself, so the
  // line is the posted answer and never a second copy of it.
  const [lines, setLines] = useState(() => recordLines(edit, categoryLabel, null));
  const [planLine, setPlanLine] = useState<{ text: string; warn: boolean } | null>(null);
  const [payLine, setPayLine] = useState<string | null>(() => payWaysSummary(edit?.payWays ?? []));
  const onPlanLine = useCallback((text: string, warn: boolean) => setPlanLine({ text, warn }), []);
  const onPayLine = useCallback((t: string | null) => setPayLine(t), []);
  const readLines = () => {
    if (edit && formRef.current) setLines(recordLines(edit, categoryLabel, new FormData(formRef.current)));
  };

  // Post-save step (owner 2026-06-11: adding your own vendor must be easy to
  // manage — price + invite land HERE, zero navigation). Set after the manual
  // two-step submit succeeds; the form swaps for the quick-options panel.
  // Marketplace-link mode skips it (already on Setnayan, price comes from
  // their listing).
  const [created, setCreated] = useState<{
    eventVendorId: string;
    name: string;
    invite?: SupplierInviteView;
    paid?: ReadonlyArray<PaidAtAdd & { withProof: boolean }>;
  } | null>(null);
  /** Set when the supplier saved but one of the later fields did not. */
  const [saveWarning, setSaveWarning] = useState<string | null>(null);
  // Once the vendor exists, EVERY close affordance (X, backdrop, ESC) must
  // route through onCreated so the parent refreshes the page — the row is
  // real even if the host skips the quick options.
  // A supplier MOVED to another category from this sheet (owner 2026-10-20)
  // is drawn under a different row now — every close refreshes, the same way.
  const [moved, setMoved] = useState(savedNote !== null);
  const dismissRef = useRef(onClose);
  useEffect(() => {
    dismissRef.current = created || moved ? onCreated : onClose;
  }, [created, moved, onClose, onCreated]);
  const dismiss = () => dismissRef.current();

  // Focus trap, scroll lock and Esc are the house Sheet's own (it routes its
  // close through `dismiss`, so a post-save close still refreshes the page).

  // Autocomplete state — owner directive 2026-05-22.
  // `nameQuery` is the live value of the Vendor Name input. Debounced
  // 300ms before firing the search. `suggestions` holds the latest
  // server response. `searching` is true while a debounced request is
  // in flight (renders the subtle "Searching…" hint).
  const [mode, setMode] = useState<ModalMode>({ kind: 'manual' });
  const [nameQuery, setNameQuery] = useState(edit?.name ?? '');
  /** The KEPT name and price (the rows' pills). The live words follow the typing; a ✕ puts them back to these. */
  const [nameKept, setNameKept] = useState(edit?.name ?? '');
  // Whole pesos — stripping every non-digit from "80000.5" read ₱800,005.
  const [priceKept, setPriceKept] = useState(priceDigitsForSheet(edit?.price));
  const planKeptTotal = (() => {
    const n = Number(priceKept.replace(/,/g, ''));
    return Number.isFinite(n) && n > 0 ? n : null;
  })();
  const [suggestions, setSuggestions] = useState<
    ReadonlyArray<MarketplaceVendorSuggestion>
  >([]);
  const [searching, setSearching] = useState(false);
  const [autocompleteOpen, setAutocompleteOpen] = useState(false);
  // Bumps every time the user types so a stale in-flight response can
  // be discarded (last-write-wins). Stronger than AbortController for
  // server actions, which don't expose a cancel signal.
  const queryGenerationRef = useRef(0);

  // Debounced marketplace search. Fires 300ms after typing stops to
  // avoid spamming the server on every keystroke. Empty / <2 chars
  // collapses the dropdown without a server call. The
  // queryGenerationRef pattern guarantees a slow response doesn't
  // clobber a faster newer response.
  useEffect(() => {
    if (mode.kind !== 'manual') return; // skip search while in linked mode
    // Editing a supplier who already exists: renaming them is not a request to
    // link a different marketplace shop, so the autocomplete stays quiet.
    if (isEdit) return;
    const trimmed = nameQuery.trim();
    if (trimmed.length < 2) {
      setSuggestions([]);
      setSearching(false);
      setAutocompleteOpen(false);
      return;
    }
    queryGenerationRef.current += 1;
    const myGeneration = queryGenerationRef.current;
    setSearching(true);
    setAutocompleteOpen(true);
    const handle = window.setTimeout(async () => {
      const result = await searchMarketplaceVendorsByName(
        trimmed,
        eventId,
        category,
      );
      // Discard stale response.
      if (myGeneration !== queryGenerationRef.current) return;
      setSearching(false);
      if (result.status === 'ok') {
        setSuggestions(result.matches);
      } else {
        // not_signed_in / invalid_input — silently collapse. The Save
        // path will surface a hard error if the host is actually
        // signed out.
        setSuggestions([]);
      }
    }, 300);
    return () => window.clearTimeout(handle);
  }, [nameQuery, eventId, category, mode.kind, isEdit]);


  function handlePickMarketplaceVendor(vendor: MarketplaceVendorSuggestion) {
    setMode({ kind: 'linked', vendor });
    setAutocompleteOpen(false);
    setErrorMsg(null);
  }

  function handleCancelLink() {
    setMode({ kind: 'manual' });
    setErrorMsg(null);
    // Keep the typed name so the host can keep refining without
    // re-typing.
  }

  // Photo preview lifecycle — revoke object URLs when they change OR
  // when the modal closes so we don't leak memory.
  useEffect(() => {
    return () => {
      if (photoPreviewUrl) URL.revokeObjectURL(photoPreviewUrl);
    };
  }, [photoPreviewUrl]);

  function handlePhotoChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.currentTarget.files?.[0];
    if (!file) {
      if (photoPreviewUrl) URL.revokeObjectURL(photoPreviewUrl);
      setPhotoPreviewUrl(null);
      return;
    }
    // Friendly client-side guard. uploadPublicAsset re-validates on the
    // server but this lets us show an early error without the round-trip.
    if (!file.type.startsWith('image/')) {
      setErrorMsg('Photo must be an image (JPEG, PNG, WebP, or HEIC).');
      e.currentTarget.value = '';
      return;
    }
    if (file.size > 6 * 1024 * 1024) {
      setErrorMsg('Photo must be 6 MB or smaller.');
      e.currentTarget.value = '';
      return;
    }
    if (photoPreviewUrl) URL.revokeObjectURL(photoPreviewUrl);
    setPhotoPreviewUrl(URL.createObjectURL(file));
    setErrorMsg(null);
  }

  /**
   * "Record a payment" on the record sheet opens the payments page (walk, 1 Jan 2027: the page opened UNDER this sheet,
   * which stayed up — so the press looked like nothing, and a price just typed was not on the page). The sheet closes
   * first; what was typed is saved on the way, and a save that has something to say keeps the sheet open.
   */
  const startWords = useRef<string | null>(null);
  useEffect(() => {
    if (edit && formRef.current) startWords.current ??= formWords(formRef.current);
  }, [edit, portalHost]);
  const payAt = useRef<string | null>(null);
  function openPayments(href: string, close: () => void) {
    close();
    goOnceLayerCloses(() => router.push(href));
  }
  function recordPayment(e: MouseEvent<HTMLAnchorElement>, href: string) {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; // its own tab: nothing here is left behind
    e.preventDefault();
    const form = formRef.current;
    if (pending || !form) return;
    if (startWords.current === formWords(form)) {
      openPayments(href, dismiss);
      return;
    }
    payAt.current = href;
    form.requestSubmit();
    payAt.current = null;
  }

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending) return;
    const thenPayAt = payAt.current;

    // Linked-mode branch (NEW · marketplace vendor picked from
    // autocomplete). Skip the manual create + attach two-step entirely
    // and call attachMarketplaceVendorToCategory once.
    if (mode.kind === 'linked') {
      startTransition(async () => {
        const linkFd = new FormData();
        linkFd.set('event_id', eventId);
        linkFd.set('marketplace_vendor_id', mode.vendor.vendor_profile_id);
        linkFd.set('category', category);
        if (tile && !edit) linkFd.set('category_key', tile);
        // 📵 an unanswered request is a refusal said here, never the app's error screen (`a-failed-press-never-takes-the-hosts-screen.test.ts`)
        const result = await attachMarketplaceVendorToCategory(linkFd).catch(() => ({ status: 'error' as const, message: 'We couldn’t confirm that saved. Check My list before trying again.' }));
        if (result.status === 'not_signed_in') {
          const next = encodeURIComponent(
            window.location.pathname + window.location.search,
          );
          window.location.href = `/login?next=${next}`;
          return;
        }
        if (result.status === 'already_attached') {
          // The autocomplete should have filtered this out, but a
          // stale dropdown (host has two tabs open) could submit a
          // duplicate. Treat as success — the row exists.
          onCreated();
          return;
        }
        if (result.status === 'invalid_category' || result.status === 'invalid_input') {
          setErrorMsg('Could not add. Try again.');
          return;
        }
        if (result.status === 'marketplace_vendor_not_found') {
          setErrorMsg('This supplier is no longer available. Try searching again.');
          // Drop back to manual mode so the host can re-search.
          setMode({ kind: 'manual' });
          return;
        }
        if (result.status === 'error') {
          setErrorMsg(result.message ?? 'Could not add.');
          return;
        }
        onCreated();
      });
      return;
    }

    // ── Manual-mode branch: ONE call for the whole sheet (2026-09-20) ────
    // This was a two-step (`createManualVendor` → `attachManualVendorToCategory`)
    // with price arriving later from the post-save panel. With eight fields on
    // one screen that would have become four or five sequential server calls
    // from the browser, where a failure on the third leaves a supplier who
    // exists, is attached, has no price and no plan — beside a success screen.
    // `addManualSupplier` runs the sequence server-side and reports partial
    // failure as a WARNING against a real supplier, never as a failed add:
    // a couple told "failed" adds them again and gets a duplicate.
    const fd = new FormData(e.currentTarget);
    // The rows' hidden carriers are not `required` inputs, so the form cannot
    // refuse an empty one by itself: a missing required answer shakes into view.
    const missing = [
      'business_name',
      ...(isEdit ? [] : ['contact_person', 'contact_number']),
      ...(addressRequired ? ['address'] : []),
      // Per guest / Per hour: the guests / hours agreed are the other half of the price (v2).
      ...(mode.kind === 'manual' && basis !== 'fixed' ? [AGREED_COUNT_FIELD] : []),
    ].some(
      (k) => String(fd.get(k) ?? '').trim().length === 0,
    );
    if (missing) {
      if (formRef.current) nudgeFormRows(formRef.current);
      return;
    }
    if (!isEdit && !homeTile) {
      setErrorMsg('Pick at least one service they cover.');
      return;
    }
    // A plan with payments needs somewhere to send them (owner 2026-11-13) — said here, before anything is made.
    if (!isEdit && fd.get('pay_ways_present') === '1') {
      const ways = parsePostedPayWays(fd, () => true);
      if (ways.ok && payWaysNeeded(planPostsPayments(fd), ways.ways)) {
        setErrorMsg(PAY_WAY_NEEDED_WORDS);
        return;
      }
    }
    // A receipt per paid line rides the same press as the photo — say so here rather than let the send fail.
    let sending = 0;
    for (const v of fd.values()) if (typeof v !== 'string') sending += v.size;
    if (sending > SEND_LIMIT_BYTES) {
      setErrorMsg('The photo and receipts are too big to send together (6 MB in all). Use smaller screenshots.');
      return;
    }
    const nameEntry = fd.get('business_name');
    const savedName =
      typeof nameEntry === 'string' && nameEntry.trim().length > 0
        ? nameEntry.trim()
        : 'Your supplier';
    if (edit) {
      // A fresh press clears the last answer, so the same sentence coming back
      // is read again rather than looking like nothing happened.
      setErrorMsg(null);
      setNote(null);
      startTransition(async () => {
        // 📵 an unanswered request is a refusal said here, never the app's error screen (`a-failed-press-never-takes-the-hosts-screen.test.ts`) — the sheet and everything typed in it stay.
        const result = await (saveRecord ?? updateSelfAddedSupplier)(fd).catch(() => ({
          status: 'error' as const,
          message: 'We couldn’t confirm that saved. Open the record again to check before saving again.',
        }));
        if (result.status === 'not_signed_in') {
          const next = encodeURIComponent(window.location.pathname + window.location.search);
          window.location.href = `/login?next=${next}`;
          return;
        }
        if (result.status === 'error') {
          setErrorMsg(result.message ?? 'Could not save.');
          return;
        }
        if (result.next) {
          setAfter(result.next);
          setMoved(true); // it saved: every way out refreshes the page behind
        }
        if (result.note) {
          if (result.now) onSavedOver(result.now, result.note);
          else setNote(result.note);
          return;
        }
        if (result.warning) {
          // Some of it saved and some did not — keep the sheet open on the
          // sentence that names what, rather than closing over a partial save.
          setErrorMsg(result.warning);
          return;
        }
        if (thenPayAt) openPayments(thenPayAt, onCreated);
        else onCreated();
      });
      return;
    }
    sent.put(fd);
    startTransition(async () => {
      // 📵 an unanswered request is a refusal said here, never the app's error screen (`a-failed-press-never-takes-the-hosts-screen.test.ts`) — the sheet and everything typed in it stay.
      const unheard = () => ({ status: 'error' as const, message: 'We couldn’t confirm that saved. Check My list before trying again.' });
      const result = addSupplier ? await addSupplier(fd).catch(unheard) : await addManualSupplier(fd).catch(unheard);
      sent.heard(result.status === 'error' ? (result.message ?? '') : result.status === 'ok' ? null : '');
      if (result.status === 'not_signed_in') {
        const next = encodeURIComponent(
          window.location.pathname + window.location.search,
        );
        window.location.href = `/login?next=${next}`;
        return;
      }
      if (result.status === 'error') {
        setErrorMsg(result.message ?? 'Could not save.');
        return;
      }
      setErrorMsg(null);
      // A warning is shown ON the success step, not instead of it — the
      // supplier is real and the sentence says exactly what to finish.
      setSaveWarning(result.warning ?? null);
      setCreated({ eventVendorId: result.eventVendorId, name: savedName, invite: result.invite, paid: result.paid });
    });
  }

  // ── THE CONTROLS (INTERACTION_RULES § 9, 2026-10-12) ──────────────────────
  // The house Sheet (darkens + blurs; Esc, focus trap, scroll lock, its own
  // height cap and scroll) · every typed answer a Form row that posts into this
  // form (`fieldName`) · PickMenu in the plan rows · ActionButton for every press
  // · no bordered box around anything that is only read (owner 2026-10-11:
  // frames only on what is pressed; topics end in a divider).
  // 🔑 DRAWN INTO <body>. The dashboard's page wrapper is transformed and
  // contained, so a `fixed` sheet mounted inside it is trapped under the
  // portalled Find thumb row and the bottom bar (walked 2026-10-12: the thumb row
  // sat over the walk's footer). Every sheet on this page goes to <body> — once
  // mounted, so a server render (the dev lab draws the record sheet at once)
  // never reaches for a `document` it does not have.
  /* PINNED FOOTER — the primary action never scrolls away on a long
              sheet (the sheet scrolls inside itself; this is its foot).
              🔴 THE ANSWER TO A SAVE LIVES IN HERE, beside the button that asked
              (2026-10-29). It was a paragraph ABOVE this footer, at the very end
              of the form — under the heads-up note and the claim-link panel —
              so a couple who pressed Save from the payment plan, on a phone,
              saw the button go "Saving…" and back, and nothing else: the
              sentence naming why their plan was refused sat a screen below
              (owner: "did not save properly"). Pinned with the button, it is in
              view wherever the sheet is scrolled. */
  /* 📌 THE ACTION BAR LIVES IN THE SHEET'S OWN FOOT (owner's iPhone, prod 13 Dec 2026): it was `sticky bottom-0` INSIDE
     the scrolling body, which carries the safe-area padding — so it stuck above that padding and the fields scrolled
     visibly BELOW it ("Contact number" under Cancel / Save), and in the half-open sheet it sat mid-sheet over the name.
     The house `Sheet`'s `foot` is a row OUTSIDE the scroll area (shrink-0, safe-area padded): the scroll ends above it
     and nothing renders beneath. The save still submits this form, by `form={formId}`. */
  const recordFooter = (
          <div
            data-record-sheet-footer=""
            className="border-t border-ink/10 bg-cream/[0.84] px-4 pb-3 pt-2.5 sm:px-5"
            style={{ WebkitBackdropFilter: 'blur(16px) saturate(1.3)', backdropFilter: 'blur(16px) saturate(1.3)' }}
          >
          {errorMsg ? (
            <p role="alert" data-record-sheet-said="" className="flex items-start gap-1.5 pb-2.5 text-[12.5px] font-medium leading-snug text-danger-800 dark:text-danger-200">
              <AlertCircle aria-hidden className="mt-px h-3.5 w-3.5 shrink-0" strokeWidth={2} />
              <span className="min-w-0">{errorMsg}</span>
            </p>
          ) : note ? (
            <p role="status" data-record-sheet-note="" className="pb-2.5 text-sn-sm leading-snug text-ink/75">
              {note}
            </p>
          ) : null}
          {/* The thumb row (makers-match § 1, `.bbar`): the shipped ActionButton AS DRAWN — 44px pills at their own word
              width (`.ab` is `flex: 0 0 auto`, never stretched), side by side from the start of the row: Cancel neutral
              grey, then the save, brand terracotta and filled (`main`). Green is only the Done that closes the
              Services dropdown. */}
          <div className="flex items-center gap-2.5" data-add-manual-thumb-row="">
            <ActionButton tone="neutral" icon={X} label={note ? 'Close' : 'Cancel'} onClick={moved ? onCreated : onClose} disabled={pending} />
            <ActionButton
              tone="brand"
              main
              type="submit"
              form={formId}
              icon={Check}
              label={
                pending
                  ? mode.kind === 'linked'
                    ? 'Adding…'
                    : 'Saving…'
                  : mode.kind === 'linked'
                    ? 'Add to plan'
                    : edit
                      ? 'Save changes'
                      : 'Save & add'
              }
              disabled={pending}
            />
          </div>
          </div>
  );

  if (!portalHost) return null;
  return createPortal(
    /* 📄 Add manually is a FORM PAGE on a tablet and a computer (makers-match § 1, 2026-11-07): centred and wide, not
       the 440 drawer — `page`. The record card (edit) keeps the drawer. */
    <Sheet open onClose={dismiss} labelledById="new-manual-vendor-heading" rise page={!edit} foot={created ? undefined : recordFooter}>
      <div className="px-5 pt-5" data-add-manual-sheet="">
        {edit && !created ? (
          /* ── THE RECORD CARD'S HEAD (Booked prototype v4, owner-approved 2026-10-29) — like the guest card's top:
             who they are, whose record this is (ⓘ), then their claim link as the ticket row. ── */
          <div className="space-y-3 pr-10" data-record-card-head="">
            <div className="flex items-center gap-3">
              <VendorLogo logoUrl={null} name={nameQuery.trim() || edit.name || 'Supplier'} large />
              <div className="min-w-0 flex-1">
                <p className="sn-eye">{categoryLabel}</p>
                <h2 id="new-manual-vendor-heading" className="break-words text-[20px] font-semibold leading-tight tracking-[-0.01em] text-ink">
                  {nameQuery.trim() || edit.name || 'Supplier'}
                </h2>
                <span data-own-record-pill="" className={`text-[12.5px] font-medium ${edit.claimAsk ? 'text-success-800 dark:text-success-200' : 'text-warn-800 dark:text-warn-200'}`}>
                  <InfoTip label={edit.claimAsk ? '✓ Joined through your link' : edit.booked ? OWN_RECORD_BOOKED_PILL : OWN_RECORD_PILL} align="start" ariaLabel="About this record">
                    {edit.claimAsk
                      ? 'They joined Setnayan through your link — approve them and their card, price and plan become theirs; what you see here came from your record.'
                      : 'Your own record of what you agreed with them — not a booking on Setnayan. Suppliers you add yourself aren’t verified by Setnayan; we add them free so you can manage your whole plan in one place 💛 — just vet them yourself before booking.'}
                  </InfoTip>
                </span>
              </div>
            </div>
            {mode.kind === 'manual' && !edit.claimAsk ? (
              <RecordLinkBlock eventId={eventId} vendorId={edit.vendorId} vendorName={edit.name || 'them'} makeLink={makeLink} />
            ) : null}
          </div>
        ) : (
        <header className="pr-10">
          {/* Add manually (makers-match § 1): no category over the title — the services the couple picks say it. */}
          <h2 id="new-manual-vendor-heading" className="text-[20px] font-semibold tracking-[-0.01em] text-ink">
            {edit ? `Edit ${edit.name || 'supplier'}` : 'Add a supplier'}
          </h2>
          <p className="mt-1 text-[13px] text-ink/65">
            {created
              ? 'Saved! Two quick options — both optional.'
              : edit
                ? 'Complete or improve what you agreed with them.'
                : 'What you agreed with them — they confirm it when they join.'}
          </p>
          {/* What the couple typed is THEIR RECORD until the supplier joins
              (the approved prototype's words, 2026-10-10) — said, not boxed. */}
          {edit ? (
            <p data-own-record-pill="" className="mt-1 text-[12.5px] font-medium text-warn-800 dark:text-warn-200">
              {edit.booked ? OWN_RECORD_BOOKED_PILL : OWN_RECORD_PILL}
            </p>
          ) : null}
        </header>
        )}

        {created ? (
          <PostSaveStep
            warning={saveWarning}
            eventId={eventId}
            eventVendorId={created.eventVendorId}
            vendorName={created.name}
            invite={created.invite}
            paid={created.paid}
            categoryLabel={categoryLabel}
            onDone={onCreated}
          />
        ) : (
        <form id={formId} ref={formRef} onSubmit={handleSubmit} onInput={readLines} onChange={readLines} className="mt-3" encType="multipart/form-data">
          <input type="hidden" name="event_id" value={eventId} />
          {/* The category rides along so `createManualVendor` can re-ask the
              address rule server-side. The modal is always opened FROM a
              category card, so this is never a guess. */}
          <input type="hidden" name="category" value={filedUnder.category} />
          {/* The row the add came from (or the first service line, when that one was removed) —
              `addManualSupplier` keeps it only when it refines `category`. */}
          {filedUnder.tile && !edit ? <input type="hidden" name="category_key" value={filedUnder.tile} /> : null}
          {/* Their claim link is made with the add (owner 2026-10-30: "create an automatic link") — `with_link` only
              asks for it back, so the saved step shows it ready instead of a button. */}
          {!edit ? <input type="hidden" name="with_link" value="1" /> : null}
          {edit ? <input type="hidden" name="vendor_id" value={edit.vendorId} /> : null}
          {edit ? <CardStart opened={opened} formRef={formRef} after={after} /> : null}

          {mode.kind === 'linked' ? (
            // LINKED MODE — host picked a marketplace vendor from the
            // autocomplete. Manual fields collapse; the picked vendor
            // shows as a confirmation with a "Pick different" press.
            // Save inserts an event_vendors row with marketplace_vendor_id.
            <LinkedVendorConfirmation
              vendor={mode.vendor}
              currentCategoryLabel={categoryLabel}
              currentCategory={category}
              onCancel={handleCancelLink}
              disabled={pending}
            />
          ) : edit ? (
            <RecordCardFolds
              eventId={eventId}
              edit={edit}
              category={category}
              categoryLabel={categoryLabel}
              coverCatalog={coverCatalog}
              addressRequired={addressRequired}
              pending={pending}
              nameKept={nameKept}
              priceKept={priceKept}
              priceNumber={planTotal}
              keptTotalPhp={planKeptTotal}
              basisRows={{
                basis,
                onBasis: setBasis,
                countKept,
                onCountKeep: setCountKept,
              }}
              lines={lines}
              planLine={planLine}
              payLine={payLine}
              onPlanLine={onPlanLine}
              onPayLine={onPayLine}
              onName={(t) => {
                setNameQuery(t);
              }}
              onNameKeep={(t) => {
                setNameKept(t);
                setNameQuery(t);
              }}
              onPriceType={(t) => setPriceInput(t)}
              onPriceKeep={(t) => {
                setPriceKept(t);
                setPriceInput(t);
              }}
              onMoved={() => setMoved(true)}
              onPay={recordPayment}
            />
          ) : (
            <>
              {/* The photo picker is ADD-only: `updateSelfAddedSupplier` does not
                  carry a photo, so offering one here would take a file and
                  silently drop it. */}
              {isEdit ? null : (
                <div className="flex items-center gap-3 pb-3">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    aria-label="Choose a photo"
                    className="sn-press group relative inline-flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-full border border-dashed border-ink/25 transition-colors hover:border-sn-accent/60"
                  >
                    {photoPreviewUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={photoPreviewUrl} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <Camera aria-hidden className="h-5 w-5 text-ink/70 transition-colors group-hover:text-sn-accent" strokeWidth={1.75} />
                    )}
                  </button>
                  <div className="flex flex-col gap-1 text-xs text-ink/65">
                    <ActionButton
                      tone="neutral"
                      icon={Upload}
                      label={photoPreviewUrl ? 'Replace photo' : 'Add photo'}
                      onClick={() => fileInputRef.current?.click()}
                    />
                    <span className="text-xs text-ink/70">Optional — JPEG, PNG, WebP, or HEIC up to 6 MB.</span>
                  </div>
                  <input
                    ref={fileInputRef}
                    tabIndex={-1}
                    type="file"
                    name="photo"
                    accept="image/*"
                    className="sr-only"
                    onChange={handlePhotoChange}
                  />
                </div>
              )}

              {/* Name · contact · number — Form rows that post into this form. */}
              <div className="relative border-t border-ink/10">
                <FormRows width="wide" data="add-manual-contact">
                  <TypedRow
                    name="Supplier name"
                    fieldName="business_name"
                    value={nameKept}
                    empty="Their name"
                    required
                    maxLength={128}
                    autoCapitalize="words"
                    attrs={{ 'data-manual-field': 'business_name' }}
                    onType={(t) => {
                      setNameQuery(t);
                      if (t.trim().length >= 2) setAutocompleteOpen(true);
                    }}
                    onKeep={(t) => {
                      setNameKept(t);
                      setNameQuery(t);
                      return { ok: true as const };
                    }}
                  />
                  <TypedRow
                    name="Contact person"
                    fieldName="contact_person"
                    value=""
                    // A record made by the four-step walk may hold only one of the
                    // two contacts; editing it must not demand the other.
                    required={!isEdit}
                    maxLength={128}
                    autoCapitalize="words"
                    note="Who to call · usually the same as Supplier name."
                    attrs={{ 'data-manual-field': 'contact_person' }}
                    onKeep={KEEP}
                  />
                  <TypedRow
                    name="Contact number"
                    fieldName="contact_number"
                    value=""
                    placeholder="+63 9XX XXX XXXX"
                    required={!isEdit}
                    maxLength={32}
                    inputMode="tel"
                    note="Mobile preferred · e.g. +63 917 555 1234"
                    attrs={{ 'data-manual-field': 'contact_number' }}
                    onKeep={KEEP}
                  />
                </FormRows>
                {autocompleteOpen && nameQuery.trim().length >= 2 ? (
                  <MarketplaceAutocomplete
                    matches={suggestions}
                    searching={searching}
                    currentCategoryLabel={categoryLabel}
                    currentCategory={category}
                    onPick={handlePickMarketplaceVendor}
                    onDismiss={() => setAutocompleteOpen(false)}
                  />
                ) : null}
              </div>

              {/* Address + PIN (owner 2026-09-20 — the sheet carries an "Address
                  Pin", not an address). Required for the two categories that
                  ARE a place; the pin itself is always optional, because a
                  wrong pin routes guests somewhere real and incorrect. */}
              <div className="border-t border-ink/10 py-3">
                <AddressPinField
                  required={addressRequired}
                  disabled={pending}
                  initialAddress={undefined}
                  initialPin={null}
                  mapFolded
                />
              </div>

              {/* ── The four fields that used to live on two other tabs ──────
                  Owner 2026-09-20: "how about we keep it simple?" — one sheet
                  carrying Vendor Name · Contact Person · Contact Number ·
                  Address Pin · Services Covered · Inclusions · Price ·
                  Payment Plan. */}
              <div className="space-y-1.5 border-t border-ink/10 py-3">
                <p className={SECTION_LABEL_CLASS}>
                  Services <span className={SECTION_NOTE_CLASS}>what the price covers · tick several</span>
                </p>
                {/* ONE multi-select of service names — no categories (owner 2026-11-07). The Suppliers page's own rows,
                    handed in by a caller that already holds them, else read for this event; the row the sheet was
                    opened from arrives ticked, and each picked service is a line that swipes away with Undo. */}
                <ServicesCoveredPicker
                  eventId={eventId}
                  category={category}
                  homeTile={tile ?? undefined}
                  ownLabel={categoryLabel}
                  catalog={coverCatalog}
                  initialSelected={[]}
                  disabled={pending}
                  lines={{ onHome }}
                />
              </div>

              {/* Inclusions as LINES (makers-match § 1) — one input per line, swipe to remove with Undo; they post as the
                  one newline-joined `inclusions` field the save has always read. */}
              <InclusionLines disabled={pending} />

              <div className="border-t border-ink/10">
                {/* "How the price works ▾" above the shipped Price row (v2, owner 2026-11-13). One price is the Price
                    row as it was; Per guest / Per hour are Total agreed + Guests / Hours agreed, both typed. */}
                <PriceBasisRows
                  basis={basis}
                  onBasis={setBasis}
                  totalKept={priceKept}
                  onTotalType={(t) => setPriceInput(t)}
                  onTotalKeep={(t) => {
                    setPriceKept(t);
                    setPriceInput(t);
                  }}
                  countKept={countKept}
                  onCountType={() => {}}
                  onCountKeep={setCountKept}
                />
              </div>

              <div className="space-y-1 border-t border-ink/10 py-3">
                <p className={SECTION_LABEL_CLASS}>
                  Payment plan <span className={SECTION_NOTE_CLASS}>optional · adds up to the {basis === 'fixed' ? 'price' : 'total'}</span>
                </p>
                {/* The payment lines — name · due date · amount, the record card's own rows — each with an "Already
                    paid" tick and, ticked, the optional proof (makers-match § 1). The running total reads the price
                    field live. Two named lines start it; a line left with no amount is no payment, so an untouched plan
                    asks nothing of the save. */}
                <PaymentPlanRows
                  totalPhp={planTotal}
                  disabled={pending}
                  initial={ADD_STARTER}
                  dated={{
                    dates: { lockIso: manilaTodayIso(), eventIso: eventDateIso ?? null },
                    keptTotalPhp: planKeptTotal,
                    paidAtAdd: true,
                  }}
                />
              </div>

              {/* HOW TO PAY THEM (owner 2026-11-13: "either QR or account type, account name and account number or both")
                  — the supplier's own shape, in the house rows; needed only once the plan has a payment. The detail is
                  in the ⓘ (T17). */}
              <div className="space-y-1 border-t border-ink/10 py-3" data-add-manual-pay-ways="">
                <p className={SECTION_LABEL_CLASS}>
                  <InfoTip label="How to pay them" align="start" ariaLabel="About how to pay them">
                    Where you send the money — their QR, the account details, or both. Needed once your payment plan has a
                    payment. When they claim, they confirm these as their own. Setnayan does not send or track it;
                    nothing here creates a payment.
                  </InfoTip>
                </p>
                <PayWaysEditor eventId={eventId} initial={[]} disabled={pending} startWithOne />
              </div>

              {/* Owner 2026-07-01: note to couples that a self-added vendor is NOT Setnayan-verified — inside the ⓘ
                  since the makers-match prototype (owner 2026-11-07: details inside the ⓘ). */}
              <p className="border-t border-ink/10 py-3 text-[12.5px] text-ink/65" data-add-manual-heads-up="">
                <InfoTip label="Suppliers you add yourself" align="start" ariaLabel="About suppliers you add yourself">
                  Heads up — suppliers you add yourself aren&apos;t verified by Setnayan. We add them free so you can
                  manage your whole plan in one place 💛 — just vet them yourself before booking. Their claim link is
                  made as soon as you save; show them the QR and they join with these details pre-filled.
                </InfoTip>
              </p>
            </>
          )}

          {/* THEIR CLAIM LINK, on the record itself (the approved prototype's
              record sheet ends with it) — the same panel the walk's last step
              and the card's Connect show. Opening the record only READS the
              link; making one is the panel's own button. */}
          {/* THEIR CLAIM LINK moved to the record card's HEAD (Booked prototype v4) — see `RecordLinkBlock` above. */}

        </form>
        )}
      </div>
    </Sheet>,
    portalHost,
  );
}

/** A section's label on the add sheet — the prototype's `.f .lab` (14px · 500, sentence case) and its muted note. */
const SECTION_LABEL_CLASS = 'block text-[14px] font-medium text-ink';
const SECTION_NOTE_CLASS = 'ml-1.5 text-xs font-normal text-ink/70';

/** The add's two starting payment lines (makers-match § 1) — named, undated, no amount: a line with no amount is
 *  no payment, so leaving them as they are asks nothing of the save (`addManualSupplier`). */
const ADD_STARTER = [
  { label: 'Reservation', kind: 'fixed' as const, value: '', anchor: '' as const, days: '0' },
  { label: 'Balance', kind: 'fixed' as const, value: '', anchor: '' as const, days: '0' },
];

/**
 * INCLUSIONS AS LINES (makers-match § 1, owner 2026-11-07: *"they will list their inclusions"*). One input per line;
 * a line swipes left to remove (the shared `SwipeToDelete`), with Undo. They post as the ONE `inclusions` field —
 * newline-joined, exactly what the textarea posted — so the save and `host_inclusions` are unchanged.
 */
function InclusionLines({ disabled }: { disabled?: boolean }) {
  const [lines, setLines] = useState<Array<{ key: number; text: string }>>([]);
  const nextKey = useRef(0);
  const [toast, setToast] = useState<{ n: number; undo: () => void } | null>(null);
  /** The line just added — focused once it is drawn (a frame-later focus lost the first letter typed to the line above). */
  const [focusKey, setFocusKey] = useState<number | null>(null);
  useLayoutEffect(() => {
    if (focusKey == null) return;
    document.querySelector<HTMLInputElement>(`[data-inclusion-line="${focusKey}"]`)?.focus();
    setFocusKey(null);
  }, [focusKey]);
  const filled = lines.map((l) => l.text.trim()).filter(Boolean);
  function add() {
    if (lines.length >= 40) return;
    const key = nextKey.current++;
    setLines((cur) => [...cur, { key, text: '' }]);
    setFocusKey(key);
  }
  function remove(key: number) {
    const at = lines.findIndex((l) => l.key === key);
    const gone = lines[at];
    if (!gone) return;
    setLines((cur) => cur.filter((l) => l.key !== key));
    setToast({
      n: Date.now(),
      undo: () => {
        setToast(null);
        setLines((cur) => (cur.some((l) => l.key === key) ? cur : [...cur.slice(0, at), gone, ...cur.slice(at)]));
      },
    });
  }
  return (
    <div className="space-y-1.5 border-t border-ink/10 py-3" data-add-manual-inclusions="">
      <input type="hidden" name="inclusions" value={filled.join('\n')} />
      <p className={SECTION_LABEL_CLASS}>
        Inclusions{' '}
        <span className={SECTION_NOTE_CLASS}>
          {lines.length ? `${lines.length} ${lines.length === 1 ? 'line' : 'lines'}` : 'what the price covers'}
        </span>
      </p>
      {lines.length > 0 ? (
        <ul className={LINES_BOX_CLASS}>
          {lines.map((l, i) => (
            <SwipeToDelete key={l.key} as="li" label={`Remove inclusion ${i + 1}`} word="Remove" disabled={disabled} radiusClass="rounded-none" onDelete={() => remove(l.key)}>
              <div className="flex items-center pr-3">
                <LineGrip />
                <input // field-ok: one line of a lines editor — the line itself swipes away (SwipeToDelete), which a Form row cannot
                  type="text"
                  value={l.text}
                  disabled={disabled}
                  maxLength={120}
                  aria-label={`Inclusion ${i + 1}`}
                  data-inclusion-line={l.key}
                  onChange={(e) => {
                    const text = e.target.value;
                    setLines((cur) => cur.map((x) => (x.key === l.key ? { ...x, text } : x)));
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      add();
                    }
                  }}
                  className={LINE_INPUT_CLASS}
                />
              </div>
            </SwipeToDelete>
          ))}
        </ul>
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        <ActionButton tone="neutral" icon={Plus} label="Add a line" onClick={add} disabled={disabled} />
        <span className="text-[12.5px] text-ink/70">One per line.</span>
      </div>
      {toast ? (
        <PeekToast key={toast.n} tone="ok" data="inclusion-removed" onGone={() => setToast((t) => (t?.n === toast.n ? null : t))} action={{ label: 'Undo', onPress: toast.undo }}>
          Line removed
        </PeekToast>
      ) : null}
    </div>
  );
}

/**
 * The record's claim link — ALWAYS READY (owner 2026-10-30, verbatim: *"no need to wait to create link. create an
 * automatic link"*). The add makes it (`addManualSupplier` step 7); a supplier added before that has none, so the
 * first time their card opens it is made here — server-side, through the ONE writer the old "Create their link"
 * button called (`createManualVendorInvite` → `ensureAutoShareInvite`), which returns the live link when there is one
 * and writes nothing (one live link per supplier: `vendor_invites_live_unique`). Opening the card twice makes one link.
 *
 * Three states, none of them an empty one: making it · the link · it could not be made (said in place, Try again).
 */
function RecordLinkBlock({
  eventId,
  vendorId,
  vendorName,
  makeLink = createManualVendorInvite,
}: {
  eventId: string;
  vendorId: string;
  vendorName: string;
  makeLink?: typeof createManualVendorInvite;
}) {
  const [state, setState] = useState<
    | { kind: 'making' }
    | { kind: 'ready'; invite: NonNullable<SupplierInviteView> }
    | { kind: 'joined'; line: string; waits: boolean }
    | { kind: 'failed'; error: string }
  >({
    kind: 'making',
  });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    setState({ kind: 'making' });
    makeLink({ eventId, vendorId })
      .then((r) => {
        if (!live) return;
        setState(
          r.ok
            ? { kind: 'ready', invite: { url: r.url, qrSvg: r.qrSvg, status: r.status ?? null } }
            : r.joined
              ? { kind: 'joined', line: r.error, waits: r.waits === true }
              : { kind: 'failed', error: r.error },
        );
      })
      .catch(() => {
        if (live) setState({ kind: 'failed', error: 'We could not make their link just now.' });
      });
    return () => {
      live = false;
    };
  }, [eventId, vendorId, attempt, makeLink]);
  if (state.kind === 'making') {
    return (
      <p className="py-2 text-xs text-ink/70" aria-live="polite" data-record-link="making">
        Getting their link ready…
      </p>
    );
  }
  if (state.kind === 'joined') {
    // 🤝 They already joined from the link (supplier growth walk, 13 Dec 2026) — the couple's Approve is the next step,
    // so the card says so and opens Access requests. Not an error, and no second link.
    return (
      <div data-record-link="joined" className="flex flex-col items-start gap-2 py-1">
        <p className="text-sn-md font-medium text-ink">{state.line}</p>
        {state.waits ? <ActionButton tone="brand" icon={UserCheck} label="Review and approve" href={routes.dashboard.accessRequests(eventId)} /> : null}
      </div>
    );
  }
  if (state.kind === 'failed') {
    return (
      <div role="alert" data-record-link="failed" className="flex flex-wrap items-center gap-2 py-1">
        <p className="min-w-0 flex-1 text-[12.5px] font-medium text-danger-800 dark:text-danger-200">
          {state.error} Their link is not ready yet.
        </p>
        <ActionButton tone="neutral" icon={RotateCw} label="Try again" onClick={() => setAttempt((n) => n + 1)} />
      </div>
    );
  }
  return <SupplierConnectPanel eventId={eventId} vendorId={vendorId} vendorName={vendorName} initial={state.invite} layout="top" />;
}

// ============================================================================
// PostSaveStep — the quick-options panel shown right after a manual contact
// is saved (owner 2026-06-11: adding your own vendor must be easy to manage).
// Two optional moves, zero navigation:
//   1. Price — one ₱ field. A priced service passes the "only priced services
//      can join the build" gate immediately, so the host can Add-to-build
//      without ever opening the workspace.
//   2. Invite — generates the idempotent auto-share claim link (same primitive
//      finalizeVendor uses at lock). When the vendor signs up through it,
//      everything the host recorded auto-links to their new account.
// ============================================================================

function PostSaveStep({
  eventId,
  eventVendorId,
  vendorName,
  categoryLabel,
  warning,
  invite,
  paid,
  onDone,
}: {
  eventId: string;
  eventVendorId: string;
  vendorName: string;
  categoryLabel: string;
  /** Their claim link, made with the add (`with_link=1`); null = it could not be made. */
  invite?: SupplierInviteView;
  /** Set when the supplier saved but a later field did not — see addManualSupplier. */
  warning: string | null;
  /** The lines ticked "Already paid", as logged (`event_vendor_payments`). */
  paid?: ReadonlyArray<PaidAtAdd & { withProof: boolean }>;
  onDone: () => void;
}) {

  return (
    <div className="mt-3 space-y-3 pb-5" data-add-manual-saved="">
      <p className="flex items-center gap-2 text-[14px] text-success-800 dark:text-success-200">
        <Check aria-hidden className="h-4 w-4 shrink-0" strokeWidth={2.2} />
        <span>
          <span className="font-semibold">{vendorName}</span> added to {categoryLabel}.
        </span>
      </p>
      {/* ⚠ THE PRICE INPUT THAT WAS HERE IS GONE (2026-09-20). The sheet
          above now carries Price and Payment Plan, so a second input here
          would be a second writer of `total_cost_php`. What remains is the one
          thing that only makes sense AFTER the supplier exists: their invite. */}
      {paid && paid.length > 0 ? (
        <p data-add-manual-paid-logged="" className="text-[13px] text-ink/75">
          Logged as already paid:{' '}
          {paid.map((p, i) => (
            <span key={p.seq}>
              {i > 0 ? ' · ' : ''}
              <span className="font-medium text-ink">{p.label}</span> {formatPhp(p.amountPhp)}
              {p.withProof ? ' (with proof)' : ''}
            </span>
          ))}
        </p>
      ) : null}
      {warning ? (
        <p role="alert" className="flex items-start gap-2 text-[12.5px] leading-snug text-warn-800 dark:text-warn-200">
          <AlertCircle aria-hidden className="mt-px h-3.5 w-3.5 shrink-0" strokeWidth={2} />
          <span>{warning}</span>
        </p>
      ) : null}

      {/* The supplier's portal — the same panel [Connect] on their card opens. */}
      <div className="border-t border-ink/10 pt-3">
        <SupplierConnectPanel eventId={eventId} vendorId={eventVendorId} vendorName={vendorName} initial={invite} />
      </div>

      <ActionButton tone="brand" main icon={Check} label="Done" onClick={onDone} className="w-full" />
    </div>
  );
}

// ============================================================================
// MarketplaceAutocomplete — the dropdown that surfaces below the Vendor
// Name input when the host has typed ≥2 chars. Renders 4 states:
//   1. searching                — subtle "Searching…" hint
//   2. no matches               — hidden entirely (the host can keep
//                                  typing and Save as a manual contact)
//   3. matches · serves current — standard row with Pick CTA
//   4. matches · cross-category — same row with amber notice listing
//                                  the vendor's actual service categories
//
// Mobile-friendly: max-h capped + overflow-y-auto so a long list doesn't
// overflow the modal. Click-outside is handled by the parent's onDismiss.
// ============================================================================

function MarketplaceAutocomplete({
  matches,
  searching,
  currentCategoryLabel,
  currentCategory,
  onPick,
  onDismiss,
}: {
  matches: ReadonlyArray<MarketplaceVendorSuggestion>;
  searching: boolean;
  currentCategoryLabel: string;
  currentCategory: string;
  onPick: (vendor: MarketplaceVendorSuggestion) => void;
  onDismiss: () => void;
}) {
  // State 1 — searching with no matches yet. Subtle loading hint.
  if (searching && matches.length === 0) {
    return (
      <div
        role="listbox"
        aria-label="Marketplace supplier matches"
        className="absolute left-0 right-0 top-full z-30 mt-1 rounded-lg border border-ink/15 bg-cream p-3 shadow-lg"
      >
        <p className="flex items-center gap-2 text-xs text-ink/70">
          <span
            aria-hidden
            className="inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-terracotta"
          />
          Searching Setnayan suppliers…
        </p>
      </div>
    );
  }

  // State 2 — empty (not searching, no matches). Per owner directive
  // 2026-05-22 + [[feedback_setnayan_no_dev_text_post_launch]], the
  // empty state is HIDDEN — the host can keep typing and Save as a
  // manual contact. No "no results" message.
  if (matches.length === 0) return null;

  // States 3 + 4 — render rows. Sorted server-side: vendors serving
  // the current category first, then by business_name.
  return (
    <div
      role="listbox"
      aria-label="Marketplace supplier matches"
      className="absolute left-0 right-0 top-full z-30 mt-1 max-h-72 overflow-y-auto rounded-lg border border-ink/15 bg-cream shadow-lg"
    >
      <header className="sticky top-0 flex items-center justify-end border-b border-ink/10 bg-cream px-3 py-2">
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Close suggestions"
          className="text-xs uppercase tracking-[0.06em] text-ink/70 transition-colors hover:text-ink/75"
        >
          Hide
        </button>
      </header>
      <ul className="py-1">
        {matches.map((vendor) => (
          <li key={vendor.vendor_profile_id}>
            <SuggestionRow
              vendor={vendor}
              currentCategoryLabel={currentCategoryLabel}
              currentCategory={currentCategory}
              onPick={onPick}
            />
          </li>
        ))}
      </ul>
    </div>
  );
}

function SuggestionRow({
  vendor,
  currentCategoryLabel,
  currentCategory,
  onPick,
}: {
  vendor: MarketplaceVendorSuggestion;
  currentCategoryLabel: string;
  currentCategory: string;
  onPick: (vendor: MarketplaceVendorSuggestion) => void;
}) {
  const isCrossCategory = !vendor.serves_current_category;
  // ALREADY RESOLVED — do not hand a raw stored-asset value to <Image>.
  // This modal is a client component, so the server-only resolver
  // (displayUrlForStoredAsset) is unreachable here. It has already run
  // upstream: searchMarketplaceVendorsByName presigns every candidate
  // through displayLogoUrl() before the suggestion crosses to the client,
  // so what lands on this field is a browser-fetchable URL, never an
  // `r2://bucket/key` ref.
  //
  // Rebound to a name that says so, because a value that has been resolved
  // must never keep reading as a bare column: that shape is exactly how an
  // r2:// ref reaches an <img> unnoticed, and it fails SILENTLY — no error,
  // no log, the picture simply never appears.
  const logoDisplayUrl = vendor.logo_display_url;
  // Compute a human-readable categories list for the cross-category
  // notice. If the vendor offers no services at all (rare), the notice
  // skips the list and just flags the mismatch.
  const otherCategories = vendor.categories.filter(
    (c) => c !== (currentCategory as VendorCategory),
  );
  const categoriesPretty = otherCategories
    .map((c) => VENDOR_CATEGORY_LABEL[c])
    .filter(Boolean)
    .join(', ');

  return (
    <button
      type="button"
      role="option"
      aria-selected="false"
      onClick={() => onPick(vendor)}
      className="group flex w-full items-start gap-2.5 px-3 py-2.5 text-left transition-colors hover:bg-terracotta/5"
    >
      <VendorLogo logoUrl={logoDisplayUrl} name={vendor.business_name} />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <span className="truncate text-sm text-ink">
            {vendor.business_name}
          </span>
          {vendor.city ? (
            <span className="inline-flex items-center gap-0.5 text-xs text-ink/70">
              <MapPin aria-hidden className="h-2.5 w-2.5" strokeWidth={1.75} />
              {vendor.city}
            </span>
          ) : null}
        </div>
        {isCrossCategory ? (
          <p className="text-xs leading-snug text-warn-800 dark:text-warn-200">
            {categoriesPretty.length > 0 ? (
              <>
                <strong className="font-semibold">{vendor.business_name}</strong>{' '}
                doesn&apos;t list {currentCategoryLabel} as a service —
                they offer{' '}
                <span className="font-medium">{categoriesPretty}</span>. Pick
                them anyway?
              </>
            ) : (
              <>
                <strong className="font-semibold">{vendor.business_name}</strong>{' '}
                hasn&apos;t set up services on Setnayan yet. Pick them
                anyway?
              </>
            )}
          </p>
        ) : (
          <span className="text-xs text-ink/70">
            Pick this supplier for {currentCategoryLabel}
          </span>
        )}
      </div>
    </button>
  );
}

function LinkedVendorConfirmation({
  vendor,
  currentCategoryLabel,
  currentCategory,
  onCancel,
  disabled,
}: {
  vendor: MarketplaceVendorSuggestion;
  currentCategoryLabel: string;
  currentCategory: string;
  onCancel: () => void;
  disabled: boolean;
}) {
  const isCrossCategory = !vendor.serves_current_category;
  // ALREADY RESOLVED — same invariant as SuggestionRow above. `vendor` here
  // is the exact object the host clicked in the autocomplete (handlePick
  // stores the suggestion verbatim), so its logo was presigned server-side
  // by searchMarketplaceVendorsByName before it ever reached the client.
  // Rebound so a resolved value never reads as a bare stored-asset column.
  const logoDisplayUrl = vendor.logo_display_url;
  const otherCategories = vendor.categories.filter(
    (c) => c !== (currentCategory as VendorCategory),
  );
  const categoriesPretty = otherCategories
    .map((c) => VENDOR_CATEGORY_LABEL[c])
    .filter(Boolean)
    .join(', ');

  return (
    <div className="space-y-3 border-t border-ink/10 pt-3" data-add-manual-linked="">
      <div>
        <div className="flex items-start gap-3">
          <VendorLogo logoUrl={logoDisplayUrl} name={vendor.business_name} large />
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <p className="text-base font-semibold text-ink">{vendor.business_name}</p>
            {vendor.city ? (
              <p className="flex items-center gap-0.5 text-xs text-ink/70">
                <MapPin aria-hidden className="h-3 w-3" strokeWidth={1.75} />
                {vendor.city}
              </p>
            ) : null}
            {vendor.categories.length > 0 ? (
              <p className="text-xs text-ink/65">
                Offers{' '}
                <span className="font-medium text-ink/80">
                  {vendor.categories
                    .map((c) => VENDOR_CATEGORY_LABEL[c])
                    .filter(Boolean)
                    .join(', ')}
                </span>
              </p>
            ) : null}
          </div>
          <ActionButton tone="neutral" icon={ArrowLeft} label="Pick different" onClick={onCancel} disabled={disabled} />
        </div>
      </div>
      {isCrossCategory ? (
        <p role="note" className="flex items-start gap-1.5 text-xs leading-snug text-warn-800 dark:text-warn-200">
          <AlertCircle
            aria-hidden
            className="mt-px h-3.5 w-3.5 shrink-0"
            strokeWidth={2}
          />
          <span>
            Heads up — {vendor.business_name} doesn&apos;t list{' '}
            {currentCategoryLabel} as a service.{' '}
            {categoriesPretty.length > 0 ? (
              <>
                They cover {categoriesPretty}. Add to plan anyway and message
                them to confirm.
              </>
            ) : (
              <>Add to plan anyway and message them to confirm.</>
            )}
          </span>
        </p>
      ) : (
        <p className="text-xs text-ink/65">
          Adding to your <span className="font-medium">{currentCategoryLabel}</span>{' '}
          card as a considering pick. You can book or remove them anytime.
        </p>
      )}
    </div>
  );
}

/**
 * 36×36 (small) or 48×48 (large) round avatar for marketplace vendor
 * rows. Renders logo when available, falls back to initials on a
 * terracotta tint when not. Mirrors the avatar shape used elsewhere on
 * the dashboard (ManualVendorAvatarSmall / LockedVendorAvatar).
 */
function VendorLogo({
  logoUrl,
  name,
  large = false,
}: {
  logoUrl: string | null;
  name: string;
  large?: boolean;
}) {
  const size = large ? 48 : 36;
  const initials =
    name
      .split(/\s+/)
      .map((p) => p.charAt(0).toUpperCase())
      .filter((c) => c.length > 0)
      .slice(0, 2)
      .join('') || '?';
  const isOptimizable =
    logoUrl &&
    (logoUrl.startsWith('http://') ||
      logoUrl.startsWith('https://') ||
      logoUrl.startsWith('/'));
  if (isOptimizable) {
    return (
      <span
        className="inline-flex shrink-0 overflow-hidden rounded-full border border-ink/10 bg-cream"
        style={{ width: size, height: size }}
      >
        <Image
          src={logoUrl}
          alt=""
          width={size}
          height={size}
          loading="lazy"
          className="h-full w-full object-cover"
        />
      </span>
    );
  }
  return (
    <span
      aria-hidden
      className={`inline-flex shrink-0 items-center justify-center rounded-full bg-sn-accent/15 font-mono ${
        large ? 'text-sm' : 'text-xs'
      } font-semibold text-sn-accent`}
      style={{ width: size, height: size }}
    >
      {initials}
    </span>
  );
}
