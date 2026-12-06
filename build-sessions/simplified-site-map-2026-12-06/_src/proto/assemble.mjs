// Assembles the working prototype from the modules in this folder. One 390 px phone; real house pieces; every tap does something.
// A module (host-*.mjs, home-*.mjs, sup-*.mjs, user-*.mjs, guest-*.mjs, adm-*.mjs) exports:
//   export const tab    = { group, name, icon, title, sub, pin, body, thumb }   // one main screen (optional)
//   export const panels = [{ id, kind: 'sheet' | 'rise' | 'page', tab, title, sub, body, footer, action }]
// Panels open ON TOP of whatever is showing and close back to it. 'page' is one of the few that stay a full page (it has Back).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { CSS } from '../css.mjs';
import { MAP_CSS } from '../map-css.mjs';
import { ic, esc, fontCss, rows, row } from '../house-lib.mjs';
import * as K from './kit.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
/** The groups of main screens, in the order the switcher shows them. nav = the bottom bar of that group. */
const GROUPS = {
  host: { who: 'Host', fam: 'ev', nav: ['Today', 'Guests', 'Suppliers', 'Hub', 'Memories'], files: 'host-' },
  home: { who: 'Host', fam: 'ev', nav: ['Home', 'People', 'Memories', 'Discover'], files: 'home-' },
  sup: { who: 'Supplier', fam: 'sup', nav: ['Today', 'Clients', 'Service cards', 'Shop', 'Portfolio'], files: 'sup-' },
  user: { who: 'User', fam: 'pub', nav: [], files: 'user-' },
  guest: { who: 'User', fam: 'hub', nav: [], files: 'guest-' },
  adm: { who: 'Admin', fam: 'adm', nav: ['Work', 'Money', 'People', 'Catalogue', 'Insights'], files: 'adm-' },
};
const SHORT = { 'Service cards': 'Cards' };

