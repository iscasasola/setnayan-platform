/**
 * auto-verify.ts — CLEAN PAPERS VERIFY THE SHOP ON SUBMIT. The pure decision.
 *
 * Owner ruling (DECISION_LOG "CLEAN PAPERS VERIFY THE SHOP ON SUBMIT"): *"by the
 * time they save it, they can be verified right there."* Supersedes "the read is
 * admin-only and never verifies" — for CLEAN papers only. Anything in doubt goes
 * to a person, exactly as before.
 *
 * ── THE ONE RULE ABOVE THE SIX ──────────────────────────────────────────────
 * The machine NEVER REFUSES anybody. Its two answers are `verify` and
 * `to_admin` ("Waiting for Setnayan"). There is no third. A check that cannot
 * be run — a model down, a registry unreachable, a duplicate lookup that
 * errored — is a check that did NOT pass, so it goes to a person.
 *
 * ── THE SIX CHECKS (named as the approved design names them) ────────────────
 *   1. All three papers read — DTI or SEC · BIR 2303 · the city's permit, each
 *      identified as the paper its box asks for, every needed line present and
 *      nothing listed as unreadable — and each RECOGNISED (`lib/paper-recognised.ts`,
 *      W1-B34): no test marker, issued by the government body for its type.
 *   2. The name agrees across them — after folding case, punctuation, spacing,
 *      "&"/"and" and legal suffixes, an EXACT match. "Similar" (one letter off)
 *      is a different business until a person says otherwise.
 *   3. Nothing expired — no printed expiry is past (Manila date), and the
 *      Mayor's Permit is valid for THIS year. No printed expiry passes (a BIR
 *      2303 has none).
 *   4. The DTI/SEC QR is official and carries the same number — an https link
 *      on the registry's own host (strict host match) whose URL holds the
 *      number printed on the paper. Without this, a real QR copied onto a fake
 *      paper would pass. When the live registry page was read and names the
 *      same name and number, that is recorded as the stronger proof; when it
 *      was read and says otherwise, the check fails.
 *   5. The number and TIN are on no other shop — and the TIN is 9–12 digits,
 *      the same TIN wherever it is printed.
 *   6. The reader was confident — every line marked `confident`.
 *
 * PURE. No network, no database, no clock (`todayManila` is passed in).
 */

import {
  OFFICIAL_QR_HOSTS,
  hostIsUnder,
  type ModelPaperRead,
  type ReadableSlotKey,
} from '@/lib/verification-paper-read';
import type { LivePageResult } from '@/lib/qr-live-check';
import { lastYearsPermitTaken, permitEndedOn } from '@/lib/papers-due';
import { notRecognisedBecause } from '@/lib/paper-recognised';

export type PaperEvidence = {
  slotKey: ReadableSlotKey;
  /** What the reader saw, or null when the words could not be read. */
  model: ModelPaperRead | null;
  /** Every QR found on the paper (every page of a PDF). */
  qrTexts: readonly string[];
  /** Set when the file itself was refused (type, size, damaged). */
  fileProblem: string | null;
  /**
   * TRUE when, after three unreadable tries, the supplier TYPED this paper's
   * details (owner ruling "ONE PAPER AT A TIME, UP TO THREE TRIES EACH").
   * Typed values are never evidence: a manual slot always goes to a person.
   */
  manual?: boolean;
  /** Sent while the reader was away: nobody read it, a person does. */
  notRead?: boolean;
  /** The Manila day the shop sent it — asked of the Mayor's Permit only (`permitEndedOn`). Unset = today. */
  sentOn?: string | null;
};

export type AutoVerifyInput = {
  papers: readonly PaperEvidence[];
  /** The live registry page for the DTI/SEC QR, when one was opened. */
  livePage: LivePageResult | null;
  /** null = the lookup could not be run → not a pass. */
  duplicates: { registrationNumber: boolean | null; tin: boolean | null };
  /** `YYYY-MM-DD`, Asia/Manila. */
  todayManila: string;
};

