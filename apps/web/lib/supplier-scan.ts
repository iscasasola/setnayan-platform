/**
 * 🎟 THE SUPPLIER CLAIM SCANNER — the pure half: its modes, its number, its words.
 *
 * Owner rulings (spec corpus DECISION_LOG): 2026-09-25 "SUPPLIERS CLAIM A GUEST'S SERVICE BY SCANNING…" · "SUPPLIER
 * SCAN SHOWS A COUNT ONLY" · "EVERY SUPPLIER SCAN GETS A SHARED SEQUENCE NUMBER" · "NFC = QR IN EVERY SUPPLIER MODE" ·
 * "THE SUPPLIER SCANNER EXPLAINS QR vs NFC ITSELF"; 2026-10-03 "SUPPLIER SCAN … APPROVED" (design of record
 * `prototypes/supplier_scan_2026-10-03_fable.html`); 2026-10-29 "A SUPPLIER'S TOOLS + SCANNER ARE SET ONCE PER
 * SERVICE". The database half is migration 20271320327933 (`supplier_scan_claim`, every permission check).
 *
 * 🔢 COUNT ONLY. Nothing in here takes or returns a guest's name. A coordinator the hosts approved sees the name
 * because the scan action re-reads the guest row under that person's own access (host read parity) — never here.
 *
 * 🧱 MODES ARRIVE ONE SLICE AT A TIME. `SCAN_MODES` lists the five the owner approved; `SCAN_MODES_BUILT` is the ones
 * that really run today. The dropdown offers only the built ones, and the database CHECK accepts only those — so no
 * service can hold a mode nobody can run. 🔒 lib/supplier-scan.test.ts
 */

import type { ShotPhotoReply, ShotPhotoRequest } from '@/lib/supplier-shot-photos';
import { formatCount } from '@/lib/format-number';

/** The five approved modes (DECISION_LOG 2026-10-03 "ALL FIVE MODES", re-confirmed 2026-10-28). */
export type ScanMode = 'once' | 'ordered_received' | 'unlimited' | 'group_session' | 'roaming';

export const SCAN_MODES: readonly { key: ScanMode; label: string; line: string }[] = [
  { key: 'once', label: 'Once', line: 'One claim per guest — a second scan says “Already claimed”.' },
  { key: 'ordered_received', label: 'Ordered → Received', line: 'First scan orders, Ready tells the guest, second scan hands over.' },
  { key: 'unlimited', label: 'Unlimited', line: 'Every scan counts, with a new number each time.' },
  { key: 'group_session', label: 'Group session', line: 'Everyone in the shot shares one number.' },
  { key: 'roaming', label: 'Roaming', line: 'Scan the guests in frame, then shoot.' },
];

/** The modes that RUN today — the dropdown's options, and the database CHECK's list. */
export const SCAN_MODES_BUILT: readonly ScanMode[] = ['once', 'ordered_received', 'unlimited', 'group_session', 'roaming'];

/** The modes whose number belongs to a SHOT (one number, many guests): Group session, and Roaming (slice 4). */
export function isSessionMode(mode: ScanMode): boolean {
  return mode === 'group_session' || mode === 'roaming';
}

export function scanModeLabel(mode: string | null | undefined): string {
  return SCAN_MODES.find((m) => m.key === mode)?.label ?? 'Once';
}

/** The one dropdown on a service: Off, then each built mode (a choice is a dropdown — house rule). */
export const SCANNER_OFF = 'off';
export type ScannerChoice = typeof SCANNER_OFF | ScanMode;

export function scannerChoiceOptions(): { key: ScannerChoice; label: string }[] {
  return [
    { key: SCANNER_OFF, label: 'Off' },
    ...SCAN_MODES.filter((m) => SCAN_MODES_BUILT.includes(m.key)).map((m) => ({ key: m.key, label: m.label })),
  ];
}

/** What a choice saves: OFF keeps the last mode, so switching back on picks up where it was. */
export function scannerChoiceToSetting(
  choice: string,
  current: { enabled: boolean; mode: ScanMode } | null,
): { enabled: boolean; mode: ScanMode } | null {
  if (choice === SCANNER_OFF) return { enabled: false, mode: current?.mode ?? 'once' };
  const mode = SCAN_MODES_BUILT.find((m) => m === choice);
  return mode ? { enabled: true, mode } : null;
}