const P_CSS = `
body{margin:0;background:var(--b-bg);color:var(--b-fg);font:15px/1.5 var(--f-ui)}
.pwrap{max-width:460px;margin:0 auto;padding:12px 8px 40px;display:flex;flex-direction:column;align-items:center;gap:10px}
.phead{align-self:stretch;display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.phead h1{font-size:17px;margin:0;flex:1;min-width:0}
.pswitch{display:flex;gap:4px;background:var(--b-chip);border-radius:999px;padding:3px;align-self:stretch}
.pswitch button{flex:1;border:0;background:none;font:600 14px var(--f-ui);color:var(--b-mute);min-height:40px;border-radius:999px;cursor:pointer}
.pswitch button.on{background:var(--b-panel);color:var(--b-fg)}
.pdark{border:1px solid var(--b-line);background:none;color:var(--b-fg);font:600 13px var(--f-ui);min-height:40px;padding:0 14px;border-radius:999px;cursor:pointer}
.pphone{--w:min(390px,100%);--h:min(800px,calc(100dvh - 24px));width:var(--w);height:var(--h);position:relative}
@media (max-width:430px){.pwrap{padding:0 0 32px}.pphone{--w:100%;--h:100dvh;border-radius:0;border-width:0}.phead,.pswitch{padding:0 8px;box-sizing:border-box}}
.pscr[hidden],.pov[hidden],.pview[hidden],[data-item][hidden]{display:none!important}
.pscr .botnav{display:flex!important}
.pscr .rail{display:none!important}
.pscr .topbar,.player .topbar{padding:0 12px!important}
.pscr .mast{padding:4px 16px 14px!important}
.pscr .pin{padding:0 16px!important}
.pscrollv{overflow-y:auto!important;overflow-x:hidden;-webkit-overflow-scrolling:touch}
.pscr .main.pscrollv{gap:12px;padding:0 16px 16px}
.player{position:absolute;inset:0;z-index:40;pointer-events:none;background:none!important}
.player .pov{pointer-events:auto}
.pov{position:absolute;inset:0}
.pov .rise{z-index:auto}
.pov .rise .main{padding:12px 16px 16px;gap:12px}
.pov .sheet{max-height:92%;min-height:50%;border-radius:var(--r-lg) var(--r-lg) 0 0!important;width:auto!important;height:auto!important}
.pov .ov{flex-direction:column!important;justify-content:flex-end!important;align-items:stretch!important}
.pov .sh-b{overflow-y:auto}
[data-go],[data-open],[data-close],[data-toast],[data-set],[data-remove],[data-check],[data-add],[data-submit],[data-step],[data-toggle],[data-pill],[data-dark]{cursor:pointer}
.botnav .c{position:relative}
/* working pieces */
.pf{display:flex;flex-direction:column;gap:6px}
.pin-i{font:16px/1.4 var(--f-ui);color:var(--ink);background:var(--card);border:1px solid var(--line);border-radius:var(--r-sm);min-height:52px;padding:12px 14px;width:100%;box-sizing:border-box;outline:0}
textarea.pin-i{resize:none}
.pin-i:focus{border-color:var(--acc);box-shadow:0 0 0 1px var(--acc)}
.pin-i::placeholder{color:var(--ink3)}
.perr{display:none;font-size:13px;color:var(--danger)}
.pf.bad .pin-i{border-color:var(--danger)}
.pf.bad .perr{display:block}
.psel{position:relative;padding-right:10px}
.psel select{appearance:none;-webkit-appearance:none;border:0;background:none;font:inherit;color:inherit;padding:0 2px 0 0;outline:0;cursor:pointer;max-width:220px}
.psel select option{color:#2C2A29}
.psearch input{flex:1;min-width:0;border:0;background:none;font:15px var(--f-ui);color:var(--ink);outline:0}
.pempty{padding:14px;margin:0}
.ptoast{position:absolute;left:50%;transform:translateX(-50%);bottom:84px;z-index:90;display:flex;align-items:center;gap:8px;min-height:48px;max-width:calc(100% - 32px);width:max-content;padding:6px 8px 6px 16px;border-radius:999px;background:#2C2A29;color:#fff;font-size:14px;box-shadow:0 10px 30px -8px rgba(0,0,0,.4)}
.ptoast button{height:34px;border:0;border-radius:999px;background:#fff;color:#2C2A29;font:700 13px var(--f-ui);padding:0 14px;cursor:pointer}
[data-item].done .t b{text-decoration:line-through;color:var(--ink3)}
.psample{border-bottom:1px dotted currentColor}
.pprice{color:var(--ink3)}
.pfoot{font:11px/1.4 var(--f-mono);letter-spacing:.06em;text-transform:uppercase;color:var(--b-mute);text-align:center;padding:0 8px}
.pnotes{align-self:stretch;font-size:14px;padding:0 8px}
.pnotes h2{font-size:16px;margin:12px 0 4px}
.pnotes ul,.pnotes ol{margin:0;padding-left:20px}
.pnotes li{margin:4px 0}
.pscr .wm{font-weight:800;letter-spacing:.15em;font-size:14px}
.pscr .ctx{font-weight:700}
.pphone .ffsw{align-self:flex-start}
.pphone .psearch{flex:none}
`;