export type CheckKey =
  | 'papers_read'
  | 'name_agrees'
  | 'nothing_expired'
  | 'qr_official'
  | 'not_on_another_shop'
  | 'reader_confident'
  | 'bir_matches_permit'
  | 'owner_id';

export type AutoCheck = {
  key: CheckKey;
  label: string;
  pass: boolean;
  /** One plain sentence: what was found (pass) or the exact reason (fail). */
  detail: string;
};

export type AutoVerifyDecision = {
  decision: 'verify' | 'to_admin';
  checks: AutoCheck[];
  /** The first failing check's detail, or the pass sentence. */
  reason: string;
};

export const CHECK_LABELS: Record<CheckKey, string> = {
  papers_read: 'All three business papers read',
  name_agrees: 'The name agrees across them',
  nothing_expired: 'Nothing expired',
  qr_official: 'The DTI/SEC QR is official and carries the same number',
  not_on_another_shop: 'The number and TIN are on no other shop',
  reader_confident: 'The reader was confident',
  bir_matches_permit: 'The BIR 2303 and the permit match',
  owner_id: 'The owner’s ID is the owner on the papers',
};

const PAPER_NAME: Record<ReadableSlotKey, string> = {
  dti_certificate: 'DTI or SEC certificate',
  bir_2303: 'BIR 2303',
  mayors_permit: "Mayor's Permit",
  government_id: 'owner’s ID',
};

const FITS: Record<ReadableSlotKey, ReadonlySet<string>> = {
  dti_certificate: new Set(['dti', 'sec']),
  bir_2303: new Set(['bir']),
  mayors_permit: new Set(['lgu']),
  government_id: new Set(['id']),
};

/** The three BUSINESS papers checks 1–7 read. The owner's ID has its own check (8). */
const SLOTS: readonly ReadableSlotKey[] = ['dti_certificate', 'bir_2303', 'mayors_permit'];

// ---------------------------------------------------------------------------
// Names
// ---------------------------------------------------------------------------

/** Legal-form words that do not make two names different businesses. */
const LEGAL_SUFFIXES: ReadonlySet<string> = new Set([
  'inc',
  'incorporated',
  'corp',
  'corporation',
  'co',
  'company',
  'enterprise',
  'enterprises',
  'opc',
]);

/**
 * Fold a business name for comparison: case, accents, punctuation, spacing,
 * "&" = "and", and the legal-form words at the END ("INC.", "CORP.", "CO.",
 * "ENTERPRISE(S)"). Only trailing ones: "Co Ling Catering" keeps its "Co".
 */
export function foldBusinessName(name: string): string {
  const words = name
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean);
  while (words.length > 1 && LEGAL_SUFFIXES.has(words[words.length - 1]!)) words.pop();
  return words.join(' ');
}

/** Name-suffix words that never make two people different (generation marks). */
const PERSON_SUFFIXES: ReadonlySet<string> = new Set(['jr', 'sr', 'ii', 'iii', 'iv', 'v']);

/**
 * 🧑 ONE PERSON, TWO PRINTINGS (owner walk 2 Dec 2026: a real DTI + BIR 2303 pair read as "a different shop name").
 * A BIR 2303 prints an individual taxpayer SURNAME FIRST ("CASASOLA, INDALECIO S. II"); a DTI certificate prints the
 * owner first-name first ("INDALECIO SACDALAN CASASOLA II"). Compared letter by letter they are strangers. This says
 * whether two printed PERSONAL names are the same person: the order of the words does not matter, a generation mark
 * (Jr, II…) does not matter, and a one-letter initial matches a full word starting with it ("S" = "SACDALAN") — but
 * every FULL word of the shorter name must appear in the longer, and at least two full words must agree (a shared
 * first name alone is never a match). For PERSONAL names only — a business name still needs the exact fold.
 */
export function samePerson(a: string, b: string): boolean {
  const words = (n: string) => foldBusinessName(n).split(' ').filter((w) => w && !PERSON_SUFFIXES.has(w));
  const [x, y] = [words(a), words(b)];
  if (x.length === 0 || y.length === 0) return false;
  // Either name may hold the initial the other spells out ("JUAN P." / "JUAN PEDRO"): try both ways round.
  return fitsInto(x, y) || fitsInto(y, x);
}