export function scannerChoiceOf(setting: { enabled: boolean; mode: string } | null | undefined): ScannerChoice {
  if (!setting || !setting.enabled) return SCANNER_OFF;
  return (SCAN_MODES_BUILT.find((m) => m === setting.mode) ?? SCANNER_OFF) as ScannerChoice;
}

/**
 * 🎟 One line of the Scanner widget: a service the shop offers, its scanner choice and its stub line. Drawn by
 * `ServiceScannerPick`, one per service (Shop › Toolkit › Scanner › Open lands on them: `?maker=scanner`).
 * `stubLine` — the supplier's one line on the guest's stub ('' / null = none); absent = not read (no field drawn).
 */
export type ScannerLine = { coverageId: number; label: string; choice: ScannerChoice; stubLine?: string | null };

/** The shop's services (in their own order), each with its saved scanner setting — Off and no line when none is saved. */
export function scannerLinesOf(
  services: readonly { id: number; label: string }[],
  settings: ReadonlyMap<number, { enabled: boolean; mode: string; stubLine?: string | null }>,
): ScannerLine[] {
  return services.map((s) => {
    const set = settings.get(s.id);
    return { coverageId: s.id, label: s.label, choice: scannerChoiceOf(set), stubLine: set?.stubLine ?? null };
  });
}

/** "#0042" — zero-padded to four; past #9999 it simply grows. The SAME string on the supplier's and the guest's screen. */
export function scanNumberLabel(n: number): string {
  return `#${String(Math.max(0, Math.trunc(n))).padStart(4, '0')}`;
}

/**
 * The services that hand out souvenirs: the leaves under the taxonomy tile `souvenir_giveaways`, plus the tile key.
 * Their Once scan writes the couple's own souvenir record (`guest_souvenir_claims`) so the two desks are one record.
 * MIRRORS `public.supplier_scan_is_souvenir` — 🔒 lib/supplier-scan.test.ts holds the two and the taxonomy together.
 */
export const SOUVENIR_SERVICES: readonly string[] = [
  'souvenir_giveaways',
  'souvenirs_giveaways',
  'pasalubong_box',
  'sponsor_token',
  'godchild_token',
  'angpao_betrothal_supplier',
  // T1 (16 Nov 2026): the Gifts, Giveaways & Souvenirs items under the same tile.
  'personalised_items',
  'food_gifts_hampers',
  'gift_apparel_shirts',
  'gift_shoes',
  'gift_home_appliances',
  'gift_gadgets',
  'gift_plants',
  'custom_tissue_napkins',
  'raffle_prizes',
  'loot_bags',
];

// ── The scan's answer ──────────────────────────────────────────────────────────

export type ScanAnswer =
  | { outcome: 'claimed'; number: number; claimed: number; total: number; name?: string | null }
  // Ordered → Received (slice 2): the first scan orders, the second (after Ready) hands over.
  | { outcome: 'ordered'; number: number; name?: string | null }
  | { outcome: 'not_ready'; number: number; name?: string | null }
  | { outcome: 'received'; number: number; claimed: number; total: number; name?: string | null }
  // Unlimited (slice 3): every scan counts, a new number each time.
  | { outcome: 'served'; number: number; served: number; unique: number; name?: string | null }
  // Group session (slice 3): everyone in the shot shares one number; pickups read "k of n".
  | { outcome: 'added'; number: number; guests: number; name?: string | null; mode?: ScanMode }
  | { outcome: 'in_session'; number: number; guests: number; name?: string | null }
  | { outcome: 'picked_up'; number: number; claimed: number; of: number; name?: string | null }
  | { outcome: 'no_session'; mode?: ScanMode }
  | { outcome: 'already'; number: number | null; name?: string | null; mode?: ScanMode }
  | { outcome: 'not_guest' }
  | { outcome: 'unreadable' }
  | { outcome: 'no_signal' }
  // 📶 No signal, and the scan is KEPT on this phone (the daemon's `supplier_scan` queue) — it gets its number when it
  // is sent; "Already claimed" and "Not a guest" come back then, under "Needs a look", never dropped.
  | { outcome: 'kept'; waiting: number }
  // The same guest is already waiting to send for this service on this phone — nothing new is kept.
  | { outcome: 'kept_again' }
  | { outcome: 'refused'; message: string };