const JS = `
(function(){
  var phone = document.querySelector('.pphone'), stack = [], last = null, toastT = null;
  var start = {}; document.querySelectorAll('.pscr').forEach(function(s){ var w = s.dataset.who; if (!(w in start) || s.dataset.first) start[w] = s.dataset.id; });
  var cur = Object.assign({}, start), who = Object.keys(start)[0];
  function $(id){ return document.getElementById(id); }
  function scr(id){ return document.querySelector('.pscr[data-id="' + id + '"]'); }
  function layerOf(p){ return p.closest('.player'); }
  function closeTop(){ var p = stack.pop(); if (p) p.hidden = true; }
  function closeAll(){ while (stack.length) closeTop(); }
  function show(id){ var s = scr(id); if (!s) return; closeAll(); document.querySelectorAll('.pscr').forEach(function(x){ x.hidden = x !== s; }); who = s.dataset.who; cur[who] = id;
    document.querySelectorAll('.pswitch button').forEach(function(b){ b.classList.toggle('on', b.dataset.who === who); }); var m = s.querySelector('.main'); if (m) m.scrollTop = 0; refresh(); }
  function openPanel(id){ var p = $(id); if (!p) return; var i = stack.indexOf(p); if (i >= 0) stack.splice(i, 1); p.hidden = false; p.style.zIndex = 50 + stack.length; stack.push(p); var m = p.querySelector('.main,.sh-b'); if (m) m.scrollTop = 0; refresh(); }
  function toast(text, undo){ var old = phone.querySelector('.ptoast'); if (old) old.remove(); clearTimeout(toastT); var t = document.createElement('div'); t.className = 'ptoast'; t.setAttribute('role', 'status');
    var sp = document.createElement('span'); sp.textContent = text; t.appendChild(sp); if (undo) { var b = document.createElement('button'); b.textContent = 'Undo'; b.onclick = function(){ undo(); t.remove(); refresh(); }; t.appendChild(b); }
    phone.appendChild(t); toastT = setTimeout(function(){ t.remove(); }, undo ? 5000 : 2600); }
  function refresh(){
    document.querySelectorAll('[data-count]').forEach(function(c){ var l = document.querySelector('[data-list="' + c.dataset.count + '"]'); if (!l) return; var q = '[data-item]' + (c.dataset.where ? '[data-s="' + c.dataset.where + '"]' : ''); c.textContent = l.querySelectorAll(q).length; });
    document.querySelectorAll('[data-empty]').forEach(function(e){ var l = document.querySelector('[data-list="' + e.dataset.empty + '"]'); if (!l) return; var n = 0; l.querySelectorAll('[data-item]').forEach(function(i){ if (!i.hidden) n++; }); e.hidden = n > 0; });
  }
  function valid(scope){ var ok = true; scope.querySelectorAll('[required]').forEach(function(f){ var bad = !f.value.trim(); f.closest('.pf').classList.toggle('bad', bad); if (bad && ok) f.focus(); if (bad) ok = false; }); return ok; }
  function after(t){ if (t.dataset.toast) toast(t.dataset.toast); if (t.dataset.then === 'close') closeTop(); }
  document.addEventListener('click', function(e){
    var t = e.target.closest('[data-who],[data-go],[data-open],[data-close],[data-dark],[data-toggle],[data-pill],[data-remove],[data-check],[data-add],[data-submit],[data-step],[data-set],[data-toast]'); if (!t) return;
    if (t.matches('select,input,textarea')) return;
    if (t.dataset.who) return show(cur[t.dataset.who]);
    if ('dark' in t.dataset) { var d = !document.body.classList.contains('pd'); document.body.classList.toggle('pd', d); document.querySelectorAll('.app').forEach(function(s){ if (s.classList.contains('pub') || s.classList.contains('hub')) return; s.classList.toggle('dark', d); s.classList.toggle('light', !d); });
      document.querySelectorAll('[data-dark]').forEach(function(b){ if (b.tagName === 'BUTTON') b.textContent = d ? 'Light' : 'Dark'; var s2 = b.querySelector('.sw2'); if (s2) s2.classList.toggle('on', d); }); return; }
    if ('submit' in t.dataset) { var sc = t.closest('.pov,.pscr'); if (!valid(sc)) return; }
    if (t.dataset.add) { var inp = $(t.dataset.src), tp = $(t.dataset.tpl), l = document.querySelector('[data-list="' + t.dataset.add + '"]'); if (!inp || !tp || !l) return; var v = inp.value.trim(); var f = inp.closest('.pf'); if (!v) { if (f) f.classList.add('bad'); inp.focus(); return; } if (f) f.classList.remove('bad');
      var d2 = document.createElement('div'); d2.innerHTML = tp.innerHTML.split('{{v}}').join(v.replace(/[&<>]/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]; })); var el = d2.firstElementChild; if (t.dataset.at === 'end') l.insertBefore(el, l.querySelector('[data-empty]')); else l.insertBefore(el, l.firstChild); inp.value = ''; }
    if ('toggle' in t.dataset) { var s3 = t.querySelector('.sw2') || t; var on = !s3.classList.contains('on'); s3.classList.toggle('on', on); t.setAttribute('aria-checked', on); }
    if (t.dataset.pill) { var g = t.closest('[data-pills]'); g.querySelectorAll('[data-pill]').forEach(function(x){ x.classList.toggle('on', x === t); }); document.querySelectorAll('[data-view^="' + g.dataset.pills + ':"]').forEach(function(v2){ v2.hidden = v2.dataset.view !== g.dataset.pills + ':' + t.dataset.pill; }); }
    if (t.dataset.step) { var nm = t.dataset.step.split(':')[0]; document.querySelectorAll('[data-stepview^="' + nm + ':"]').forEach(function(v3){ v3.hidden = v3.dataset.stepview !== t.dataset.step; }); }
    if (t.dataset.set) { var tg = $(t.dataset.set); if (tg) { tg.textContent = t.dataset.val; if (t.dataset.tone) tg.className = tg.className.replace(/\\b(ok|warn|bad|q|acc)\\b/g, '').trim() + ' ' + t.dataset.tone; var row = tg.closest('[data-item]'); if (row && t.dataset.sTo) row.dataset.s = t.dataset.sTo; } }
    if ('check' in t.dataset) { var it = t.closest('[data-item]'); if (it) { it.classList.toggle('done'); it.dataset.s = it.classList.contains('done') ? 'done' : 'open'; } }
    if (t.dataset.remove !== undefined && 'remove' in t.dataset) { var it2 = t.closest('[data-item]'); if (it2) { var par = it2.parentNode, nx = it2.nextSibling; it2.remove(); refresh(); toast(t.dataset.remove || 'Removed', function(){ par.insertBefore(it2, nx); }); } return; }
    if (t.dataset.go) return show(t.dataset.go), (t.dataset.toast && toast(t.dataset.toast));
    if (t.dataset.open) { openPanel(t.dataset.open); if (t.dataset.toast) toast(t.dataset.toast); return; }
    if ('close' in t.dataset) { closeTop(); if (t.dataset.toast) toast(t.dataset.toast); refresh(); return; }
    after(t); refresh();
  });
  document.addEventListener('input', function(e){ var f = e.target; if (f.dataset && f.dataset.filter) { var q = f.value.trim().toLowerCase(); var l = document.querySelector('[data-list="' + f.dataset.filter + '"]'); if (l) l.querySelectorAll('[data-item]').forEach(function(i){ i.hidden = q && i.textContent.toLowerCase().indexOf(q) < 0; }); refresh(); } var pf = f.closest && f.closest('.pf'); if (pf && f.value.trim()) pf.classList.remove('bad'); });
  document.addEventListener('change', function(e){ var s = e.target; if (s.tagName === 'SELECT' && s.dataset.views) document.querySelectorAll('[data-view^="' + s.dataset.views + ':"]').forEach(function(v){ v.hidden = v.dataset.view !== s.dataset.views + ':' + s.value; }); });
  document.addEventListener('keydown', function(e){ if (e.key === 'Escape') closeTop(); if (e.key === 'Enter' && e.target.dataset && e.target.dataset.enter) { e.preventDefault(); var b = $(e.target.dataset.enter); if (b) b.click(); } });
  show(cur[who]);
})();`;

