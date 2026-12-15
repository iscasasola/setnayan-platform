/**
 * CI GUARDRAIL — the face-mode gate at the client capture call sites.
 *
 * One-Pool spec §3.4: the on-device embedders (`embedFaces()`, its clip sibling
 * `embedClipFaces()`, and the single-face `embedSingleFace()` the RSVP/day-of
 * selfie uses) compute a 128-d biometric descriptor and transmit it to the
 * server. That must NEVER run for a Mode-B event (generic/shared QR, opt-outs,
 * minors, bystanders). The runtime defense is a `faceMode === 'mode_a'` gate
 * placed immediately before every embed call in the capture components. This
 * test FAILS THE BUILD if any of those files calls an embedder without a Mode-A
 * gate lexically guarding it — so a future edit (or a new capture surface copied
 * from these) can't silently re-open the leak.
 *
 * Heuristic honesty: this is a source scan, not a type/flow analysis. It proves
 * that (a) each file wires a `faceMode` prop, (b) a Mode-A gate exists, and (c)
 * every embedder CALL (`embed…Face…(`) has a Mode-A gate within GUARD_WINDOW
 * characters immediately before it. It cannot prove the gate dominates the call
 * on every control-flow path — but a completely ungated call, or an embed call
 * added before any gate, goes RED here. A separate discovery test below scans
 * ALL of app/ so no embedder call site can hide from this guardrail — every one
 * must be either a gated CAPTURE_FILE or an explicitly documented exemption.
 */
import { stripComments } from './strip-comments';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url)); // apps/web/lib
const WEB = path.join(HERE, '..'); // apps/web

// The client capture call sites the spec names (§3.4) — every one binds a real
// event, so each MUST carry a `faceMode` prop + a Mode-A gate on its embedder
// call. If another capture surface is added, add it here — that is the point of
// the guardrail. (selfie-capture.tsx is the RSVP/day-of enroll selfie; it calls
// `embedSingleFace` and is gated on the server-resolved effective mode.)
// 📷 The seat camera's own screen is retired (owner 2026-11-22, "we only have one camera interface"): a seat now
// shoots on the guest camera, whose face source is made only on a mode_a event (`developPhoto`) and read by the
// uploader's prepare step — the same gate a guest's shot passes, pinned below.
const CAPTURE_FILES = [
  'app/dashboard/[eventId]/studio/patiktok/_components/booth-capture.tsx',
  'app/[slug]/_components/selfie-capture.tsx',
];

// EXPLICIT, DOCUMENTED exemptions — embedder call sites that are intentionally
// NOT event/mode-bound. The homepage Papic DEMO computes descriptors under
// per-session self-consent, relays them ONLY over an ephemeral demo Realtime
// channel, and NEVER persists them (the server records a shot COUNT and nothing
// else). It is bound to no event and writes no guest_face_enrollments row, so
// the papic_face_mode gate does not apply. Listed here so the discovery test is
// not blind to it — if this file EVER starts persisting a descriptor or binds an
// event, delete this entry and move it to CAPTURE_FILES (which forces a gate).
const EMBED_EXEMPT_FILES = [
  'app/papic/demo/[token]/_components/demo-join-flow.tsx',
];

// A Mode-A gate in either direction: `faceMode === 'mode_a'` (proceed-block) or
// `faceMode !== 'mode_a'` (early-return backstop).
const GATE_RE = /faceMode\s*(?:===|!==)\s*['"]mode_a['"]/g;
// A CALL to ANY embedder — embedFaces, embedClipFaces, embedSingleFace (not the
// destructuring import `const { embedFaces } =`, which has no `(` after it).
const EMBED_CALL_RE = /\bembed\w*Face\w*\s*\(/g;

// Max distance from a Mode-A gate down to the embed call it guards. Sized to the
// widest real gap (seat's autoTagFromBlob: guard → decode → embedFaces).
const GUARD_WINDOW = 800;

function allIndices(src: string, re: RegExp): number[] {
  const out: number[] = [];
  re.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(src)) !== null) out.push(m.index);
  return out;
}

function lineAt(src: string, index: number): number {
  return src.slice(0, index).split('\n').length;
}