/** Every word of `short` is in `long` — a full word exactly, an initial as a first letter — with ≥ 2 full words agreeing. */
function fitsInto(short: readonly string[], long: readonly string[]): boolean {
  if (short.length > long.length) return false;
  const longFull = long.filter((w) => w.length > 1);
  const used = new Set<number>();
  let fullAgree = 0;
  for (const w of short) {
    if (w.length > 1) {
      const at = long.findIndex((l, i) => !used.has(i) && l === w);
      if (at < 0) return false;
      used.add(at);
      fullAgree++;
    } else {
      const at = long.findIndex((l, i) => !used.has(i) && l.startsWith(w));
      if (at < 0) return false;
      used.add(at);
    }
  }
  return fullAgree >= 2 && longFull.length >= 2;
}

/** 0..1 similarity (Levenshtein), for SHOWING the admin how close — never for passing. */
export function nameSimilarity(a: string, b: string): number {
  const x = foldBusinessName(a);
  const y = foldBusinessName(b);
  if (!x.length && !y.length) return 1;
  const prev = Array.from({ length: y.length + 1 }, (_, j) => j);
  for (let i = 1; i <= x.length; i++) {
    let diag = prev[0]!;
    prev[0] = i;
    for (let j = 1; j <= y.length; j++) {
      const tmp = prev[j]!;
      prev[j] = Math.min(prev[j]! + 1, prev[j - 1]! + 1, diag + (x[i - 1] === y[j - 1] ? 0 : 1));
      diag = tmp;
    }
  }
  return 1 - prev[y.length]! / Math.max(x.length, y.length);
}

function namesOn(m: ModelPaperRead): string[] {
  return [m.accountName, m.ownerName].filter((n): n is string => Boolean(n && n.trim()));
}

// ---------------------------------------------------------------------------
// Numbers
// ---------------------------------------------------------------------------

export function digitsOnly(s: string): string {
  return s.replace(/\D+/g, '');
}

/**
 * The TIN, if it is one: digits after stripping dashes and spaces — the 9-digit
 * base, alone or with its 3- or 5-digit branch code (123-456-789-00001). Any
 * other length or character (a letter, a slash) and it is not a TIN we accept.
 */
export function tinDigits(raw: string | null): string | null {
  if (!raw) return null;
  const stripped = raw.replace(/[\s-]+/g, '');
  if (!/^(\d{9}|\d{12}|\d{14})$/.test(stripped)) return null;
  return stripped;
}

/** "Brgy.", "Bgy" and "Barangay" are one word; "City of Pasig" is "Pasig City" is "Pasig". */
export function foldPlace(s: string | null): string {
  if (!s) return '';
  return s
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\b(brgy|bgy|barangay)\b\.?/g, ' ')
    .replace(/\bcity of\b/g, ' ')
    .replace(/\b(city|municipality|municipality of)\b/g, ' ')
    .replace(/\bsto\b\.?/g, 'santo')
    .replace(/\bsta\b\.?/g, 'santa')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/**
 * A TIN split into its base (first 9 digits) and its branch code (the rest,
 * as a number — "000", "00000" and none are all the head office, 0). Owner
 * 2026-11-14: the same base with a DIFFERENT branch code is a different branch,
 * not a duplicate shop.
 */
export function tinParts(raw: string | null): { base: string; branch: number } | null {
  const d = tinDigits(raw);
  if (!d) return null;
  const rest = d.slice(9);
  return { base: d.slice(0, 9), branch: rest ? Number(rest) : 0 };
}

/** For logs: only the last three digits survive. */
export function maskTin(raw: string | null): string | null {
  if (!raw) return null;
  const d = digitsOnly(raw);
  if (d.length < 4) return '•••';
  return `${'•'.repeat(d.length - 3)}${d.slice(-3)}`;
}

/** The paper's number folded to letters+digits, for finding it inside a URL. */
function foldNumber(s: string): string {
  return s.replace(/[^0-9a-z]/gi, '').toLowerCase();
}

