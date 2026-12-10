// The index page: the four boards, RULE 0, the "tag name" readings, and the count of open owner questions.
import { CSS, FONT } from './ht.mjs';
import { ADM_CSS } from './lib-adm.mjs';

export function indexPage(made) {
  const total = made.reduce((a, b) => a + b.fq.length, 0);
  const cards = made.map((b) => `<a href="${b.file}"><b>${b.n} · ${b.title}</b><i>${b.fq.length} questions</i><span>${b.carries}</span></a>`).join('');
  const body = `<div class="wrap">
<div class="bh"><h1>Admin · find and help anyone</h1><span class="tag">11 Dec 2026</span><span class="tag draft">Drawing · not yet approved</span></div>
<p style="margin:0;color:var(--b-mute);max-width:72ch">One search on the People page that finds a person, a shop, an event or a guest. Then the record page for each, with every control: the ones that ship, drawn as they are, and the planned ones, each marked <b>Planned</b>. Phone and desktop, light and dark. No app code is changed.</p>
<div class="r0"><div><b>Exists</b><span>The People page (<code>/admin/accounts</code>) and its five views. The three record pages on one record kit. One cross-kind search read, reached only from the ⌘K box. The Door, in open PR #8982.</span></div><div><b>Missing</b><span>That search on the People page. Five ways to find someone. A guest’s detail. View as, change email, restore guests, run a job again, and the other planned controls of the 10 Dec support audit.</span></div><div><b>Delta</b><span>One box on the page that already ships; planned rows inside the folds that already ship; three planned folds; one guest sheet. No route, fold or anchor is moved.</span></div></div>
<div class="idx" style="margin-top:20px">${cards}</div>
<div class="notes" style="max-width:92ch;margin-top:28px">
<h3>“Tag name”: three readings, one drawn</h3>
<ul><li><b>The username (drawn, recommended).</b> The person’s own Setnayan address, made from their name. A row says “Matched username”.</li><li>A guest’s group or label on a guest list. Not drawn: it would find groups, not people.</li><li>A supplier’s category. Not drawn: the Shops view already filters by it.</li></ul>
<h3>How to read a board</h3>
<ul><li><b>Proposed</b>: every screen and state at 375 and 1440, light and dark.</li><li><b>Now</b>: the 6 Dec audit shots of what ships.</li><li><b>Controls and notes</b>: every control, Existing or Planned, with the audit line it comes from.</li><li><b>Owner questions</b>: ${total} in all, each with what ships today and a recommendation.</li></ul>
<h3>Sources</h3>
<ul><li>The support audit: <code>build-sessions/ADMIN-SUPPORT-AUDIT-2026-12-10.md</code>.</li><li>The Door: PR #8982. The admin design audit: PR #8800. The board style: PR #8892 and the 6 Dec house templates.</li><li>A dashed slot is a value read at runtime. No price and no count is typed.</li></ul>
</div></div>`;
  const head = `<meta name="claude:viewport-fit-sides" content="cover"><title>Admin people search</title>${FONT}<style>${CSS}${ADM_CSS}</style>`;
  return { file: 'index.html', full: `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">${head}</head><body>${body}</body></html>` };
}