for (const rel of CAPTURE_FILES) {
  test(`face-mode gate present in ${rel}`, () => {
    const abs = path.join(WEB, rel);
    assert.ok(fs.existsSync(abs), `capture file missing (moved?): ${rel} — update CAPTURE_FILES.`);
    const src = fs.readFileSync(abs, 'utf8');

    // (a) the file must wire a faceMode prop.
    assert.ok(src.includes('faceMode'), `${rel}: no \`faceMode\` prop — the mode gate is not wired.`);

    // (b) a Mode-A gate must exist.
    const gates = allIndices(src, GATE_RE);
    assert.ok(gates.length > 0, `${rel}: no \`faceMode === 'mode_a'\` gate found.`);

    // (c) every embed CALL must be guarded by a Mode-A gate within GUARD_WINDOW
    //     chars immediately above it.
    const calls = allIndices(src, EMBED_CALL_RE);
    assert.ok(
      calls.length > 0,
      `${rel}: no embed…Face…() call found — if capture no longer embeds, remove this file from CAPTURE_FILES.`,
    );
    for (const callIdx of calls) {
      const gateBefore = gates.filter((g) => g < callIdx).pop();
      assert.ok(
        gateBefore !== undefined,
        `${rel}:${lineAt(src, callIdx)} — embedder called with NO Mode-A gate before it. In Mode B no face descriptor may be computed or transmitted.`,
      );
      assert.ok(
        callIdx - (gateBefore as number) <= GUARD_WINDOW,
        `${rel}:${lineAt(src, callIdx)} — nearest Mode-A gate is ${callIdx - (gateBefore as number)} chars away (> ${GUARD_WINDOW}); the embed call is not locally guarded.`,
      );
    }
  });
}

// Belt-and-suspenders: the server matcher must consult the DB privacy control
// AND the resolved mode. Guards the "admin control is a paper record" regression
// (spec §3.4 step 3) at both server matcher entry points.
for (const rel of [
  'lib/face-match.ts',
  'app/dashboard/[eventId]/studio/patiktok/actions.ts',
]) {
  test(`server matcher enforces the biometric gates in ${rel}`, () => {
    const src = fs.readFileSync(path.join(WEB, rel), 'utf8');
    assert.ok(
      src.includes("isDataPrivacyControlActive('face_enrollment')"),
      `${rel}: matcher does not check the 'face_enrollment' data-privacy control.`,
    );
    // Since 2026-09-30 the EFFECTIVE mode comes from the one gate (automatic
    // with Papic, the couple's "off" wins) — `resolvePapicFaceMode` is the
    // admin-only reading and would miss the automatic default.
    assert.ok(
      /\(await resolveFaceTagging\(admin, [a-zA-Z.]+\)\)\.mode !== 'mode_a'/.test(src),
      `${rel}: matcher does not resolve/enforce the effective face mode.`,
    );
  });
}

// Belt-and-suspenders: the server ENROLLMENT write must resolve the mode AND
// route every descriptor through the write guard, so a crafted POST carrying a
// vector on a mode_b / forced-mode_b (christening/debut) event can never persist
// a biometric. Since 2026-09-30 there is ONE enrollment writer — the day-of
// catch — which reads the mode through `resolveFaceTagging` (the same read
// that answers Papic-active and the couple's switch).
test('server enrollment write nulls the vector off mode_a in app/papic/face-enroll-actions.ts', () => {
  const rel = 'app/papic/face-enroll-actions.ts';
  const src = fs.readFileSync(path.join(WEB, rel), 'utf8');
  assert.ok(
    /resolveFaceTagging\(admin, eventId\)/.test(src) && src.includes('const faceMode = faceTagging.mode;'),
    `${rel}: enrollment write does not resolve papic_face_mode server-side.`,
  );
  assert.ok(
    src.includes('faceVectorForMode'),
    `${rel}: enrollment write does not route the descriptor through faceVectorForMode — a mode_b event could persist a POSTed vector.`,
  );
});

