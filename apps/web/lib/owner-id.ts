/**
 * owner-id.ts — 🪪 THE OWNER'S ID: WHICH THREE WE TAKE, AND HOW WE TELL THEM APART. The pure half.
 *
 * Owner, 2 Dec 2026, verbatim:
 *   "so we need an ID of the owner of the business? and they should be the one to open the business?"
 *   "can't their manager open the business?" → yes: a manager may open the shop and upload the papers.
 *   "ID+ Live selfie is too expensive." / "but we still need the ID" → the ID, no selfie.
 *   "National ID, Driver's License and Passport"
 *   "the national ID, Driver's license and passport has a specific look so you can identify if it is not that ID."
 *
 * So: ONE owner's ID is a required paper, filed by the same one upload place as the business papers, and ONLY three
 * kinds are taken. Each has a look AND a number shape of its own, and both have to agree:
 *
 *   · 🇵🇭 NATIONAL ID (PhilSys) — "Republika ng Pilipinas · Philippine Identification Card", issued by the Philippine
 *     Statistics Authority. Its card number (PCN / PhilSys number) is SIXTEEN digits, printed 0000-0000-0000-0000.
 *     It prints no expiry, so none is asked for.
 *   · 🚗 DRIVER'S LICENSE — "Land Transportation Office · Driver's License". The license number is one letter, then
 *     two digits, two digits and six digits: A01-23-456789. It prints an expiry, and it must not have passed.
 *   · 🛂 PASSPORT — "Pasaporte / Passport", issued by the Department of Foreign Affairs (or another country's passport
 *     office). The number is one or two letters then digits (P1234567A, EB1234567). Its machine-readable lines at the
 *     bottom carry CHECK DIGITS (ICAO 9303) over the number, the birth date and the expiry — when the lines are read,
 *     every check digit must add up. It prints an expiry, and it must not have passed.
 *
 * ⛔ Anything else — a UMID, a voter's ID, a postal ID, a company ID — is refused with the plain sentence the owner
 * gave, and is NOT counted as a try. An ID whose number does not have its kind's shape, or whose machine lines do not
 * add up, is kept for a PERSON to check (never auto-approved, never silently accepted).
 *
 * 🔒 The ID is the owner's PERSONAL data. Its read lives only in the sealed `government_id` slot, its file is swept
 * 90 days after the decision (`IDENTITY_DOC_SLOTS`, `lib/vendor-identity-retention-core.ts`), and its number is never
 * written to a log unmasked.
 *
 * PURE: no network, no database, no clock (today is passed in).
 */

/** The three IDs we take — and the words a person reads for each. */
export const OWNER_ID_KINDS = ['philsys', 'drivers_license', 'passport'] as const;
export type OwnerIdKind = (typeof OWNER_ID_KINDS)[number];

export const OWNER_ID_WORD: Record<OwnerIdKind, string> = {
  philsys: 'National ID',
  drivers_license: 'Driver’s License',
  passport: 'Passport',
};

/** The one sentence for any other ID (owner's own list). */
export const ONLY_THESE_IDS = 'Please use a National ID, Driver’s License or Passport.';

/** What the reader says the ID is, before any rule runs. */
export type IdTypeRead = OwnerIdKind | 'other_id' | null;

const ID_TYPE_SET: ReadonlySet<string> = new Set(['philsys', 'drivers_license', 'passport', 'other_id']);

/** Parse the reader's `id_type`. Anything unknown is `other_id` — never one of the three by default. */
export function parseIdType(v: unknown): IdTypeRead {
  if (typeof v !== 'string') return null;
  const s = v.trim().toLowerCase();
  if (!s || s === 'null') return null;
  return (ID_TYPE_SET.has(s) ? s : 'other_id') as IdTypeRead;
}

// ---------------------------------------------------------------------------
// The number shapes
// ---------------------------------------------------------------------------

const digits = (s: string) => s.replace(/\D/g, '');
const compact = (s: string) => s.toUpperCase().replace(/[\s.-]/g, '');

/** PhilSys: sixteen digits, however they are grouped. */
export function isPhilSysNumber(n: string | null | undefined): boolean {
  if (!n) return false;
  if (/[A-Za-z]/.test(n)) return false;
  return digits(n).length === 16;
}

/** LTO: a letter, then 2 + 2 + 6 digits (N01-12-123456). Dashes or spaces optional. */
export function isLtoLicenseNumber(n: string | null | undefined): boolean {
  if (!n) return false;
  return /^[A-Z]\d{10}$/.test(compact(n));
}

/** A passport number: 1–2 letters then 6–8 digits, an optional trailing letter (P1234567A · EB1234567). */
export function isPassportNumber(n: string | null | undefined): boolean {
  if (!n) return false;
  return /^[A-Z]{1,2}\d{6,8}[A-Z]?$/.test(compact(n));
}

export function numberFitsKind(kind: OwnerIdKind, n: string | null | undefined): boolean {
  if (kind === 'philsys') return isPhilSysNumber(n);
  if (kind === 'drivers_license') return isLtoLicenseNumber(n);
  return isPassportNumber(n);
}