/** Does the link carry this number? Whole-token on letters+digits, decoded. */
export function urlCarriesNumber(href: string, number: string): boolean {
  const n = foldNumber(number);
  if (n.length < 5) return false;
  let decoded = href;
  try {
    decoded = decodeURIComponent(href);
  } catch {
    decoded = href;
  }
  // Split on anything that is not a letter or digit, so "5512034" does not match "55120340".
  const tokens = decoded.split(/[^0-9a-z]+/i).map((t) => t.toLowerCase());
  return tokens.includes(n);
}

/** The registry host a paper's QR must sit on. */
function officialFor(registry: string): { host: string; label: string } | null {
  if (registry === 'dti') return OFFICIAL_QR_HOSTS.find((o) => o.host === 'dti.gov.ph') ?? null;
  if (registry === 'sec') return OFFICIAL_QR_HOSTS.find((o) => o.host === 'sec.gov.ph') ?? null;
  return null;
}

/** The official https link on this paper for this registry, if any. */
export function officialQrLink(qrTexts: readonly string[], registry: string): URL | null {
  const off = officialFor(registry);
  if (!off) return null;
  for (const t of qrTexts) {
    let u: URL;
    try {
      u = new URL(t);
    } catch {
      continue;
    }
    // 🧾 http OR https: DTI prints its BNRS QR as plain http (owner's real certificate, 2 Dec 2026). The proof is the
    // HOST (whole-label match) and the NUMBER in the link, not the scheme; the live read upgrades to https.
    if ((u.protocol !== 'https:' && u.protocol !== 'http:') || u.username || u.password) continue;
    if (hostIsUnder(u.hostname, off.host)) return u;
  }
  return null;
}

/**
 * A registry status that means the registration stands ("REGISTERED" on the DTI's search page). Anything else read off
 * the page — cancelled, expired, not registered — goes to a person; no status read is "unknown", never a fail. Kept here
 * (not in `qr-live-check.ts`) because this file reaches a browser bundle and that one does not need to.
 */
export function statusIsGood(status: string | null): boolean | null {
  if (!status) return null;
  return /^(registered|active)$/i.test(status.trim());
}

// ---------------------------------------------------------------------------
// The decision
// ---------------------------------------------------------------------------

