// Puts each built shot beside the drawing frame it translates (claim_stub_tickets_2026-12-08_fable.html, shots/).
// Run after shoot.cjs, with the drawing's shots extracted to DRAW (see the PR):
//   git archive origin/claude/stub-tickets-drawing-134661 build-sessions/claim-stub-tickets-2026-12-08/shots | tar -x -C /tmp/draw
//   DRAW=/tmp/draw/build-sessions/claim-stub-tickets-2026-12-08/shots node build-sessions/assets/guest-claim-stubs-2026-12-08/beside.cjs
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const OUT = __dirname;
const DRAW = process.env.DRAW;
const PAIRS = [
  ['beside-frame-A-the-stub.jpg', 'a-the-stub.jpg', ['375-light-all.jpg', '375-dark-all.jpg']],
  ['beside-frame-B-every-state.jpg', 'b-every-state-375-320-light-dark.jpg', ['375-light-all.jpg', '320-light-all.jpg', '375-dark-all.jpg', '320-dark-all.jpg']],
  ['beside-frame-C-the-tear.jpg', 'c-the-tear.jpg', ['375-light-tear-before.jpg', '375-light-tear-after.jpg']],
  ['beside-frame-D-many-stubs.jpg', 'd-many-stubs-recommended.jpg', ['375-light-book.jpg', '375-light-pile-open.jpg']],
  ['beside-frame-E-the-guests-ticket.jpg', 'e-the-guests-ticket.jpg', ['375-light-book.jpg', '375-light-me.jpg']],
  ['beside-frame-F-a-stub-opened.jpg', 'f-a-stub-opened.jpg', ['375-light-opened.jpg', '375-dark-opened.jpg']],
];
const uri = (f) => 'data:image/jpeg;base64,' + fs.readFileSync(f).toString('base64');

(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 2400, height: 800 }, deviceScaleFactor: 1 });
  for (const [out, frame, built] of PAIRS) {
    const cells = [['Drawing · ' + frame, path.join(DRAW, frame)], ...built.map((f) => ['Built · ' + f, path.join(OUT, f)])];
    const html = `<body style="margin:0;background:#ddd;font:600 18px system-ui;display:flex;gap:24px;padding:24px;align-items:flex-start">${cells
      .map(([t, f]) => `<figure style="margin:0"><figcaption style="padding-bottom:8px">${t}</figcaption><img src="${uri(f)}" style="display:block;max-height:1500px;max-width:${t.startsWith('Drawing') ? 1400 : 420}px"></figure>`)
      .join('')}</body>`;
    await p.setContent(html, { waitUntil: 'load' });
    await p.screenshot({ path: path.join(OUT, out), fullPage: true, quality: 80 });
    console.log('wrote', out);
  }
  await b.close();
})();