export type ScanWords = { tone: 'ok' | 'warn' | 'quiet'; title: string; line: string | null };

/** "142 of 176" — or just "142" when nobody has said they are coming yet (never "of 0"). */
export function claimedOfWords(claimed: number, total: number): string {
  return total > 0 ? `${formatCount(claimed)} of ${formatCount(total)}` : formatCount(claimed);
}

/**
 * The result line under the camera (prototype frame C/C′). Counts only — a `name` is shown only when the scan action
 * read it under the scanner's own access (a coordinator the hosts approved).
 */
export function scanAnswerWords(a: ScanAnswer): ScanWords {
  switch (a.outcome) {
    case 'claimed':
      return {
        tone: 'ok',
        title: `✓ ${scanNumberLabel(a.number)} · Claimed ${claimedOfWords(a.claimed, a.total)}`,
        line: a.name ?? null,
      };
    case 'ordered':
      return { tone: 'ok', title: `✓ Ordered · ${scanNumberLabel(a.number)}`, line: a.name ?? 'Tap Ready on the number when it’s done — the guest is told.' };
    case 'not_ready':
      return { tone: 'warn', title: `Not ready yet · ${scanNumberLabel(a.number)}`, line: a.name ?? 'Tap Ready on the number first, then scan again to hand it over.' };
    case 'received':
      return {
        tone: 'ok',
        title: `✓ Received · ${scanNumberLabel(a.number)}`,
        line: a.name ?? `Received ${claimedOfWords(a.claimed, a.total)}`,
      };
    case 'served':
      return {
        tone: 'ok',
        title: `✓ ${scanNumberLabel(a.number)} · Served ${formatCount(a.served)}`,
        line: a.name ?? `${formatCount(a.unique)} ${a.unique === 1 ? 'guest' : 'guests'} so far`,
      };
    case 'added':
      // Roaming (slice 4): no station — scan the guests in frame, then shoot (prototype C′ "#0231 · 2 guests · shoot").
      return a.mode === 'roaming'
        ? { tone: 'ok', title: `${scanNumberLabel(a.number)} · ${formatCount(a.guests)} ${a.guests === 1 ? 'guest' : 'guests'} · shoot`, line: a.name ?? 'Scan everyone in frame, then take the photo.' }
        : { tone: 'ok', title: `${scanNumberLabel(a.number)} · ${formatCount(a.guests)} ${a.guests === 1 ? 'guest' : 'guests'}`, line: a.name ?? 'Scan everyone in the shot, then Done.' };
    case 'in_session':
      return { tone: 'quiet', title: `Already in ${scanNumberLabel(a.number)} · ${formatCount(a.guests)} ${a.guests === 1 ? 'guest' : 'guests'}`, line: a.name ?? null };
    case 'picked_up':
      return { tone: 'ok', title: `✓ ${scanNumberLabel(a.number)} · ${formatCount(a.claimed)} of ${formatCount(a.of)} claimed`, line: a.name ?? null };
    case 'no_session':
      return { tone: 'quiet', title: 'No shot open', line: `${a.mode === 'roaming' ? 'Tap Start scanning' : 'Tap New shot'} before the photo, or wait until their number is Ready.` };
    case 'already':
      return {
        tone: 'warn',
        title: a.number != null ? `Already ${a.mode === 'ordered_received' ? 'received' : 'claimed'} · ${scanNumberLabel(a.number)}` : 'Already claimed',
        line: a.name ?? (a.number == null ? 'Handed out at the couple’s own desk.' : null),
      };
    case 'not_guest':
      return { tone: 'warn', title: 'Not a guest of this event', line: 'Nothing was recorded.' };
    case 'unreadable':
      return { tone: 'quiet', title: 'That code isn’t a guest’s invitation', line: 'Scan the QR on their invitation or pass.' };
    case 'no_signal':
      return { tone: 'warn', title: 'No signal', line: 'Nothing was recorded. Scan them again when the signal is back.' };
    case 'kept':
      return {
        tone: 'ok',
        title: '✓ Saved on this phone',
        line: `No signal · their number comes when you’re back online${a.waiting > 1 ? ` · ${formatCount(a.waiting)} waiting` : ''}`,
      };
    case 'kept_again':
      return { tone: 'warn', title: 'Already saved on this phone', line: 'They’re waiting to send for this service — nothing new was saved.' };
    case 'refused':
      return { tone: 'warn', title: 'Not recorded', line: a.message };
  }
}