const bar = (left, right) => `<div class="topbar">${left}<span class="sp"></span>${right}</div>`;
const navBar = (g, key, on, have) => (g.nav.length ? `<nav class="botnav">${g.nav.map((n) => `<div class="c${n === on ? ' on' : ''}" ${have.has(`${key}:${n}`) ? `data-go="${key}:${n}"` : 'aria-disabled="true" style="opacity:.4"'}>${ic(NAV_ICON[n] || 'circle')}<span>${SHORT[n] || n}</span></div>`).join('')}</nav>` : '');
const NAV_ICON = { Today: 'calendar-check', Guests: 'users', Suppliers: 'store', Hub: 'panels-top-left', Memories: 'images', Home: 'house', People: 'users', Discover: 'compass', Clients: 'users', 'Service cards': 'layout-list', Shop: 'store', Portfolio: 'images', Work: 'inbox', Money: 'banknote', Catalogue: 'layout-grid', Insights: 'chart-line' };

function panelHtml(p) {
  const title = `${p.title}`;
  if (p.kind === 'sheet') return `<div class="pov" id="${p.id}" data-kind="sheet" hidden><div class="ov"><div class="bd" data-close></div><div class="sheet"><div class="grab"></div><div class="sh-h"><h2>${title}</h2><span class="ib" data-close aria-label="Close">${ic('x')}</span></div><div class="sh-b">${p.body}</div>${p.footer ? `<div class="sh-f">${p.footer}</div>` : ''}</div></div></div>`;
  const lead = p.kind === 'page' ? `<span class="ib" data-close aria-label="Back">${ic('chevron-left')}</span>` : `<span class="ib" data-close aria-label="Close">${ic('x')}</span>`;
  return `<div class="pov" id="${p.id}" data-kind="${p.kind}" hidden><div class="rise"><div class="rb">${lead}<h2>${title}${p.sub ? `<small>${p.sub}</small>` : ''}</h2>${p.action || ''}</div><div class="main pscrollv">${p.body}</div>${p.footer ? `<div class="cta-bar">${p.footer}</div>` : ''}</div></div>`;
}

