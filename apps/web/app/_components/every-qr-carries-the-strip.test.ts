/**
 * every-qr-carries-the-strip.test.ts — every QR that is a LINK carries the one
 * control strip (Download · Write to NFC · Copy link); every QR that is NOT a
 * link carries none of it; and "Tag written" is decided by the tag, not by the
 * browser.
 *
 * ── Why a source guard ──────────────────────────────────────────────────────
 * Before 2026-09-20 each QR surface grew its own subset of controls, and the
 * next surface would have grown a fourth. The strip is one component, so the
 * only way to regress is to stop mounting it — which is what this pins, per
 * file, with the COUNT printed so a sabotage of one mount in a file with two
 * cannot hide behind the other (a file-level match cannot say which component
 * still holds a control; see CLAUDE.md "Traps").
 *
 * 🛡 Mutation-checked: each mount was deleted in turn and the count went red;
 * the payment-QR rule was broken by mounting the strip in the checkout drawer
 * and went red; the read-back rule was broken by setting `kind: 'written'`
 * straight after `write()` resolved and went red.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { legacyRedirectTarget } from '../../lib/legacy-redirects';

const HERE = dirname(fileURLToPath(import.meta.url));
const WEB = join(HERE, '..', '..');
const read = (rel: string) => readFileSync(join(WEB, rel), 'utf8');
const count = (src: string, needle: string) => src.split(needle).length - 1;

/** File → how many times it mounts the strip. Exactly, not at least. */
const STRIP_MOUNTS: Record<string, number> = {
  // Supplier side
  // The QR card (kind 24, 2026-10-12) — Share · Download as its buttons, the strip (NFC · Copy link) under it. ONE
  // mount, drawn by every card: the supplier's QR codes page (Shortlist + the issued Booked code — S-PR3 merged
  // `/invite` and `/locked-qr`, whose ledger rows now open a code's card instead of carrying a strip each).
  'app/_components/qr-card.tsx': 1,
  'app/vendor-dashboard/on-the-day/_components/guest-review-qr.tsx': 1, // review QR
  // Couple side
  'app/dashboard/[eventId]/invitation/page.tsx': 2, // per-guest rows, table + list
  // The join-link QR (the panel both the invite page and the guest list's Share tab render) is on the one QR card since
  // Phase 8 · Host 1 (owner question 45, 13 Dec 2026): its strip is the card's ONE mount above, not a second one here.
  'app/dashboard/[eventId]/website/editor/_components/scan-qr-strip.tsx': 1, // scan-to-view's strip (the ⋯ sheet; out of editor-shell.tsx 2026-10-18 so it loads lazily)
  // ⤷ 2026-09-30: the guest's own card NO LONGER draws a QR (owner, the Fable
  // guest card: "QR look leaves the card"). It draws their Digital ticket — the
  // QR is ON it — with Save ticket, and "Write to NFC" in the ⋯ menu (below).
};

/**
 * Mounts of the NFC button OUTSIDE the full strip. EMPTY since 2026-09-21: the
 * guest's own code keepers used to carry it, and the owner removed it —
 * "remove the write to NFC on the event hub." See the guest-tree sweep below.
 */
const NFC_ONLY_MOUNTS: Record<string, number> = {
  // The guest card's and every Invite row's ⋯ — Write to NFC · New QR · Unlink
  // (owner 2026-09-30). ONE mount: the card and the rows share the component.
  'app/dashboard/[eventId]/guests/_components/guest-ticket-parts.tsx': 1,
};

/**
 * QRs that are NOT links: bank payment payloads (a phone tapping one would do
 * nothing) and the crew pairing QR, whose custom scheme iPhone ignores on a
 * background read. The strip must not appear on any of them.
 */
const NO_STRIP: string[] = [
  'app/dashboard/[eventId]/_components/inline-checkout-drawer.tsx',
  'app/pay/[reference]/_components/pay-panel.tsx',
  'app/_components/pabuya/pabuya-method-actions.tsx',
  'app/dashboard/[eventId]/event-qr/page.tsx',
];