test('the RSVP (app/[slug]/actions.ts) is no longer an enrollment writer', () => {
  const src = stripComments(fs.readFileSync(path.join(WEB, 'app/[slug]/actions.ts'), 'utf8'));
  assert.doesNotMatch(src, /from\('guest_face_enrollments'\)\s*\.insert\(/, 'the RSVP writes a face enrollment again');
  assert.doesNotMatch(src, /'rsvp_selfie'/, "an enrollment source 'rsvp_selfie' is written again");
});

// DISCOVERY: scan ALL of app/ so no embedder call site can hide from the
// guardrail. Every file that calls an embedder MUST be either a gated
// CAPTURE_FILE (forced to carry a Mode-A gate by the per-file test above) or an
// explicitly documented EMBED_EXEMPT_FILE — never silently unclassified. A new
// capture surface copied from these therefore goes RED until it is classified.
function walkFiles(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === '.next') continue;
      walkFiles(abs, out);
    } else if (/\.(tsx?|jsx?)$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name)) {
      out.push(abs);
    }
  }
  return out;
}

test('every embedder call site in app/ is classified (gated or explicitly exempt)', () => {
  const classified = new Set([...CAPTURE_FILES, ...EMBED_EXEMPT_FILES]);
  const appDir = path.join(WEB, 'app');
  const callSites: string[] = [];
  for (const abs of walkFiles(appDir)) {
    const src = fs.readFileSync(abs, 'utf8');
    if (allIndices(src, EMBED_CALL_RE).length > 0) {
      callSites.push(path.relative(WEB, abs));
    }
  }
  // There must be at least one — otherwise the regex broke and the guardrail is
  // silently passing on nothing.
  assert.ok(callSites.length > 0, 'no embedder call sites found in app/ — EMBED_CALL_RE likely broke.');
  for (const rel of callSites) {
    assert.ok(
      classified.has(rel),
      `${rel} calls a face embedder but is neither a gated CAPTURE_FILE nor a documented EMBED_EXEMPT_FILE. Gate it on faceMode === 'mode_a' and add it to CAPTURE_FILES, or (if it never binds an event and never persists a descriptor) document it in EMBED_EXEMPT_FILES.`,
    );
  }
});

// 📮 THE GUEST CAMERA DEFERS ITS FACE PASS (save first, send later, 2026-10-23).
// It no longer calls an embedder on the shutter: under the Mode-A gate it keeps
// a CLEAN copy of the frame (`faceSource`), and the page's uploader runs the
// embedder in its queue step — only for a shot that carries that copy. So the
// gate is held at both ends: the copy exists only under `faceMode === 'mode_a'`,
// and the uploader embeds only a shot that has it.
test('the guest camera keeps a clean frame for the face pass ONLY under the Mode-A gate', () => {
  const rel = 'app/papic/guest/_components/papic-guest-capture.tsx';
  const src = fs.readFileSync(path.join(WEB, rel), 'utf8');
  assert.equal(allIndices(src, EMBED_CALL_RE).length, 0, `${rel}: an embedder is back on the shutter — classify it in CAPTURE_FILES`);
  const assign = src.indexOf('faceSource = await resizeTo(');
  assert.ok(assign > -1, `${rel}: the clean-frame copy moved — re-point this guard`);
  const gate = allIndices(src, GATE_RE).filter((g) => g < assign).pop();
  assert.ok(gate !== undefined && assign - gate <= GUARD_WINDOW, `${rel}: the clean frame is kept without a Mode-A gate`);
  const replayer = fs.readFileSync(path.join(WEB, 'lib', 'papic-upload', 'replayer.ts'), 'utf8');
  assert.match(replayer, /wantsFaceVectors: !!input\.faceSource,/, 'the uploader decides to embed from anything but the gated copy');
  const run = replayer.indexOf('prepare.faceVectors(');
  const guard = replayer.lastIndexOf('if (shot.wantsFaceVectors)', run);
  assert.ok(run > -1 && guard > -1 && run - guard < 300, 'the uploader embeds a shot that carries no clean frame');
  const prepare = fs.readFileSync(path.join(WEB, 'lib', 'papic-upload', 'prepare.ts'), 'utf8');
  // 🧵 Two calls, both inside `faceVectorsFrom` (14 Dec 2026): the face worker (`embedFacesOffThread`) and, only where
  // that worker cannot read, the page-thread fallback (`embedFaces`). Still one place, still only for a gated copy.
  const calls = allIndices(prepare, EMBED_CALL_RE);
  const fn = prepare.indexOf('export async function faceVectorsFrom(');
  const fnEnd = prepare.indexOf('\n}\n', fn);
  assert.ok(calls.length === 2, 'lib/papic-upload/prepare.ts: the embedder calls are only the worker pass and its page fallback');
  assert.ok(calls.every((i) => i > fn && i < fnEnd), 'lib/papic-upload/prepare.ts: an embedder call outside faceVectorsFrom');
});