/** Load the modules (all in this folder, or only the named files) and build the page. Returns { html, problems, stats }. */
export async function assemble({ only = null, skip = null, foot = 'Prototype · 6 Dec · awaiting owner OK', notes = '' } = {}) {
  const files = (only || fs.readdirSync(HERE).filter((f) => /^(host|home|sup|user|guest|adm)-.*\.mjs$/.test(f) && !(skip && skip.test(f))).sort()).map((f) => path.resolve(HERE, f));
  const tabs = []; const panels = []; const problems = []; let pubFooter = '';
  for (const f of files) {
    let m; try { m = await import(pathToFileURL(f).href); } catch (e) { problems.push(`${path.basename(f)} does not load: ${String(e.message).slice(0, 120)}`); continue; }
    const key = Object.keys(GROUPS).find((k) => path.basename(f).startsWith(GROUPS[k].files));
    for (const t of [].concat(m.tab || [], m.tabs || [])) tabs.push({ ...t, group: t.group || key, file: path.basename(f) });
    for (const p of m.panels || []) panels.push({ ...p, group: key, file: path.basename(f) });
    if (key === 'user' && m.footer) pubFooter = m.footer; // the public footer, shown at the bottom of every public screen
  }
  const have = new Set(tabs.map((t) => `${t.group}:${t.name}`));
  const hasPanel = (id) => panels.some((p) => p.id === id);
  // Shared panels of the host's top bar. Chat comes from a module (id h-chat); the bell and the photo are here.
  const acct = (key) => ({ id: `${key}-account`, kind: 'sheet', group: key, title: key === 'sup' ? 'Lira Catering' : 'Carmina Reyes', body: `${rows(
    ...(have.has('home:Home') ? [K.a(row({ t: 'My Home', s: 'Every event you are part of', chev: true }), K.go('home:Home'))] : []),
    `<div class="frow" data-dark role="switch"><div class="l">Dark<small>Appearance</small></div><span class="sw2"></span></div>`,
    have.has('user:Front page') ? K.a(row({ t: 'Sign out', chev: true }), K.go('user:Front page')) : K.a(row({ t: 'Sign out', chev: true }), K.toast('This is a prototype: you stay signed in.', { then: 'close' })))}` });
  const bell = (key, lines) => ({ id: `${key}-bell`, kind: 'sheet', group: key, title: 'Notifications', body: rows(...lines.map(([t, s, to]) => K.a(row({ t, s, chev: true }), to))) });
  if (have.has('host:Today')) {
    panels.push(acct('h'), bell('h', [
      ['Lorna Villanueva is coming', 'Guests · 2 hours ago', K.go('host:Guests')],
      ['Hardin Florals sent a quote', 'Suppliers · today', K.go('host:Suppliers')],
      ['Your second payment to Lira Catering is due', 'Today · Dec 9', K.go('host:Today')],
      ['Three guests have not replied', 'Guests · yesterday', K.go('host:Guests')]]));
  }
  // The public menu (the ☰ of the public header): every public screen, the doors a visitor has, and Start an event.
  if (tabs.some((t) => t.group === 'user')) {
    const PUB = ['Front page', 'Features', 'Suppliers', 'Pricing', 'Articles', 'Help'];
    const door = (id, t, s2) => (hasPanel(id) ? [K.a(row({ t, s: s2, chev: true }), K.open(id))] : []);
    panels.push({ id: 'user-menu', kind: 'sheet', group: 'user', title: 'Menu', body: `${rows(
      ...PUB.filter((n) => have.has(`user:${n}`)).map((n) => K.a(row({ t: n === 'Front page' ? 'Home' : n, chev: true }), K.go(`user:${n}`))),
      ...door('user-for-suppliers', 'For suppliers', 'Open your shop on Setnayan'),
      ...door('user-sample', 'See a sample event', 'Carmina &amp; Paolo, with sample suppliers and money'))}
<div class="lab" style="margin-top:16px">Arriving by a link · prototype only</div>${rows(
      ...(have.has('guest:Event Hub') ? [K.a(row({ t: 'Open an invite as a guest', s: 'A guest never signs in: one link opens the Event Hub', chev: true }), K.go('guest:Event Hub'))] : []),
      ...door('g-links', 'Links people receive', 'Invite, join, crew, claim: one look'))}`,
      footer: hasPanel('user-start') ? K.a(K.btn('Start an event', { icon: 'plus', rank: 'main', cls: 'cta' }), K.open('user-start')) : '' });
  }
  if (have.has('sup:Today')) panels.push(...(hasPanel('sup-photo') ? [] : [acct('sup')]), bell('sup', [['Carmina &amp; Paolo asked about Dec 12', 'Clients · today', K.go('sup:Clients')], ['Your business permit ends soon', 'Shop · this week', K.go('sup:Shop')]]));
  const screens = tabs.map((t, n) => {
    const g = GROUPS[t.group]; const id = `${t.group}:${t.name}`;
    let top;
    if (t.group === 'host') top = bar(`${have.has('home:Home') ? `<span class="ib" data-go="home:Home" aria-label="Back to My Home">${ic('chevron-left')}</span>` : ''}<div class="ctx"><span>${K.SAMPLE.event}</span></div>`, `${hasPanel('h-chat') ? `<span class="ib" data-open="h-chat" aria-label="Chat">${ic('message-circle')}</span>` : ''}<span class="ib" data-open="h-bell" aria-label="Notifications">${ic('bell')}</span><span class="av" data-open="h-account">CR</span>`);
    else if (t.group === 'home') top = bar(`<span class="wm">SETNAYAN</span>`, `${hasPanel('home-notifications') ? `<span class="ib" data-open="home-notifications" aria-label="Notifications">${ic('bell')}</span>` : hasPanel('h-bell') ? `<span class="ib" data-open="h-bell" aria-label="Notifications">${ic('bell')}</span>` : ''}${hasPanel('home-photo') ? `<span class="av" data-open="home-photo">CR</span>` : hasPanel('h-account') ? `<span class="av" data-open="h-account">CR</span>` : ''}`);
    else if (t.group === 'sup') top = bar(`<span class="wm">SETNAYAN</span>`, `${hasPanel('sup-chats') ? `<span class="ib" data-open="sup-chats" aria-label="Chats">${ic('message-square')}</span>` : ''}<span class="ib" data-open="sup-bell" aria-label="Notifications">${ic('bell')}</span><span class="av" data-open="${hasPanel('sup-photo') ? 'sup-photo' : 'sup-account'}">LC</span>`);
    else if (t.group === 'adm') top = bar(`<span class="wm">SETNAYAN</span>`, `<span class="ffsw" role="group" aria-label="Focus or Full"><span${have.has('adm:Focus') ? ' data-go="adm:Focus"' : ''}${t.name === 'Focus' ? ' class="on"' : ''}>Focus</span><span${have.has('adm:Work') ? ' data-go="adm:Work"' : ''}${t.name === 'Focus' ? '' : ' class="on"'}>Full</span></span>${hasPanel('adm-photo') ? `<span class="av" data-open="adm-photo">AD</span>` : ''}`);
    else if (t.group === 'user') top = t.top || `<div class="pbar"><span class="ib menu-b" data-open="user-menu" aria-label="Menu">${ic('menu')}</span><span class="wm"${have.has('user:Front page') ? ' data-go="user:Front page"' : ''}>SETNAYAN</span><span class="sp"></span>${hasPanel('user-signin') ? `<span class="signin" data-open="user-signin">Sign in</span>` : ''}</div>`;
    else top = t.top || '';
    const mast = t.title ? `<div class="mast"><h1>${t.title}</h1>${t.actions ? `<div class="rowf">${t.actions}</div>` : ''}${t.sub ? `<div class="sub">${t.sub}</div>` : ''}</div>` : '';
    return `<div class="pscr app ${g.fam} light" data-id="${id}" data-who="${g.who}"${t.first || (t.group === 'host' && t.name === 'Today') || (t.group === 'user' && t.name === 'Front page') || (t.group === 'adm' && t.name === 'Focus') ? ' data-first="1"' : ''} hidden><div class="col">${top || mast ? `<div class="band">${top}${mast}</div>` : ''}${t.pin ? `<div class="pin">${t.pin}</div>` : ''}<div class="main pscrollv">${t.body}${t.group === 'user' && !t.noFooter ? pubFooter : ''}</div>${t.thumb ? `<div class="thumb">${t.thumb}</div>` : ''}${t.nav || ''}${t.noNav || (t.group === 'adm' && t.name === 'Focus') ? '' : navBar(g, t.group, t.name, have)}</div></div>`;
  });
  // One layer of panels per family, so a panel wears the colours of the person it belongs to.
  const layers = [...new Set(panels.map((p) => GROUPS[p.group === 'h' ? 'host' : p.group]?.fam || 'ev'))].map((fam) => `<div class="player app ${fam} light">${panels.filter((p) => (GROUPS[p.group === 'h' ? 'host' : p.group]?.fam || 'ev') === fam).map(panelHtml).join('')}</div>`).join('');
  const body = screens.join('') + layers;
  // Guards: every door leads somewhere, and no id is used twice.
  const ids = new Map(); for (const m of body.matchAll(/\sid="([^"]+)"/g)) ids.set(m[1], (ids.get(m[1]) || 0) + 1);
  for (const [id, n] of ids) if (n > 1) problems.push(`id "${id}" is used ${n} times`);
  for (const m of body.matchAll(/data-open="([^"]+)"/g)) if (!hasPanel(m[1])) problems.push(`a door opens "${m[1]}", which no module provides`);
  for (const m of body.matchAll(/data-go="([^"]+)"/g)) if (!have.has(m[1])) problems.push(`a door goes to "${m[1]}", which is not a screen`);
  for (const m of body.matchAll(/data-add="([^"]+)" data-src="([^"]+)" data-tpl="([^"]+)"/g)) { if (!body.includes(`data-list="${m[1]}"`)) problems.push(`add(): no list "${m[1]}"`); if (!ids.has(m[2])) problems.push(`add(): no input "${m[2]}"`); if (!ids.has(m[3])) problems.push(`add(): no template "${m[3]}"`); }
  for (const m of body.matchAll(/data-(?:set|enter)="([^"]+)"/g)) if (!ids.has(m[1])) problems.push(`set()/enter: no element "${m[1]}"`);
  for (const m of body.matchAll(/data-(?:filter|count|empty)="([^"]+)"/g)) if (!body.includes(`data-list="${m[1]}"`)) problems.push(`search/count: no list "${m[1]}"`);
  if (/https?:\/\//.test(body.replace(/xmlns="http:\/\/www\.w3\.org\/2000\/svg"/g, ''))) problems.push('an outside address is typed somewhere');
  const whos = [...new Set(tabs.map((t) => GROUPS[t.group].who))];
  const order = ['User', 'Host', 'Supplier', 'Admin'].filter((w) => whos.includes(w));
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>Simplified app prototype</title><style>${fontCss({ hub: true })}${CSS}${MAP_CSS}${P_CSS}</style></head><body>
<div class="pwrap">
<div class="phead"><h1>The simplified app</h1><button class="pdark" data-dark>Dark</button></div>
${order.length > 1 ? `<div class="pswitch" role="group" aria-label="Person">${order.map((w) => `<button data-who="${w}">${w}</button>`).join('')}</div>` : ''}
<div class="fr pphone">${body}</div>
<p class="pfoot">${foot}</p>
${notes}
</div>
<script>${JS}</script></body></html>`;
  return { html, problems: [...new Set(problems)], stats: { screens: tabs.length, panels: panels.length, byKind: panels.reduce((a, p) => ({ ...a, [p.kind]: (a[p.kind] || 0) + 1 }), {}), files: files.length } };
}