/** The database's refusals, said as sentences (the scan action's only translation). */
export function scanRefusalWords(code: string): string {
  if (/session_open/.test(code)) return 'That shot is still open — tap Done first, then Ready.';
  if (/bad_prints/.test(code)) return 'Prints must be between 1 and 99.';
  if (/scanner_off/.test(code)) return 'This service’s scanner is off. Switch it on under Shop › Services.';
  if (/not_your_booking/.test(code)) return 'You aren’t booked for this service at this event.';
  return 'Something stopped the scan. Try again.';
}

// ── 🔎 FIND BY NAME (fault B2; owner 9 Dec 2026 "Yes, add it", "First name + last initial", "No, name search only") ──
// A guest whose QR will not read is found by name and claimed through the SAME claim op (via 'manual'). The database
// half is `supplier_scan_find` (migration 20271383235140): the claim's own checks, this event's guests only, guest id +
// first name + last INITIAL. A coordinator the hosts approved reads the full name, because the action re-reads the
// rows under that person's own access — exactly as the scan's name line does.

/**
 * The ONE read of a guest row the scanner makes, under the scanner's OWN access (host read parity — a coordinator the
 * hosts approved reads these; a plain supplier reads nothing): the name for the answer line and Find by name, and the
 * id to match a found row. Deliberately narrow — a confirmation, never a guest card (no contact, no role, no table).
 */
export const SCAN_NAME_COLUMNS = 'guest_id, first_name, last_name';

/** At least this many characters before a search is sent (the database refuses fewer). */
export const FIND_MIN_CHARS = 2;

/** One guest the search found: the id to claim with, and the name this person may see. */
export type FoundGuest = { guestId: string; name: string };

/** A search's answer. `ok: false` is a FAILED search — never drawn as "no guests". */
export type FindGuestsResult = { ok: true; guests: FoundGuest[] } | { ok: false; error: string };

/** The plain supplier's name rule: "Ana R." (owner 9 Dec 2026) — the first name alone when there is no initial. */
export function firstNameAndInitial(first: string, initial: string | null): string {
  const f = first.trim();
  const i = (initial ?? '').trim();
  return i ? `${f} ${i}.` : f;
}

/** Outcomes whose answer line can carry a name. */
const NAMED_OUTCOMES = new Set(['claimed', 'ordered', 'not_ready', 'received', 'served', 'added', 'in_session', 'picked_up', 'already']);

/**
 * A pick by name already showed the guest's name on this person's own screen ("Ana R."): the answer line keeps it
 * when the claim itself returned none (the first-name lookup is keyed by the QR token, which a pick never has).
 */
export function withPickedName(a: ScanAnswer, picked: string | null): ScanAnswer {
  if (!picked || !NAMED_OUTCOMES.has(a.outcome)) return a;
  if ('name' in a && a.name) return a;
  return { ...a, name: picked } as ScanAnswer;
}

/** Why a search could not run, in the scanner's words. */
export function findRefusalWords(code: string): string {
  if (/short_query/.test(code)) return `Type at least ${FIND_MIN_CHARS} letters of their first name.`;
  if (/scanner_off|not_your_booking/.test(code)) return scanRefusalWords(code);
  return 'Couldn’t search just now. Try again.';
}

/** The count under the scanner: "Claimed 142 of 176", or "Ordered 12 · Ready 3 · Received 20 of 176" (slice 2). */
export function tallyWords(
  mode: ScanMode,
  t: { claimed: number; total: number; ordered?: number; ready?: number; served?: number; unique?: number; sessions?: number; photos?: { sent: number; seen: number } | null },
): string {
  if (mode === 'unlimited') return `Served ${formatCount(t.served ?? 0)} · ${formatCount(t.unique ?? 0)} ${t.unique === 1 ? 'guest' : 'guests'}`;
  if (isSessionMode(mode)) {
    // 📸 The shop takes photos here (the Photobooth tool is open for it): what reached the guests, and what they opened.
    if (t.photos) return `Shots ${formatCount(t.sessions ?? 0)} · Sent ${formatCount(t.photos.sent)} · Seen ${formatCount(t.photos.seen)}`;
    return `Shots ${formatCount(t.sessions ?? 0)} · Ready ${formatCount(t.ready ?? 0)} · Claimed ${formatCount(t.claimed)}`;
  }
  if (mode === 'ordered_received') {
    return `Ordered ${formatCount(t.ordered ?? 0)} · Ready ${formatCount(t.ready ?? 0)} · Received ${claimedOfWords(t.claimed, t.total)}`;
  }
  return `Claimed ${claimedOfWords(t.claimed, t.total)}`;
}