// Keep the classification lists honest: every declared file must exist AND still
// call an embedder, so stale entries (a renamed/removed call site) surface
// instead of masking a real gap.
test('CAPTURE_FILES + EMBED_EXEMPT_FILES entries exist and still embed', () => {
  for (const rel of [...CAPTURE_FILES, ...EMBED_EXEMPT_FILES]) {
    const abs = path.join(WEB, rel);
    assert.ok(fs.existsSync(abs), `${rel}: listed but missing — remove or fix the path.`);
    const src = fs.readFileSync(abs, 'utf8');
    assert.ok(
      allIndices(src, EMBED_CALL_RE).length > 0,
      `${rel}: listed as an embedder call site but no longer calls one — remove it from the list.`,
    );
  }
});

// ── The ENROLLMENT ASK is gated on the same control as the MATCH ─────────────
//
// Widened 2026-07-30 (owner: "widen it"). The prompt used to require an active
// `PAPIC_GUEST` pack, so a guest at an event running on the free pool — i.e. every
// event, since the grant is armed at creation — was never offered enrollment while
// their photos were being taken.
//
// The replacement gate is deliberately the capability's OWN control, the very one
// `face-match.ts` checks before it will match or persist a descriptor. That keeps
// the ask and the use in lockstep: a selfie is solicited only where a selfie can
// actually be used, and a DPO revocation retires the prompt on its own instead of
// leaving a surface collecting RA 10173 § 13(b) data for a switched-off feature.
//
// If someone re-gates these on ownership (or drops the gate entirely), that is the
// regression this catches.
for (const rel of [
  'app/[slug]/_lib/loaders.ts',
  // The camera asks for the face after its photo rules (2026-09-21) — the
  // hub no longer mounts the prompt, so the camera page carries the gate.
  'app/papic/guest/page.tsx',
]) {
  test(`the face-enroll PROMPT is gated on the face_enrollment control in ${rel}`, () => {
    const src = fs.readFileSync(path.join(WEB, rel), 'utf8');
    assert.ok(
      src.includes("isDataPrivacyControlActive('face_enrollment')"),
      `${rel}: the enrollment prompt must be gated on the SAME data-privacy control `
        + `the matcher enforces — never on a SKU purchase, and never ungated.`,
    );
  });
}

test('📷 the one camera keeps a clean face frame ONLY on a mode_a event — for a guest and for a seat alike', () => {
  const cam = fs.readFileSync(path.join(WEB, 'app/papic/guest/_components/papic-guest-capture.tsx'), 'utf8');
  // 🧵 The clean copy is made in the develop worker (14 Dec 2026) — asked for only under the Mode-A gate — or, where the
  // worker cannot, on the page under the same gate. A mode_b shot asks for none and makes none.
  assert.match(
    cam,
    /const wantsFaceCopy = meta\.faceMode === 'mode_a';/,
    'the one camera keeps a face frame outside mode_a — a seat on a mode_b event would send face vectors',
  );
  assert.match(cam, /faceCopy: wantsFaceCopy \? FACE_COPY : null,/, 'the develop worker is asked for a face copy outside mode_a');
  assert.match(cam, /let faceSource: Blob \| null = off\?\.faceSource \?\? null;/, 'the face copy comes from somewhere other than the gated worker pass');
  assert.match(
    cam,
    /if \(!off\) \{[\s\S]{0,400}if \(meta\.faceMode === 'mode_a'\) \{[\s\S]{0,200}faceSource = await resizeTo\(/,
    'the page fallback keeps a face frame outside mode_a',
  );
  const worker = fs.readFileSync(path.join(WEB, 'lib/papic-upload/develop.worker.ts'), 'utf8');
  assert.match(worker, /let faceSource: Blob \| null = null;\s*if \(req\.faceCopy\) \{/, 'the develop worker makes a face copy it was not asked for');
  // The uploader computes vectors only for a shot that carried a face frame.
  const replayer = fs.readFileSync(path.join(WEB, 'lib/papic-upload/replayer.ts'), 'utf8');
  assert.match(replayer, /wantsFaceVectors: !!input\.faceSource,/);
  assert.match(replayer, /if \(shot\.wantsFaceVectors\) \{/);
});