export function decideAutoVerify(input: AutoVerifyInput): AutoVerifyDecision {
  const bySlot = new Map(input.papers.map((p) => [p.slotKey, p]));
  const checks: AutoCheck[] = [];
  const push = (key: CheckKey, pass: boolean, detail: string) =>
    checks.push({ key, label: CHECK_LABELS[key], pass, detail });

  // ── 1 · All three papers read ────────────────────────────────────────────
  const readProblems: string[] = [];
  for (const slot of SLOTS) {
    const p = bySlot.get(slot);
    const name = PAPER_NAME[slot];
    if (!p) { readProblems.push(`the ${name} is missing`); continue; }
    if (p.manual) { readProblems.push(`the ${name} was typed in by the supplier after three unreadable tries`); continue; }
    if (p.fileProblem) { readProblems.push(`the ${name}: ${p.fileProblem}`); continue; }
    const m = p.model;
    if (!m) { readProblems.push(p.notRead ? `the ${name} was not read automatically` : `the ${name} could not be read`); continue; }
    if (!FITS[slot].has(m.registry)) { readProblems.push(`the paper in the ${name} box is not a ${name}`); continue; }
    if (m.couldNotRead.length > 0) { readProblems.push(`a line on the ${name} could not be made out (${m.couldNotRead.join(', ')})`); continue; }
    if (namesOn(m).length === 0) { readProblems.push(`no name was read on the ${name}`); continue; }
    if (slot !== 'mayors_permit' && !m.registrationNumber) { readProblems.push(`no number was read on the ${name}`); continue; }
    // 🛂 W1-B34: the same rule the supplier's "Recognised" uses — no test marker, every line its type prints, issued
    // by the government body for that type. Anything else goes to a person, with the reason.
    const held = notRecognisedBecause(m);
    if (held) { readProblems.push(`the ${name} is not recognised: ${held}`); continue; }
  }
  /** The papers of `slots` whose words nobody read, said as the reason a check has nothing to go on; null = all read. */
  const notRead = (slots: readonly ReadableSlotKey[]): string | null => {
    const left = slots.filter((s) => !bySlot.get(s)?.model);
    if (left.length === 0) return null;
    const byNobody = left.every((s) => bySlot.get(s)?.notRead);
    if (left.length === slots.length && left.length > 1) return byNobody ? 'nobody has read these papers' : 'these papers were not read';
    const names = left.map((s) => `the ${PAPER_NAME[s]}`);
    const list = names.length < 2 ? names[0]! : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
    return byNobody ? `nobody has read ${list}` : `${list} ${left.length === 1 ? 'was' : 'were'} not read`;
  };
  const dti = bySlot.get('dti_certificate')?.model ?? null;
  const bir = bySlot.get('bir_2303')?.model ?? null;
  const permit = bySlot.get('mayors_permit')?.model ?? null;
  push(
    'papers_read',
    readProblems.length === 0,
    readProblems.length === 0
      ? `${dti?.registry === 'sec' ? 'SEC' : 'DTI'} certificate · BIR 2303 · ${permit?.city ? `${permit.city} ` : ''}Mayor's Permit — each read at Submit`
      : `Not read cleanly: ${readProblems.join('; ')}.`,
  );

  // ── 2 · The name agrees across them ──────────────────────────────────────
  {
    const sets = [dti, bir, permit].map((m) => (m ? namesOn(m) : []));
    const folded = sets.map((ns) => new Set(ns.map(foldBusinessName).filter(Boolean)));
    let common: string | null = null;
    if (folded.every((s) => s.size > 0)) {
      for (const cand of folded[0]!) {
        if (folded.every((s) => s.has(cand))) { common = cand; break; }
      }
    }
    // 🧑 A sole proprietor's papers agree on the PERSON when they do not all print the business name: the BIR 2303
    // names the taxpayer (surname first), the DTI certificate the owner (first name first). Every paper must name the
    // same owner (`samePerson`), and every paper that prints a business name must print the DTI/SEC one exactly.
    const dtiOwner = dti?.ownerName ?? null;
    const dtiBusiness = dti?.accountName ? foldBusinessName(dti.accountName) : null;
    const sameOwnerEverywhere =
      !common &&
      dtiOwner !== null &&
      dtiBusiness !== null &&
      [bir, permit].every(
        (m) =>
          m !== null &&
          [m.ownerName, m.accountName].some((n) => n !== null && samePerson(dtiOwner, n)) &&
          (m.accountName === null ||
            foldBusinessName(m.accountName) === dtiBusiness ||
            samePerson(dtiOwner, m.accountName)),
      );
    if (common) {
      const shown = sets[0]!.find((n) => foldBusinessName(n) === common) ?? common;
      push('name_agrees', true, `"${shown}" on all three`);
    } else if (sameOwnerEverywhere) {
      push('name_agrees', true, `"${dti!.accountName}", owned by ${dtiOwner} — the same owner on all three`);
    } else {
      const unread = notRead(SLOTS);
      // Two papers that were read and name two different businesses differ, whatever the third says.
      const [one, two] = sets.filter((s) => s.length > 0);
      const readOnesAgree = !one || !two || one.some((x) => two.some((y) => foldBusinessName(x) === foldBusinessName(y) || samePerson(x, y)));
      // Show the admin the two closest names that are NOT the same.
      const a = (unread ? one?.[0] : sets[0]![0]) ?? null;
      let best: { b: string; sim: number } | null = null;
      for (const other of unread ? [two ?? []] : [sets[1]!, sets[2]!]) {
        for (const b of other) {
          const sim = a ? nameSimilarity(a, b) : 0;
          if (!best || sim < best.sim) best = { b, sim };
        }
      }
      push(
        'name_agrees',
        false,
        unread && readOnesAgree
          ? `Not compared: ${unread}.`
          : a && best
          ? `The names differ: "${a}" and "${best.b}" (${Math.round(best.sim * 100)}% alike — a person decides).`
          : 'A name is missing on at least one paper, so they cannot be compared.',
      );
    }
  }

  // ── 3 · Nothing expired ──────────────────────────────────────────────────
  {
    const today = input.todayManila;
    const bits: string[] = [];
    const problems: string[] = [];
    if (dti?.expirationDate) {
      if (dti.expirationDate < today) problems.push(`the ${dti.registry === 'sec' ? 'SEC' : 'DTI'} certificate ran out on ${dti.expirationDate}`);
      else bits.push(`${dti.registry === 'sec' ? 'SEC' : 'DTI'} valid until ${dti.expirationDate}`);
    }
    const sentOn = bySlot.get('mayors_permit')?.sentOn ?? today;
    const unread = notRead(SLOTS);
    if (!permit) {
      // Said once, below: its date was never read.
    } else if (!permit.expirationDate) {
      problems.push("the Mayor's Permit shows no valid-until date for this year");
    } else if (permitEndedOn(permit.expirationDate, { sentOn, today })) {
      problems.push(`the Mayor's Permit ran out on ${permit.expirationDate}`);
    } else if (lastYearsPermitTaken(permit.expirationDate, { sentOn, today })) {
      bits.push(`permit until ${permit.expirationDate}, last year's, accepted until January 31`);
    } else {
      bits.push(`permit until ${permit.expirationDate}`);
    }
    if (bir?.expirationDate && bir.expirationDate < today) problems.push(`the BIR paper ran out on ${bir.expirationDate}`);
    else bits.push(bir?.expirationDate ? `BIR until ${bir.expirationDate}` : 'BIR 2303 has no expiry date');
    const said = [unread ? `Not checked: ${unread}.` : null, problems.length > 0 ? `Out of date: ${problems.join('; ')}.` : null].filter(Boolean);
    push('nothing_expired', said.length === 0, said.length === 0 ? bits.join(' · ') : said.join(' '));
  }

  // ── 4 · The DTI/SEC QR is official and carries the same number ───────────
  {
    const p = bySlot.get('dti_certificate');
    const reg = dti?.registry ?? 'dti';
    const label = reg === 'sec' ? 'SEC' : 'DTI';
    const link = p && dti ? officialQrLink(p.qrTexts, dti.registry) : null;
    const number = dti?.registrationNumber ?? null;
    const live = input.livePage;
    const unread = notRead(['dti_certificate']);
    if (unread) {
      push('qr_official', false, `Not compared: ${unread}. Check its QR by hand.`);
    } else if (!p || p.qrTexts.length === 0) {
      push('qr_official', false, `No QR could be read on the ${label} certificate — check it by hand.`);
    } else if (!link) {
      push('qr_official', false, `The ${label} QR is not a link on the official ${label} site (${p.qrTexts[0]!.slice(0, 120)}).`);
    } else if (!number) {
      push('qr_official', false, `No ${label} number was read on the paper to compare with the QR.`);
    } else if (live && live.outcome === 'reached' && !live.scriptOnly && (live.numberOnPage === false || live.nameOnPage === false)) {
      push(
        'qr_official',
        false,
        `The ${label} page the QR opens does not show ${live.numberOnPage === false ? `number ${number}` : 'the same name'} — a person checks.`,
      );
    } else if (live && live.outcome === 'reached' && !live.scriptOnly && statusIsGood(live.status) === false) {
      // 🏷 The registry's own page says the name is not (or no longer) registered — cancelled, expired… (2 Dec 2026).
      push('qr_official', false, `The ${label} page the QR opens says the registration is "${live.status}" — a person checks.`);
    } else if (!urlCarriesNumber(link.href, number)) {
      push('qr_official', false, `The official ${label} QR carries a different number from the one printed (${number}) — it may be copied from another paper.`);
    } else {
      const stronger =
        live && live.outcome === 'reached' && live.numberOnPage === true && live.nameOnPage === true
          ? ` · the registry page shows the same name and number${live.status ? ` (${live.status})` : ''}`
          : '';
      push('qr_official', true, `${link.hostname} · number ${number}, same as printed on the paper${stronger}`);
    }
  }

  // ── 5 · The number and TIN are on no other shop (and the TIN is a TIN) ───
  {
    const problems: string[] = [];
    const tin = tinDigits(bir?.registrationNumber ?? null);
    const unread = notRead(['dti_certificate', 'bir_2303']);
    if (unread) problems.push(`not checked: ${unread}`);
    if (!tin) {
      if (bir) problems.push('the TIN on the BIR 2303 is not a 9-digit TIN (with its branch code if printed)');
    } else {
      // The same TIN wherever it is printed (base = first 9 digits; the branch code may differ).
      for (const [m, where] of [[dti, 'DTI/SEC certificate'], [bir, 'BIR 2303'], [permit, "Mayor's Permit"]] as const) {
        if (!m?.tin) continue;
        const other = digitsOnly(m.tin);
        if (other.length < 9 || other.slice(0, 9) !== tin.slice(0, 9)) problems.push(`the TIN on the ${where} is not the BIR 2303's`);
      }
    }
    if (input.duplicates.registrationNumber === null || input.duplicates.tin === null) {
      if (!unread) problems.push('the other-shop lookup could not be run');
    } else {
      if (input.duplicates.registrationNumber) problems.push('the same registration number is on another shop');
      if (input.duplicates.tin) problems.push('the same TIN is on another shop');
    }
    push(
      'not_on_another_shop',
      problems.length === 0,
      problems.length === 0
        ? `${dti?.registry === 'sec' ? 'SEC' : 'DTI'} ${dti?.registrationNumber ?? ''} and TIN ${maskTin(bir?.registrationNumber ?? null)} — no other shop has either`
        : `${problems[0]!.charAt(0).toUpperCase()}${problems.join('; ').slice(1)}.`,
    );
  }

  // ── 6 · The reader was confident ─────────────────────────────────────────
  {
    const unsure: string[] = [];
    for (const slot of SLOTS) {
      const m = bySlot.get(slot)?.model;
      if (!m) continue;
      for (const k of m.unsure) unsure.push(`${PAPER_NAME[slot]} ${k.replace(/_/g, ' ')}`);
    }
    const unread = notRead(SLOTS);
    push(
      'reader_confident',
      unsure.length === 0 && !unread,
      unsure.length === 0 && !unread
        ? 'Every line read clearly; none marked unsure'
        : [unread ? `Nothing to go on: ${unread}.` : null, unsure.length > 0 ? `Marked unsure: ${unsure.join(', ')}.` : null].filter(Boolean).join(' '),
    );
  }

  // ── 7 · The BIR 2303 and the permit match ───────────────────────────────
  // Owner 2026-11-14 ("THE BUSINESS PERMIT LEADS"): same registered or trade
  // name, and the same address after folding — barangay AND city at minimum.
  {
    const birNames = new Set((bir ? namesOn(bir) : []).map(foldBusinessName));
    const permitNames = (permit ? namesOn(permit) : []).map(foldBusinessName);
    const sameName = permitNames.some((n) => birNames.has(n));
    const birBrgy = foldPlace(bir?.barangay ?? null);
    const permitBrgy = foldPlace(permit?.barangay ?? null);
    const birCity = foldPlace(bir?.city ?? null);
    const permitCity = foldPlace(permit?.city ?? null);
    const sameBrgy = birBrgy.length > 0 && birBrgy === permitBrgy;
    const sameCity = birCity.length > 0 && birCity === permitCity;
    const where = (m: ModelPaperRead | null) =>
      [m?.address, m?.barangay ? `Brgy. ${m.barangay}` : null, m?.city].filter(Boolean).join(', ') || 'no address read';
    const unread = notRead(['bir_2303', 'mayors_permit']);
    if (unread) {
      push('bir_matches_permit', false, `Not compared: ${unread}.`);
    } else if (sameName && sameBrgy && sameCity) {
      push('bir_matches_permit', true, `Same name and same barangay + city (${permit?.barangay}, ${permit?.city})`);
    } else {
      const why: string[] = [];
      if (!sameName) why.push('the names differ');
      if (!sameBrgy || !sameCity) why.push(`the addresses differ — BIR 2303: "${where(bir)}" · permit: "${where(permit)}"`);
      push('bir_matches_permit', false, `The BIR 2303 and the permit don't match: ${why.join('; ')}.`);
    }
  }

  // ── 8 · The owner's ID is the owner on the papers ─────────────────────────
  // Owner 2 Dec 2026: the owner's ID is required — a National ID, a Driver's License or a Passport, no selfie. A
  // manager may upload it; the ID must still be the OWNER's. An SEC company prints no owner, so a person checks the
  // holder is one of its officers.
  {
    const p = bySlot.get('government_id');
    const m = p?.model ?? null;
    const owners = [dti?.ownerName, bir?.ownerName].filter((n): n is string => Boolean(n));
    let fail: string | null = null;
    if (!p) fail = 'No owner’s ID was sent.';
    else if (p.manual) fail = 'The owner’s ID was typed in after three unreadable tries — a person checks it.';
    else if (p.fileProblem) fail = `The owner’s ID: ${p.fileProblem}.`;
    else if (!m && p.notRead) fail = 'The owner’s ID was not read automatically — a person checks it.';
    else if (!m || m.registry !== 'id') fail = 'The owner’s ID could not be read as an ID.';
    else {
      const held = notRecognisedBecause(m);
      if (held) fail = `The owner’s ID is not recognised: ${held}.`;
      else if (m.expirationDate && m.expirationDate < input.todayManila) fail = `The owner’s ID ran out on ${m.expirationDate}.`;
      else if (m.couldNotRead.length > 0 || m.unsure.length > 0) fail = `A line on the owner’s ID was not read clearly (${[...m.couldNotRead, ...m.unsure].join(', ')}).`;
      else if (owners.length === 0 && notRead(['dti_certificate', 'bir_2303'])) fail = `Not compared: ${notRead(['dti_certificate', 'bir_2303'])}. The ID is for ${m.ownerName}.`;
      else if (owners.length === 0) fail = `${dti?.registry === 'sec' ? 'An SEC company prints no owner' : 'No owner was read on the business papers'} — a person checks the ID holder (${m.ownerName}) runs the business.`;
      else if (!owners.some((o) => samePerson(o, m.ownerName!))) fail = `The ID is for ${m.ownerName}, but the papers name ${owners[0]} as the owner.`;
    }
    const word = m?.idType === 'philsys' ? 'National ID' : m?.idType === 'drivers_license' ? 'Driver’s License' : m?.idType === 'passport' ? 'Passport' : 'ID';
    push('owner_id', fail === null, fail ?? `${word} for ${m?.ownerName} — the same owner as on the papers`);
  }

  const failed = checks.find((c) => !c.pass);
  return {
    decision: failed ? 'to_admin' : 'verify',
    checks,
    reason: failed ? failed.detail : `All ${checks.length} checks passed.`,
  };
}

/**
 * 🔒 AUTOMATIC APPROVAL IS HELD (controller pick, 18 Nov 2026, owner said "don't wait for me
 * to decide"). The seal fix (#7955) makes the check RUN again for the first time, but W1-B34 is
 * still open: papers stamped "TEST — NOT VALID" can read as Recognised. Until B34 is closed, a
 * shop whose every check passes still goes to a person — the check runs, its result and every
 * check are logged and shown to the admin, and nothing is approved without someone.
 * To release: set this to false in the PR that closes B34, with the owner's word.
 */
export const AUTO_APPROVAL_HELD = true;

export const AUTO_APPROVAL_HELD_REASON =
  'Every check passed. Automatic approval is on hold for now, so a person approves.';

/** A `verify` becomes `to_admin` while automatic approval is held; anything else is unchanged. */
export function holdAutoApproval(decided: AutoVerifyDecision, held: boolean = AUTO_APPROVAL_HELD): AutoVerifyDecision {
  if (!held || decided.decision !== 'verify') return decided;
  return { ...decided, decision: 'to_admin', reason: AUTO_APPROVAL_HELD_REASON };
}