/** One number on "Your numbers" (prototype frame F) — counts only. */
export type ScanNumberRow = {
  number: number;
  guests: number;
  ordered: number;
  ready: number;
  received: number;
  firstAt: string;
  readyAt: string | null;
  receivedAt: string | null;
  /** A shot's prints (Group session) — null for a one-guest number. */
  prints: number | null;
  /** The shot is still open (being scanned into) — Ready waits for Done. */
  open: boolean;
};

export type NumberState = 'ordered' | 'ready' | 'received' | 'part';

/** A number's state: all ordered · all ready · all received · or a mix (a shared number part-collected). */
export function numberState(r: Pick<ScanNumberRow, 'guests' | 'ordered' | 'ready' | 'received'>): NumberState {
  if (r.received === r.guests) return 'received';
  if (r.ready === r.guests) return 'ready';
  if (r.ordered === r.guests) return 'ordered';
  return 'part';
}

export function numberStateWords(r: Pick<ScanNumberRow, 'guests' | 'ordered' | 'ready' | 'received'> & { open?: boolean }): string {
  if (r.open) return 'Open · scanning the shot';
  switch (numberState(r)) {
    case 'received':
      return 'Received';
    case 'ready':
      return 'Ready · waiting';
    case 'ordered':
      return 'Ordered';
    case 'part':
      return `${formatCount(r.received)} of ${formatCount(r.guests)} received`;
  }
}

/** The guest's own card line for a number in Ordered → Received (null for a claim that is simply done). */
export function guestNumberStateWords(state: 'ordered' | 'ready' | 'received' | null | undefined): string | null {
  if (state === 'ordered') return 'Being prepared';
  if (state === 'ready') return 'Ready — claim it now';
  return null;
}

// ── QR vs NFC, said by the screen itself (DECISION_LOG 2026-09-25 "THE SUPPLIER SCANNER EXPLAINS QR vs NFC ITSELF") ──

export type NfcPlace = 'reads' | 'iphone-browser' | 'none';

/** Where this phone stands on NFC: it reads (the app, or Chrome on Android), it is an iPhone browser, or it cannot. */
export function nfcPlace(env: { nfcSupported: boolean; isIos: boolean }): NfcPlace {
  if (env.nfcSupported) return 'reads';
  return env.isIos ? 'iphone-browser' : 'none';
}

/** One line on the scan screen — only what works on THIS phone. */
export function nfcLine(place: NfcPlace): string {
  switch (place) {
    case 'reads':
      return 'NFC is on — a guest can tap their tag instead of showing the QR.';
    case 'iphone-browser':
      return 'iPhone browsers can’t read NFC tags. Use the QR camera here, or tap tags in the Setnayan app.';
    case 'none':
      return 'This browser can’t read NFC tags. Use the QR camera, or tap tags in the Setnayan app or Chrome on Android.';
  }
}

/** The ⓘ behind it: the device table, in words. */
export const NFC_DEVICE_TABLE =
  'A guest’s NFC tag holds the same link as their QR, so a tap and a scan count the same. ' +
  'Reads tags: the Setnayan app on iPhone and Android, and Chrome on Android. ' +
  'Cannot: Safari or Chrome on an iPhone, and computers. On those, use the QR camera.';

// ── ✍ The supplier's one line on the guest's stub (owner 2026-12-08: "add the supplier's one line under the service name") ──

