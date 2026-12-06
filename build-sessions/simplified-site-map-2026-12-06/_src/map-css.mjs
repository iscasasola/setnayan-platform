// Site-map additions, on top of the template set's stylesheet (css.mjs). Board values only; nothing here is app code.
export const MAP_CSS = String.raw`
html{overflow-x:clip}
.lede{margin:0;color:var(--b-mute);max-width:70ch}
.mono{font:12px var(--f-mono)}
code{font:12px var(--f-mono);overflow-wrap:anywhere}
.est{font:10px/1 var(--f-mono);letter-spacing:.08em;text-transform:uppercase;color:var(--b-warn);border:1px solid currentColor;border-radius:4px;padding:3px 5px;white-space:nowrap;vertical-align:2px}

/* before → after: the today count sits small beside the target */
.ba{display:grid;grid-template-columns:minmax(0,1fr) auto minmax(0,1.4fr);gap:8px 16px;align-items:center;border-top:1px solid var(--b-line);border-bottom:1px solid var(--b-line);padding:16px 0;margin:16px 0 4px}
.ba .side b{display:block;font:11px/1 var(--f-mono);letter-spacing:.08em;text-transform:uppercase;color:var(--b-mute);font-weight:400;margin-bottom:8px}
.ba .big{font-size:30px;font-weight:700;letter-spacing:-.02em;line-height:1.08;font-variant-numeric:tabular-nums}
.ba .side.was .big{font-size:22px;color:var(--b-mute)}

.ba .side>span{display:block;font-size:14px;color:var(--b-mute);margin-top:4px}
.ba .arr{color:var(--b-mute)}
@media (max-width:720px){.ba{grid-template-columns:1fr}.ba .arr{transform:rotate(90deg);justify-self:start}}

/* the five ways a place opens */
.legend{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:0;margin:8px 0 0;border-bottom:1px solid var(--b-line)}
.legend>div{padding:12px 16px 14px 0;min-width:0}
.legend>div+div{border-left:1px solid var(--b-line);padding-left:16px}
.legend b{display:block;font-size:14px;margin:8px 0 2px}
.legend span{font-size:13px;color:var(--b-mute)}
.glyph{width:44px;height:64px;border:1.5px solid var(--b-fg);border-radius:8px;position:relative;overflow:hidden;background:var(--b-panel)}
.glyph i{position:absolute;left:0;right:0;display:block;background:var(--b-fg)}
.glyph.g-home i{bottom:0;height:9px;opacity:.85}
.glyph.g-sheet{background:var(--b-chip)}.glyph.g-sheet i{bottom:0;height:34px;border-radius:6px 6px 0 0;background:var(--b-panel);border-top:1.5px solid var(--b-fg)}
.glyph.g-rise i{inset:0;background:var(--b-panel);border-top:9px solid var(--b-fg)}
.glyph.g-link{border-style:dashed}.glyph.g-link i{bottom:0;height:34px;border-radius:6px 6px 0 0;background:var(--b-panel);border-top:1.5px solid var(--b-acc)}
.glyph.g-fwd{border-style:dashed;border-color:var(--b-mute);display:grid;place-items:center;font:11px var(--f-mono);color:var(--b-acc)}
@media (max-width:900px){.legend{grid-template-columns:1fr 1fr}.legend>div{border-top:1px solid var(--b-line)}.legend>div+div{border-left:0;padding-left:0}.legend>div:nth-child(even){border-left:1px solid var(--b-line);padding-left:16px}}

/* six people, one home each */
.people{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:0;margin-top:12px;border-top:1px solid var(--b-line)}
.person{min-width:0;padding:16px 16px 20px 0;border-bottom:1px solid var(--b-line)}
.person+.person{border-left:1px solid var(--b-line);padding-left:16px}
.person h3{font-size:19px;font-weight:700;letter-spacing:-.01em;margin:0}
.person .open{display:inline-flex;align-items:center;min-height:44px;font-size:13px;font-weight:600;color:var(--b-acc);text-underline-offset:3px}
.person .then{font-size:13px;color:var(--b-mute);margin:0 0 12px;min-height:3.2em}
.person .then b{font:700 15px/1 var(--f-ui);color:var(--b-mute);font-variant-numeric:tabular-nums}
.person .mini{zoom:.5;margin:0 0 24px}
.person .mini .fr{border-width:2px;border-radius:44px}
.facts{margin:0;font-size:13px}
.facts dt{font:10px/1 var(--f-mono);letter-spacing:.08em;text-transform:uppercase;color:var(--b-mute);margin:12px 0 4px}
.facts dd{margin:0}
.facts dd.n{font-variant-numeric:tabular-nums}
@media (max-width:1279px){.people{grid-template-columns:repeat(3,minmax(0,1fr))}.person:nth-child(3n+1){border-left:0;padding-left:0}}
@media (max-width:759px){
  .people{grid-template-columns:1fr}
  .person,.person+.person{border-left:0;padding-left:0;display:grid;grid-template-columns:164px minmax(0,1fr);gap:0 12px;align-items:start}
  .person>header,.person>.then{grid-column:1/-1}
  .person .mini{zoom:.42;margin:0}
  .person .then{min-height:0}
  .facts dt:first-child{margin-top:0}
}
.person>header{display:flex;align-items:baseline;justify-content:space-between;gap:8px;flex-wrap:wrap}

/* what lives where: one list per tab */
.grp{border-top:1px solid var(--b-fg);padding:14px 0 6px;margin-top:20px}
.grp>summary{list-style:none;cursor:pointer;display:flex;flex-wrap:wrap;gap:4px 12px;align-items:baseline;min-height:44px}
.grp>summary::-webkit-details-marker{display:none}
.grp>summary h3{font-size:19px;font-weight:700;letter-spacing:-.01em;margin:0}
.grp>summary .cnt{font:12px var(--f-mono);color:var(--b-mute)}
.grp>summary:focus-visible{outline:2px solid var(--b-acc);outline-offset:2px}
.grp>p{margin:0 0 8px;color:var(--b-mute);font-size:14px;max-width:70ch}
.sub{font:11px/1 var(--f-mono);letter-spacing:.08em;text-transform:uppercase;color:var(--b-mute);margin:16px 0 0;padding-bottom:8px}
.ul{list-style:none;margin:0;padding:0}
.ul li{display:grid;grid-template-columns:minmax(0,54ch) 58px minmax(0,1fr);gap:2px 16px;padding:8px 0;border-top:1px solid var(--b-line);align-items:baseline;font-size:13px}

.ul li>code:first-child{color:var(--b-fg)}
.ul .why{color:var(--b-mute);min-width:0}
.ul .why code{color:var(--b-fg)}
.ul .if{display:block;color:var(--b-warn)}
.k{font:10px/1 var(--f-mono);letter-spacing:.06em;text-transform:uppercase;color:var(--b-mute);border:1px solid var(--b-line);border-radius:4px;padding:4px 5px;justify-self:start;white-space:nowrap}
.k.k-home{color:var(--b-panel);background:var(--b-fg);border-color:var(--b-fg)}
.k.k-sheet,.k.k-rise,.k.k-view{color:var(--b-fg);border-color:var(--b-mute)}
.k.k-fwd,.k.k-merge{color:var(--b-acc);border-color:currentColor}
.k.k-inner,.k.k-held{border-style:dashed}
@media (max-width:900px){.ul li{grid-template-columns:minmax(0,1fr) auto}.ul .why{grid-column:1/-1}}
.keys{display:grid;grid-template-columns:repeat(auto-fill,minmax(270px,1fr));gap:8px 24px;margin:12px 0 0;padding:0;list-style:none;font-size:13px;color:var(--b-mute)}
.keys li{display:grid;grid-template-columns:58px minmax(0,1fr);gap:8px;align-items:baseline}
.tally{display:flex;flex-wrap:wrap;gap:4px 20px;font-size:14px;margin:8px 0 0}
.tally b{font-variant-numeric:tabular-nums}
.flowhead{display:flex;flex-wrap:wrap;gap:8px 12px;align-items:baseline}
.wl{font:11px/1 var(--f-mono);letter-spacing:.06em;text-transform:uppercase;padding:5px 7px;border-radius:4px;border:1px solid var(--b-fg);white-space:nowrap}
.sn{display:inline-grid;place-items:center;width:22px;height:22px;border-radius:99px;background:var(--b-fg);color:var(--b-panel);font:700 12px/1 var(--f-ui);margin-right:6px;vertical-align:1px}
.cap code{font-size:11px}

/* an approved drawing, shown as it is; and the grey placeholder where none exists */
.ap img{display:block;border:1px solid var(--b-line);border-radius:26px;background:var(--b-chip);height:auto}
.ap.wide img{border-radius:10px}
.cap .ok,.cap .warn,.person .ok,.person .warn{font:10px/1 var(--f-mono);letter-spacing:.06em;text-transform:uppercase;border:1px solid currentColor;border-radius:4px;padding:3px 5px;margin-left:6px;white-space:nowrap;vertical-align:1px}
.cap .ok,.person .ok{color:var(--b-ok)}
.cap .warn,.person .warn{color:var(--b-warn)}
.person .ok,.person .warn{margin-left:0;white-space:normal;display:inline-block;line-height:1.3}
.noap{display:grid;place-items:center;border:1px dashed var(--b-mute);border-radius:26px;background:var(--b-chip);color:var(--b-mute);font:11px var(--f-mono);letter-spacing:.06em;text-transform:uppercase;text-align:center;padding:16px}
.person .mini-ap{display:block;border:1px solid var(--b-line);border-radius:22px;background:var(--b-chip);height:auto;margin:0 0 12px}
.person .noap.m{width:187px;height:380px;border-radius:22px;margin:0 0 12px}
.ruled{list-style:none;margin:0;padding:0}
.ruled li{display:grid;grid-template-columns:86px minmax(0,1fr);gap:4px 16px;padding:10px 0;border-top:1px solid var(--b-line);font-size:14px}
.ruled li>span:first-child{font:11px var(--f-mono);color:var(--b-ok);text-transform:uppercase;letter-spacing:.04em}
@media (max-width:759px){.person .mini-ap{width:164px}.person .noap.m{width:164px;height:330px}}

/* done homes, shown small */
.ap.sm img{border-radius:16px}
.ap.sm.wide img{border-radius:8px}
.cap .ok.d{margin-left:0}
/* the pages that are still old */
.ol{list-style:none;margin:0;padding:0}
.ol li{display:grid;grid-template-columns:minmax(0,1.25fr) minmax(0,1.3fr) minmax(0,1fr) minmax(0,1fr) minmax(0,1.35fr);gap:4px 20px;padding:10px 0;border-top:1px solid var(--b-line);align-items:start;font-size:13px}
.ol li.hd{font:10px/1 var(--f-mono);letter-spacing:.08em;text-transform:uppercase;color:var(--b-mute);padding:8px 0;border-top:0}
.ol li>*{min-width:0}
.ol .what,.ol .lay{color:var(--b-mute)}
.ol .lay b{color:var(--b-fg);font-weight:600}
.ol .lb{display:none;font:10px/1 var(--f-mono);letter-spacing:.08em;text-transform:uppercase;color:var(--b-mute);margin:6px 0 3px}
.ol .fo .k{margin-left:6px}
.dz{font:10px/1 var(--f-mono);letter-spacing:.06em;text-transform:uppercase;border:1px solid currentColor;border-radius:4px;padding:3px 5px;display:inline-block;line-height:1.3;margin-bottom:3px}
.dz.yes{color:var(--b-ok)}.dz.pat{color:var(--b-warn)}.dz.no{color:var(--b-acc);background:transparent}.dz.un{color:var(--b-mute);border-style:dashed}
@media (max-width:1000px){.ol li{grid-template-columns:1fr}.ol li.hd{display:none}.ol .lb{display:block}}
.tal{display:flex;flex-wrap:wrap;gap:6px 20px;font-size:14px;margin:8px 0 0}
.tal b{font-variant-numeric:tabular-nums}
.sw.pfs{flex-wrap:wrap;border-radius:22px}
.sw.pfs label{min-height:38px;padding:0 14px}
#pf-all:checked~.pfs label[for=pf-all],#pf-visitor:checked~.pfs label[for=pf-visitor],#pf-guest:checked~.pfs label[for=pf-guest],#pf-host:checked~.pfs label[for=pf-host],#pf-supplier:checked~.pfs label[for=pf-supplier],#pf-admin:checked~.pfs label[for=pf-admin]{background:var(--b-panel);color:var(--b-fg)}
#pf-visitor:checked~.psec:not(.ps-visitor),#pf-guest:checked~.psec:not(.ps-guest),#pf-host:checked~.psec:not(.ps-host),#pf-supplier:checked~.psec:not(.ps-supplier),#pf-admin:checked~.psec:not(.ps-admin){display:none}
.psec{margin-top:28px}
.psec>h2{font-size:22px;font-weight:700;letter-spacing:-.015em;margin:0}
details.rest>summary{cursor:pointer;min-height:44px;display:flex;align-items:center;gap:8px;font-weight:600}
.first{display:block;border:1px solid var(--b-fg);border-radius:12px;padding:16px;text-decoration:none;margin:20px 0 0;max-width:720px}
.first b{font-size:19px;display:block}.first span{color:var(--b-mute);font-size:14px}

/* a drawn old screen */
.scr{border-top:1px solid var(--b-line);padding:20px 0 8px;margin-top:20px}
.scr h3{font-size:19px;font-weight:700;letter-spacing:-.01em;margin:0}
.facts.two{display:grid;grid-template-columns:minmax(0,180px) minmax(0,1fr);gap:8px 20px;max-width:900px;margin-top:4px}
.facts.two dt{margin:2px 0 0}
.facts.two ul{margin:0;padding-left:18px}
.facts.two dd,.facts.two dt{min-width:0}
.facts.two .mono,.facts.two code,.facts.two li,.notes li,.scr h3{overflow-wrap:anywhere}
.scr .flowhead{min-width:0}
.flowhead .ok,.flowhead .warn{font:10px/1.3 var(--f-mono);letter-spacing:.06em;text-transform:uppercase;border:1px solid currentColor;border-radius:4px;padding:3px 5px}
.flowhead .ok{color:var(--b-ok)}.flowhead .warn{color:var(--b-warn)}
.apfrom{margin:8px 0 0;padding:8px 12px;border-left:2px solid var(--b-ok);font-size:13px;line-height:1.5;color:var(--b-mute);max-width:880px;overflow-wrap:anywhere}
.apfrom b{color:var(--b-fg)}
.apfrom.re{border-left-color:var(--b-warn)}
/* the record layout's own rules, copied from PR #8811 (layouts-a.mjs, LA_CSS) */
@container (min-width:600px){.row.la-on,.fold.la-on{background:var(--tile)}}
.la-it{display:flex;align-items:center;gap:12px;padding:8px 0}
.la-it+.la-it{border-top:1px solid var(--line)}
.la-it .t{flex:1;min-width:0}
.la-it .t b{display:block;font-weight:600;font-size:14px}
.la-it .t>span{display:block;font-size:13px;color:var(--ink3)}
.la-head{margin-top:10px;flex-wrap:wrap;row-gap:10px;color:var(--ink)}
.la-folds>.fold-b{border-top:0}
.la-folds .fold>svg,.la-folds .fold>span>svg{color:var(--ink3)}
.kv b small,.kv small{font-weight:400;color:var(--ink3);font-size:12px}
.kv b{text-align:right}
/* admin drawings: Focus | Full and two-or-three view pills; the entity map */
.ffsw{display:inline-flex;flex:none;background:var(--sec);border-radius:999px;padding:3px;font-size:13px;font-weight:600}
.ffsw span{padding:7px 12px;border-radius:999px;color:var(--ink3);white-space:nowrap}
.ffsw .on{background:var(--card);color:var(--ink)}
.ugstage{display:flex;flex-direction:column;gap:12px;flex:1;min-height:0}
@container (min-width:1000px){.ugstage{flex-direction:row}.ugstage .ugc{flex:1}.ugstage .ugcard{width:340px;flex:none}}
.ugc{position:relative;min-height:300px;border:1px solid var(--line);border-radius:var(--r-sm);background:var(--card);overflow:hidden}
.ugc svg{position:absolute;inset:0;width:100%;height:100%}
.ugc line{stroke:var(--ink3);stroke-width:1;vector-effect:non-scaling-stroke;opacity:.55}
.ugc line.ok{stroke:var(--ok);opacity:1;stroke-width:1.5}
.ugn{position:absolute;transform:translate(-50%,-50%);display:flex;flex-direction:column;align-items:center;gap:2px;padding:6px 10px;border-radius:var(--r-sm);background:var(--page);border:1px solid var(--line);font-size:12px;white-space:nowrap}
.ugn b{font-weight:600}
.ugn span{color:var(--ink3);font-size:11px}
.ugn.on{border-color:var(--ink);box-shadow:0 0 0 1px var(--ink)}
.ans{font-weight:600;color:var(--b-ok)}
.flowhead .warn+.warn,.flowhead .ok+.warn{margin-left:0}
@media (max-width:720px){.facts.two{grid-template-columns:minmax(0,1fr);gap:2px}.facts.two dt{margin-top:10px}}

/* ───────── inside the frames ───────── */
.kt{font:10px/1 var(--f-mono);letter-spacing:.08em;text-transform:uppercase;color:var(--ink3);border:1px solid var(--line);border-radius:4px;padding:3px 5px;flex:none}
.surface{flex:1;min-height:120px;border:1px dashed var(--ink3);border-radius:var(--r-md);display:grid;place-items:center;text-align:center;font-size:13px;color:var(--ink3);padding:16px}
.seat{display:inline-flex;align-items:center;gap:6px;font-size:12px;font-weight:600;color:var(--ink2);border:1px solid var(--line);border-radius:4px;padding:3px 6px}
/* public top bar, target: five links and ONE Start */
.pub .pbar .lk{margin-left:24px}
.pub .start-s{display:inline-flex;align-items:center;height:40px;padding:0 16px;border-radius:999px;background:var(--acc);color:var(--on-acc);font-size:14px;font-weight:600;margin-left:8px}
.pub .signin.q{box-shadow:none;padding:0 8px;font-weight:500;color:var(--ink2)}
.inp .ph{background:none;border-radius:0;overflow:visible}
/* chat thread: one template, every seat */
.thread{flex:1;min-height:0;display:flex;flex-direction:column;gap:10px;padding:12px 16px;overflow:hidden;justify-content:flex-end}
.bub{max-width:78%;padding:10px 14px;border-radius:18px;background:var(--card);border:1px solid var(--line);font-size:15px;align-self:flex-start}
.bub.me{align-self:flex-end;background:var(--tile);border-color:transparent}
.ccard{align-self:stretch;background:var(--card);border:1px solid var(--line);border-radius:var(--r-md);padding:14px;display:flex;flex-direction:column;gap:10px}
.ccard .top{display:flex;align-items:baseline;gap:8px}
.ccard .top b{flex:1;font-size:15px}
.compose{flex:none;display:flex;gap:8px;padding:8px 16px 12px;align-items:center}
/* letter (an email, drawn plainly) and a slip (a receipt) */
.letter{flex:none;background:var(--card);border:1px solid var(--line);border-radius:var(--r-md);margin:16px;padding:18px;display:flex;flex-direction:column;gap:12px;font-size:15px}
.letter .from{font-size:12px;color:var(--ink3)}
.slip{background:var(--card);border:1px solid var(--line);border-radius:var(--r-md);padding:18px;display:flex;flex-direction:column;gap:4px}
.slip .wm{font-weight:800;letter-spacing:.15em;font-size:13px;margin-bottom:8px}
.slip .amt{font-size:30px;font-weight:700;letter-spacing:-.02em;line-height:1.08;margin:4px 0 8px}
/* Public pages in dark: light only today (K2.4). When dark is added the house standard names the EVENTS family, with the glow
   on the hero's text block or, on a page with no hero, on its top block (.band). These are the events dark values of css.mjs. */
.app.pub.dark{--page:#121110;--card:#1C1A16;--tile:#26231E;--wash:#302C26;--ink:#F7F4EE;--ink2:#D2CCC1;--ink3:#A49E93;--line:rgb(247 244 238/.16);
  --acc:#EE8456;--on-acc:#1A120C;--acc-word:#F2A07D;--link:#9DB2CE;--ok:#6FCF97;--warn:#F0B45A;--danger:#F2817A;
  --sec:#302C26;--scrim:rgb(0 0 0/.55);--glass:rgb(28 26 22/.9);--shadow:none;
  --glow:radial-gradient(120% 95% at 88% -8%,rgb(238 132 86/.4) 0%,rgb(238 132 86/0) 58%),radial-gradient(90% 70% at -10% 110%,rgb(203 167 102/.16) 0%,rgb(203 167 102/0) 60%)}
.app.pub.dark .hero{background:var(--glow),var(--card);border:1px solid var(--line)}
.app.pub.dark .signin{color:var(--ink)}
.slip.paper{background:#fff;color:#1f1f1f;border-color:#c9c9c9;border-radius:0;--ink3:#666;--line:#d9d9d9}
`;