test('every link-QR mounts the strip, exactly as many times as it has QRs', () => {
  const report: string[] = [];
  for (const [rel, expected] of Object.entries(STRIP_MOUNTS)) {
    const src = read(rel);
    const mounts = count(src, '<QrActions');
    report.push(`${rel}: ${mounts}/${expected}`);
    assert.equal(mounts, expected, `${rel} mounts <QrActions ${mounts}×, expected ${expected}`);
    assert.ok(src.includes("from '@/app/_components/qr-actions'"), `${rel} must import the strip`);
  }
  for (const [rel, expected] of Object.entries(NFC_ONLY_MOUNTS)) {
    const src = read(rel);
    const mounts = count(src, '<NfcWriteButton');
    report.push(`${rel}: ${mounts}/${expected} (NFC only)`);
    assert.equal(mounts, expected);
  }
  console.log(report.join('\n'));
});

test('the supplier’s codes are drawn by the QR card (kind 24), so each carries the strip', () => {
  // Customers › QR codes draws the two per-event codes: the issued Booked code · Crew for an event.
  const page = read('app/vendor-dashboard/invite/_components/qr-codes.tsx');
  assert.equal(count(page, '<QrCard'), 2, 'the issued Booked code and the crew code are not both QR cards');
  assert.match(page, /from '@\/app\/_components\/qr-card'/);
  // 🔳 Shop › My QRs (owner 23 Nov 2026): Your page · Reviews · Shortlist · Check a date each open on their OWN page
  // ("One QR, opened"), which draws its code as ONE QR card — so every shop code still carries the strip.
  const opened = read('app/vendor-dashboard/shop/qrs/_components/my-qr-code.tsx');
  assert.equal(count(opened, '<QrCard'), 1, 'One QR, opened must draw its code as exactly one QR card');
  assert.match(opened, /from '@\/app\/_components\/qr-card'/);
  // The My QRs list draws no code at all — the drawing's rows carry the QR mark; a code is made on its own page.
  const mine = read('app/vendor-dashboard/shop/qrs/_components/my-qrs-list.tsx');
  assert.equal(count(mine, 'dangerouslySetInnerHTML') + count(mine, '<QrCard'), 0, 'the My QRs list draws a code outside the QR card');
  // Option B's row shows a SMALL code as a preview only — the row is one button that opens the sheet, where the QR card
  // (and so the strip) is. The thumb is never itself a code you can save or share.
  const list = read('app/vendor-dashboard/invite/_components/qr-code-list.tsx');
  assert.equal(count(list, 'dangerouslySetInnerHTML'), 1, 'the list draws a code other than the row thumb');
  assert.match(list, /data-qr-thumb/);
  assert.equal(count(list, '<QrActions'), 0, 'the row thumb carries its own strip — the sheet’s QR card already does');
  assert.equal(count(read('app/vendor-dashboard/invite/page.tsx'), 'dangerouslySetInnerHTML'), 0, '/invite draws a code outside the QR card');
  // `/locked-qr` is no page at all since consolidation Phase 3 (8 Dec 2026): the one redirect list forwards it, so it
  // can draw no code.
  assert.equal(
    legacyRedirectTarget('/vendor-dashboard/locked-qr'),
    '/vendor-dashboard/invite?mode=locked&ledger=1#issued',
    '/locked-qr no longer forwards to the issued ledger',
  );
});

test('a QR that is not a link carries none of the strip', () => {
  for (const rel of NO_STRIP) {
    const src = read(rel);
    assert.equal(count(src, '<QrActions'), 0, `${rel} must not mount the strip`);
    assert.equal(count(src, '<NfcWriteButton'), 0, `${rel} must not mount the NFC button`);
  }
});

test('the strip is Download (the Share mark) · Write to NFC · Copy link, in that order', () => {
  const src = read('app/_components/qr-actions.tsx');
  const dl = src.indexOf('<Share ');
  const nfc = src.indexOf('<NfcWriteButton');
  const copy = src.indexOf('<CopyButton');
  assert.ok(dl > 0 && nfc > dl && copy > nfc, `order was ${[dl, nfc, copy].join(',')}`);
});