/**
 * The most characters the supplier's one line may hold: what fits on ONE line of the slim stub at 320 px wide.
 * MEASURED (lab `/dev/supplier-lab?s=scan-guest&stubs=book`, 320 px, Chromium, the web font loaded): the stub's text
 * column is 128 px; at the line's 12 px Hanken (`text-sn-sm`) ordinary sentence text — English and Taglish samples —
 * fits 23 characters (all capitals fit 19; past what fits, the line ends in "…", never a second line). The SAME cap is the database CHECK on `supplier_scan_settings.stub_line`
 * (migration 20271381536499) and the supplier's field counter. Counted in characters (code points), as Postgres's
 * `char_length` counts them. 🔒 lib/supplier-scan-stub-line.test.ts
 */
export const STUB_LINE_MAX = 23;

/** The supplier's line as the stub shows it and the database keeps it: one line (inner whitespace folded), trimmed;
 *  empty → null (no line). */
export function stubLineOf(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const line = raw.replace(/\s+/g, ' ').trim();
  return line ? line : null;
}

/** How long a line is, as the database CHECK counts it (`char_length`: code points, not UTF-16 units). */
export function stubLineLength(line: string): number {
  return [...line].length;
}

export type StubLineSaveResult = { ok: true; line: string | null } | { ok: false; error: string };

export const STUB_LINE_TOO_LONG = `Keep it to ${STUB_LINE_MAX} characters — it shows on one line of the guest’s stub.`;
export const STUB_LINE_NOT_YOURS = 'Couldn’t save — only the shop’s owner or an admin can change a service’s stub.';

/** The table write the save needs — the caller's OWN session client (its RLS is the owner/team check). */
export type StubLineWriter = {
  from: (table: 'supplier_scan_settings') => {
    update: (values: { stub_line: string | null; updated_by_user_id: string }) => {
      eq: (column: 'coverage_id', value: number) => {
        select: (columns: 'coverage_id') => PromiseLike<{ data: unknown[] | null; error: { message?: string; code?: string } | null }>;
      };
    };
  };
};

/**
 * ✍ Save a service's one line — under the CALLER'S OWN session, exactly as the scanner's own save: the shop's RLS on
 * `supplier_scan_settings` (owner + admin team members, `current_vendor_profile_ids()`) admits only the shop that owns
 * the service. An UPDATE, never an insert: the line belongs to a scanner the shop has set; a row the caller may not
 * touch (another shop's) updates nothing, and nothing is said to have saved. Empty saves NULL (the line is cleared).
 * The length is checked here AND by the database CHECK — the same cap.
 */
export async function saveStubLine(
  db: StubLineWriter,
  userId: string,
  coverageId: number,
  raw: unknown,
  /** Told the database's own error, when there is one (the action logs it). */
  log?: (error: unknown) => void,
): Promise<StubLineSaveResult> {
  if (!Number.isSafeInteger(coverageId) || coverageId <= 0) return { ok: false, error: 'That service could not be found.' };
  if (raw !== null && typeof raw !== 'string') return { ok: false, error: 'That line could not be read.' };
  const line = stubLineOf(raw);
  if (line && stubLineLength(line) > STUB_LINE_MAX) return { ok: false, error: STUB_LINE_TOO_LONG };
  const { data, error } = await db
    .from('supplier_scan_settings')
    .update({ stub_line: line, updated_by_user_id: userId })
    .eq('coverage_id', coverageId)
    .select('coverage_id');
  if (error) {
    log?.(error);
    return { ok: false, error: error.code === '23514' ? STUB_LINE_TOO_LONG : STUB_LINE_NOT_YOURS };
  }
  if (!data || data.length === 0) return { ok: false, error: STUB_LINE_NOT_YOURS };
  return { ok: true, line };
}

// ── The one server action's shape (`app/_actions/supplier-scan-actions.ts` — one export, many ops) ─────────────────

export type ScannerSaveResult = { ok: true; choice: ScannerChoice } | { ok: false; error: string };