// ---------------------------------------------------------------------------
// ICAO 9303 check digits — the passport's machine-readable lines
// ---------------------------------------------------------------------------

function mrzValue(ch: string): number {
  if (ch >= '0' && ch <= '9') return ch.charCodeAt(0) - 48;
  if (ch >= 'A' && ch <= 'Z') return ch.charCodeAt(0) - 55;
  return 0; // '<' and anything else
}

/** The ICAO 9303 check digit of a field (weights 7, 3, 1). */
export function mrzCheckDigit(field: string): number {
  const w = [7, 3, 1];
  let sum = 0;
  for (let i = 0; i < field.length; i++) sum += mrzValue(field[i]!) * w[i % 3]!;
  return sum % 10;
}

export type MrzResult = { ok: true; number: string } | { ok: false; why: string };

/**
 * Check a passport's second machine-readable line (TD3, 44 characters): the number, the birth date and the expiry
 * each carry a check digit. Returns the number as the line holds it, so it can be compared to the printed one.
 */
export function checkPassportMrz(lines: readonly string[] | null | undefined): MrzResult | null {
  if (!lines || lines.length === 0) return null;
  const cleaned = lines.map((l) => l.toUpperCase().replace(/\s/g, '')).filter((l) => l.length >= 30);
  // TD3: line 1 is "P<PHL…names", line 2 starts with the number (which may itself start with P) — the LAST line.
  const line2 = cleaned.length >= 2 ? cleaned[cleaned.length - 1]! : cleaned[0] && !cleaned[0].startsWith('P<') ? cleaned[0] : null;
  if (!line2 || line2.length !== 44) return { ok: false, why: 'its machine lines could not be read in full' };
  const num = line2.slice(0, 9);
  const numCheck = line2[9]!;
  const dob = line2.slice(13, 19);
  const dobCheck = line2[19]!;
  const exp = line2.slice(21, 27);
  const expCheck = line2[27]!;
  if (!/^\d$/.test(numCheck) || mrzCheckDigit(num) !== Number(numCheck)) return { ok: false, why: 'its number does not add up' };
  if (!/^\d$/.test(dobCheck) || mrzCheckDigit(dob) !== Number(dobCheck)) return { ok: false, why: 'its birth date does not add up' };
  if (!/^\d$/.test(expCheck) || mrzCheckDigit(exp) !== Number(expCheck)) return { ok: false, why: 'its end date does not add up' };
  return { ok: true, number: num.replace(/<+$/, '') };
}

// ---------------------------------------------------------------------------
// The one decision
// ---------------------------------------------------------------------------

export type OwnerIdFacts = {
  idType: IdTypeRead;
  idNumber: string | null;
  ownerName: string | null;
  expirationDate: string | null;
  mrz: readonly string[];
};

export type OwnerIdVerdict =
  /** One of the three, the right shape, not expired. */
  | { kind: 'ok'; idKind: OwnerIdKind }
  /** One of the three, but something does not add up — kept for a PERSON, never auto-approved. */
  | { kind: 'person'; idKind: OwnerIdKind; why: string }
  /** Not one of the three — refused, not a try. */
  | { kind: 'not_allowed' }
  /** One of the three, but it has ended — refused, not a try. */
  | { kind: 'expired'; idKind: OwnerIdKind; endedOn: string };

/**
 * Is this the owner's ID we take? `todayManila` is `YYYY-MM-DD`. The NAME is checked elsewhere (it is compared with
 * the owner on the business papers), because the papers can arrive in any order.
 */
export function judgeOwnerId(f: OwnerIdFacts, todayManila: string): OwnerIdVerdict {
  if (f.idType !== 'philsys' && f.idType !== 'drivers_license' && f.idType !== 'passport') return { kind: 'not_allowed' };
  const idKind = f.idType;
  if (f.expirationDate && f.expirationDate < todayManila) return { kind: 'expired', idKind, endedOn: f.expirationDate };
  if (!numberFitsKind(idKind, f.idNumber)) {
    return { kind: 'person', idKind, why: `its number does not look like a ${OWNER_ID_WORD[idKind]} number` };
  }
  if (idKind !== 'philsys' && !f.expirationDate) {
    return { kind: 'person', idKind, why: 'we could not find its end date' };
  }
  if (idKind === 'passport') {
    const m = checkPassportMrz(f.mrz);
    if (m && !m.ok) return { kind: 'person', idKind, why: m.why };
    if (m && m.ok && compact(m.number) !== compact(f.idNumber ?? '')) {
      return { kind: 'person', idKind, why: 'its number does not match its machine lines' };
    }
  }
  return { kind: 'ok', idKind };
}

/** An ID number shown back with all but its last four hidden. */
export function maskIdNumber(n: string | null | undefined): string | null {
  if (!n) return null;
  const c = n.replace(/\s/g, '');
  if (c.length <= 4) return '••••';
  return `•••• ${c.slice(-4)}`;
}