test('"Tag written" is decided by the read-back, never by write() resolving', () => {
  const src = read('app/_components/nfc-write-button.tsx');
  assert.ok(src.includes('Write failed'), 'the failure headline');
  assert.ok(src.includes('Tag written'), 'the success headline');
  assert.ok(src.includes('Not confirmed'), 'the honest middle when no read-back arrives');
  // ONE success point for all three writers (app, web, check). The union type
  // names the state once; exactly one other place may produce it.
  const producers = [...src.matchAll(/kind: 'written'/g)].map((m) => m.index ?? -1);
  assert.equal(producers.length, 2, `'written' appears ${producers.length}× — a second producer is a second door to success`);
  const at = producers[1] ?? -1;
  const before = src.slice(Math.max(0, at - 160), at);
  assert.match(before, /readBackMatches\(found, target\)/, 'the only success sits behind the read-back');
  assert.doesNotMatch(before, /\.write\(/, 'success follows a write() directly');
  // Both writers reach it only through settle(found, …) after a READ.
  assert.equal(count(src, 'settle(found, target)'), 1);
  assert.match(src, /found = await nativeReadOnce\(/);
  assert.match(src, /found = await webReadOnce\(/);
  // The pure half reads no flag and no DOM.
  const pure = read('lib/nfc-tag.ts');
  assert.doesNotMatch(pure, /process\.env/);
  assert.doesNotMatch(pure, /\bwindow\b|\bdocument\b/);
  // And the button asks eligibility, so a non-link never gets an NFC button.
  assert.match(src, /nfcTagEligibility\(/);
});

test('the iOS app is allowed to write tags, and says why it asks', () => {
  const ent = readFileSync(join(WEB, '..', 'mobile/ios/App/App/App.entitlements'), 'utf8');
  assert.match(ent, /com\.apple\.developer\.nfc\.readersession\.formats<\/key>\s*<array>\s*<string>TAG<\/string>/);
  // "NDEF" is refused by App Store upload (ITMS-90778) — TAG covers NDEF sessions.
  assert.doesNotMatch(ent, /<string>NDEF<\/string>/);
  const plist = readFileSync(join(WEB, '..', 'mobile/ios/App/App/Info.plist'), 'utf8');
  assert.match(plist, /<key>NFCReaderUsageDescription<\/key>\s*<string>[^<]{20,}<\/string>/);
  const pkg = JSON.parse(readFileSync(join(WEB, '..', 'mobile/package.json'), 'utf8'));
  assert.ok(pkg.dependencies['@capgo/capacitor-nfc'], 'the native plugin ships in the app');
  const spm = readFileSync(join(WEB, '..', 'mobile/ios/App/CapApp-SPM/Package.swift'), 'utf8');
  assert.match(spm, /CapgoCapacitorNfc/, 'cap sync wired it into the iOS package');
  const gradle = readFileSync(join(WEB, '..', 'mobile/android/capacitor.settings.gradle'), 'utf8');
  assert.match(gradle, /capgo-capacitor-nfc/, 'cap sync wired it into the Android build');
});


/**
 * ⛔ NO "WRITE TO NFC" ANYWHERE A GUEST READS — owner, 2026-09-21: "remove the
 * write to NFC on the event hub."
 *
 * Writing a tag is a job for whoever PRINTS and PLACES it — the couple, or a
 * supplier dressing the tables — not for a guest holding their own invitation.
 * The strip stays on the host and supplier surfaces that own physical tags.
 *
 * 🔑 DERIVED FROM THE TREE, not from a list: every file under `app/[slug]/`
 * is read, so a NEW guest surface that mounts the strip is caught without
 * anyone remembering to add it here. Both the bare button and the full strip
 * (which contains it) are forbidden. A floor proves the sweep read something.
 */
test('the guest tree carries no Write-to-NFC — neither the button nor the strip', () => {
  const root = join(WEB, 'app', '[slug]');
  const files: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const full = join(dir, name);
      if (statSync(full).isDirectory()) walk(full);
      else if (/\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name)) files.push(full);
    }
  };
  walk(root);
  assert.ok(files.length >= 100, `the sweep read only ${files.length} files — it is not sweeping`);

  const offenders: string[] = [];
  for (const full of files) {
    const src = readFileSync(full, 'utf8');
    if (src.includes('<NfcWriteButton') || src.includes('<QrActions')) {
      offenders.push(full.slice(WEB.length + 1));
    }
  }
  assert.deepEqual(offenders, [], 'a guest-facing surface mounts Write-to-NFC');
});