export type SupplierScanRequest =
  | { op: 'set_scanner'; coverageId: number; choice: string }
  // ✍ The supplier's one line on the guest's stub, per service (owner 2026-12-08). '' clears it.
  | { op: 'set_stub_line'; coverageId: number; line: string }
  | { op: 'ready'; eventId: string; coverageId: number; number: number }
  | { op: 'numbers'; eventId: string; coverageId: number }
  | { op: 'session_open'; eventId: string; coverageId: number }
  // Slice 5 — the guest's optional review of a SHOP after "received" (their pass decides who they are, never this
  // request). It writes through the ONE guest-review writer (`submitGuestReview`, owner 2026-11-06); stars null = "Not now".
  | { op: 'guest_review'; eventId: string; vendorProfileId: string; stars: number | null; line: string | null; shownAs: 'name' | 'initials' }
  // 📸 `photos` = photos this phone took for the shot: a shot with a photo is closed, never cancelled (its number is kept).
  | { op: 'session_done'; eventId: string; coverageId: number; prints: number | null; photos?: number }
  | ShotPhotoRequest
  // 'manual' = Find by name (B2, 9 Dec 2026): `raw` is the picked guest's id from op 'find', never a QR token.
  | { op: 'claim'; eventId: string; coverageId: number; raw: string; via: 'qr' | 'nfc' | 'manual' }
  | { op: 'find'; eventId: string; coverageId: number; query: string }
  | { op: 'admin_remove'; eventId: string; kind: 'scan' | 'souvenir'; claimId: string };

export type SupplierScanReply =
  | ShotPhotoReply
  | { op: 'set_scanner'; result: ScannerSaveResult }
  | { op: 'set_stub_line'; result: StubLineSaveResult }
  | { op: 'ready'; result: { ok: true; told: number } | { ok: false; error: string } }
  | { op: 'numbers'; result: ScanNumberRow[] | null }
  | { op: 'session_open'; result: { ok: true; number: number; guests: number } | { ok: false; error: string } }
  | { op: 'guest_review'; result: { ok: true; saved: boolean } | { ok: false; error: string } }
  | {
      op: 'session_done';
      result:
        | { ok: true; outcome: 'done'; number: number; guests: number; prints: number }
        | { ok: true; outcome: 'cancelled'; number: number }
        | { ok: true; outcome: 'none_open' }
        | { ok: false; error: string };
    }
  | { op: 'claim'; result: ScanAnswer }
  | { op: 'find'; result: FindGuestsResult }
  | { op: 'admin_remove'; result: { ok: boolean; error?: string } };

/** A shot's prints: one per guest by default, the operator's –/+ kept within 1–99. */
export function clampPrints(n: number): number {
  return Math.min(99, Math.max(1, Math.round(Number.isFinite(n) ? n : 1)));
}

// ── Slice 5 — the guest's optional review after "received" (DECISION_LOG 2026-09-25) ──────────────────────────────

/** The rating dropdown (a set of choices is a dropdown — house rule): five stars down to one, each said in words. */
export const REVIEW_STAR_OPTIONS: readonly { key: string; label: string }[] = [
  { key: '5', label: '★★★★★ Loved it' },
  { key: '4', label: '★★★★ Really good' },
  { key: '3', label: '★★★ Okay' },
  { key: '2', label: '★★ Not great' },
  { key: '1', label: '★ Poor' },
];

/** The same ceiling as the one guest-review store (`GUEST_REVIEW_LINE_MAX`, its table CHECK). */
export const REVIEW_LINE_MAX = 140;

/** The card's question: "How was the Photo booth?" */
export function reviewAskWords(service: string): string {
  return `How was the ${service}?`;
}

/** One proof that a guest got something from a shop: a scanner claim RECEIVED, or a souvenir that shop's scanner handed over. */
export type ReviewAskProof = {
  vendor_profile_id: string | null;
  coverage_id: number | string | null;
  claimed_at: string;
};

/**
 * ⭐ Which shops to ask a guest about, and which service names each question — the pure half of `readGuestReviewAsks`.
 * A proof counts only when it names a shop (a souvenir from the couple's own desk names none, and proves presence for
 * nobody's scanner — the same rule `vendor_guest_review_submit` applies). One ask per shop: its EARLIEST proof names
 * the service. A shop the guest already reviewed or answered "Not now" to is never asked again.
 * Returns shop → coverage id (or null when the proof carries no service).
 */
export function openReviewAsks(proofs: readonly ReviewAskProof[], answered: ReadonlySet<string>): Map<string, string | null> {
  const open = new Map<string, string | null>();
  const ordered = [...proofs].sort((a, b) => a.claimed_at.localeCompare(b.claimed_at));
  for (const p of ordered) {
    const vp = p.vendor_profile_id;
    if (!vp || answered.has(vp) || open.has(vp)) continue;
    open.set(vp, p.coverage_id == null ? null : String(p.coverage_id));
  }
  return open;
}
