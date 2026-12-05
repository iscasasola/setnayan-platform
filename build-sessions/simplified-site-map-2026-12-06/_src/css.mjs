// Copied unchanged from build-sessions/house-templates-2026-12-06/_src/css.mjs (PR #8811): the one stylesheet of the template set.
// The one stylesheet every board inlines. Values are the SHIPPED tokens
// (apps/web/app/globals.css "ONE COLOUR SET, BY JOB", supplier-look.css, admin-look.css)
// and HOUSE_DESIGN_STANDARD Parts B–F, I, K. Drawings only: literal values live here, never in app code.
export const CSS = String.raw`
/* layout: a drawing board. Frames are real, fluid screens (container queries), stamped at K5 widths. */
:root{
  --b-bg:#E9E6E1;--b-panel:#F5F3EF;--b-fg:#24211F;--b-mute:#655F58;--b-line:#D5CFC5;--b-acc:#9D3F1E;--b-chip:#DDD8CF;--b-ok:#2B744A;--b-warn:#8A5300;
  --f-ui:"Hanken Grotesk",ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;
  --f-mono:"Space Mono",ui-monospace,SFMono-Regular,Menlo,monospace;
  --f-hub:"Cormorant Garamond",Georgia,"Times New Roman",serif;
  /* motion: 5 speeds + 1 loop, 2 easings (MOTION_STANDARD § 0) */
  --tap:100ms;--quick:200ms;--release:280ms;--move:320ms;--rise:700ms;--sheen:1400ms;
  --settle:cubic-bezier(.2,.8,.2,1);
  --spring:linear(0,0.062,0.204,0.379,0.551,0.704,0.827,0.919,0.983,1.022,1.042,1.05,1.048,1.042,1.034,1.025,1.017,1.01,1.005,1.002,0.999,0.998,0.998,0.998,0.998,0.998,1);
  /* radius by job (--m-r-*): xs 4 · sm 8 · md 12 · lg 22 · full 999 */
  --r-xs:4px;--r-sm:8px;--r-md:12px;--r-lg:22px;--r-full:999px;
}
@media (prefers-color-scheme:dark){:root:not([data-theme="light"]){--b-bg:#0B0A09;--b-panel:#161412;--b-fg:#F3EFE8;--b-mute:#A49E93;--b-line:#2F2B26;--b-acc:#F2A07D;--b-chip:#24201C;--b-ok:#6FCF97;--b-warn:#F0B45A;color-scheme:dark}}
:root[data-theme="dark"]{--b-bg:#0B0A09;--b-panel:#161412;--b-fg:#F3EFE8;--b-mute:#A49E93;--b-line:#2F2B26;--b-acc:#F2A07D;--b-chip:#24201C;--b-ok:#6FCF97;--b-warn:#F0B45A;color-scheme:dark}
*{box-sizing:border-box}
body{background:var(--b-bg);color:var(--b-fg);font:15px/1.45 var(--f-ui);margin:0;-webkit-text-size-adjust:100%}
.wrap{max-width:1500px;margin:0 auto;padding-block:20px 72px;padding-left:max(16px,env(safe-area-inset-left,0px));padding-right:max(16px,env(safe-area-inset-right,0px))}
a{color:inherit}
.crumb{font:12px/1 var(--f-mono);color:var(--b-mute);text-decoration:none;display:inline-flex;gap:6px;align-items:center;min-height:44px}
.bh{display:flex;flex-wrap:wrap;gap:8px 16px;align-items:flex-end;margin:0 0 12px}
.bh h1{font-size:30px;line-height:1.08;letter-spacing:-.02em;font-weight:700;margin:0;text-wrap:balance}
.bh p{margin:0;color:var(--b-mute);max-width:62ch}
.tag{font:11px/1 var(--f-mono);letter-spacing:.06em;text-transform:uppercase;padding:6px 8px;border-radius:4px;border:1px solid var(--b-line);color:var(--b-mute);white-space:nowrap}
.tag.draft{color:var(--b-warn);border-color:currentColor}
.tag.ok{color:var(--b-ok);border-color:currentColor}
.r0{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));border-top:1px solid var(--b-line);border-bottom:1px solid var(--b-line);margin:12px 0 4px}
.r0>div{padding:12px 16px 12px 0;min-width:0}
.r0>div+div{border-left:1px solid var(--b-line);padding-left:16px}
.r0 b{display:block;font:11px/1 var(--f-mono);letter-spacing:.08em;text-transform:uppercase;color:var(--b-mute);margin-bottom:6px;font-weight:400}
.r0 span{font-size:14px}
.r0 code,.notes code,.cap code,.map code{font:12px var(--f-mono);overflow-wrap:anywhere}
@media (max-width:720px){.r0{grid-template-columns:1fr}.r0>div+div{border-left:0;border-top:1px solid var(--b-line);padding-left:0}}
/* the one switch per drawing: Proposed / Now / Notes (no script) */
.swi{position:absolute;opacity:0;pointer-events:none}
.sw{display:inline-flex;background:var(--b-chip);border-radius:999px;padding:3px;margin:16px 0 8px}
.sw label{min-height:38px;padding:0 16px;display:flex;align-items:center;border-radius:999px;font-weight:600;font-size:14px;cursor:pointer;color:var(--b-mute)}
#v-p:checked~.sw label[for=v-p],#v-n:checked~.sw label[for=v-n],#v-o:checked~.sw label[for=v-o]{background:var(--b-panel);color:var(--b-fg)}
.swi:focus-visible~.sw{outline:2px solid var(--b-acc);outline-offset:2px}
.view{display:none}
#v-p:checked~.vp,#v-n:checked~.vn,#v-o:checked~.vo{display:block}
.sec{margin:28px 0 0}
.sec>h2{font-size:19px;font-weight:700;letter-spacing:-.01em;margin:0 0 2px}
.sec>p{margin:0 0 12px;color:var(--b-mute);max-width:70ch;font-size:14px}
.strip{display:flex;gap:20px;overflow-x:auto;padding:4px 2px 14px;align-items:flex-start;scrollbar-width:thin}
.fig{margin:0;flex:none}
.cap{font-size:13px;margin-top:8px;max-width:var(--capw,390px);color:var(--b-mute)}
.cap b{color:var(--b-fg);font-weight:700}
.cap i{font:11px var(--f-mono);font-style:normal;letter-spacing:.04em;text-transform:uppercase;margin-left:6px}
.notes{max-width:78ch}
.notes h3{font-size:15px;margin:20px 0 6px}
.notes ul{margin:0;padding-left:18px}.notes li{margin:4px 0}
.map{width:100%;border-collapse:collapse;font-size:14px}
.map th{font:11px/1 var(--f-mono);letter-spacing:.08em;text-transform:uppercase;color:var(--b-mute);text-align:left;font-weight:400;padding:8px 12px 8px 0;border-bottom:1px solid var(--b-line)}
.map td{padding:10px 12px 10px 0;border-bottom:1px solid var(--b-line);vertical-align:top}
.map td:first-child{font-weight:600;white-space:nowrap}
.tw{overflow-x:auto}
.now{display:flex;gap:20px;overflow-x:auto;padding-bottom:12px}
.now figure{margin:0;flex:none;width:280px}
.now img{width:100%;border-radius:12px;border:1px solid var(--b-line);display:block}
.idx{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:0 24px}
.idx a{display:grid;grid-template-columns:auto 1fr;gap:2px 12px;padding:12px 0;border-bottom:1px solid var(--b-line);text-decoration:none;min-height:44px;align-items:baseline}
.idx a b{font-weight:700}.idx a i{font:11px var(--f-mono);font-style:normal;color:var(--b-mute)}.idx a span{grid-column:2;color:var(--b-mute);font-size:13px}

/* ───────── frames ───────── */
.fr{position:relative;overflow:hidden;flex:none;width:var(--w);height:var(--h);border-radius:26px;border:1px solid var(--b-line);container-type:inline-size;background:#000}
.fr.wide{border-radius:10px}
.fz{zoom:.5}
.fz .fr{border-radius:16px;border-width:2px}

/* ───────── colour families (shipped values, by job) ───────── */
.app{--page:#F7F5F4;--card:#FFFFFF;--tile:#F4F2EC;--wash:#EDEAE0;--ink:#2C2A29;--ink2:#3A382F;--ink3:#6E6A62;--line:#E1DCD1;
  --acc:#C24E25;--on-acc:#FFFFFF;--acc-word:#9D3F1E;--link:#3B4E67;--ok:#2B744A;--warn:#965A00;--danger:#B3261E;
  --sec:rgb(44 42 41/.06);--scrim:rgb(44 42 41/.42);--glow:none;--band:transparent;--glass:rgb(255 255 255/.9);
  --shadow:0 40px 80px -30px rgba(30,26,18,.28),0 10px 30px -8px rgba(30,26,18,.10)}
.app.dark{--page:#121110;--card:#1C1A16;--tile:#26231E;--wash:#302C26;--ink:#F7F4EE;--ink2:#D2CCC1;--ink3:#A49E93;--line:rgb(247 244 238/.16);
  --acc:#EE8456;--on-acc:#1A120C;--acc-word:#F2A07D;--link:#9DB2CE;--ok:#6FCF97;--warn:#F0B45A;--danger:#F2817A;
  --sec:#302C26;--scrim:rgb(0 0 0/.55);--glass:rgb(28 26 22/.9);--shadow:none;
  --glow:radial-gradient(120% 95% at 88% -8%,rgb(238 132 86/.4) 0%,rgb(238 132 86/0) 58%),radial-gradient(90% 70% at -10% 110%,rgb(203 167 102/.16) 0%,rgb(203 167 102/0) 60%)}
.app.sup{--page:#EEF2F8;--tile:#D9E6FF;--wash:#D9E6FF;--ink:#101B30;--ink2:#566275;--ink3:#6B7789;--line:#E1E7F0;
  --acc:#1F5FD6;--acc-word:#1553B0;--link:#175AB9;--warn:#8A5A00;--sec:#D9E6FF;--scrim:rgb(16 27 48/.42)}
.app.sup.dark{--page:#0B1F4D;--card:#152854;--tile:#1F315B;--wash:#283A62;--ink:#EEF2F8;--ink2:#B4BECE;--ink3:#9AA6B9;--line:rgb(238 242 248/.16);
  --acc:#F2B86B;--on-acc:#0B1F4D;--acc-word:#F2B86B;--link:#7DB1FF;--sec:#283A62;--scrim:rgb(0 0 0/.55);--glass:rgb(21 40 84/.9);
  --glow:radial-gradient(120% 95% at 88% -8%,rgb(31 95 214/.4) 0%,rgb(31 95 214/0) 58%),radial-gradient(90% 70% at -10% 110%,rgb(242 184 107/.16) 0%,rgb(242 184 107/0) 60%)}
.app.adm{--page:#F5F5F5;--tile:#F0F0F0;--wash:#E8E8E8;--ink:#1F1F1F;--ink2:#3D3D3D;--ink3:#666666;--line:#E0E0E0;--sec:rgb(31 31 31/.06);--scrim:rgb(31 31 31/.42)}
.app.adm.dark{--page:#0E0E0E;--card:#1A1A1A;--tile:#242424;--wash:#2E2E2E;--ink:#F5F5F5;--ink2:#D0D0D0;--ink3:#A3A3A3;--line:rgb(245 245 245/.16);--sec:#2E2E2E;--scrim:rgb(0 0 0/.55);--glass:rgb(26 26 26/.9);--glow:none}
/* public website (HOUSE H1): light only today */
.app.pub{--page:#FFFFFF;--tile:#F7F3EA;--wash:#F3ECDF;--ink:#2C2A29;--ink2:#6E6A62;--ink3:#8A857B;--line:#E1DCD1;--sec:#F2ECE0;--scrim:rgba(24,19,17,.78)}
/* guest Event Hub: the theme is COUPLE DATA (lib/hub-theme-tokens.ts). Sample theme shown; never the app look, never the glow */
.app.hub{--page:#FBF0E4;--card:#FFFAF3;--tile:#F3E4D2;--wash:#F3E4D2;--ink:#261A0E;--ink2:#4A3A2A;--ink3:#6F5B47;--line:rgb(38 26 14/.16);
  --acc:#8B5333;--on-acc:#FFFFFF;--acc-word:#7A4628;--link:#7A4628;--sec:rgb(38 26 14/.07);--scrim:rgb(38 26 14/.42);--glow:none;--glass:rgb(255 250 243/.9)}
.app.hub.t2{--page:#EEF3F8;--card:#F8FBFD;--tile:#DDE6EE;--wash:#DDE6EE;--ink:#171D23;--ink2:#34404B;--ink3:#566573;--line:rgb(23 29 35/.16);--acc:#253039;--acc-word:#253039;--link:#253039;--sec:rgb(23 29 35/.07);--glass:rgb(248 251 253/.9)}

/* ───────── the shell: one <main>, rail ≥1024, bottom nav below ───────── */
.app{position:absolute;inset:0;display:flex;background:var(--page);color:var(--ink);font:15px/1.4 var(--f-ui);overflow:hidden;-webkit-user-select:none;user-select:none;text-align:left}
.app *{box-sizing:border-box}
.app h1,.app h2,.app h3,.app p{margin:0}
.app svg{flex:none;display:block}
.num{font-variant-numeric:tabular-nums}
.rail{display:none;width:256px;flex:none;flex-direction:column;gap:2px;padding:16px 12px;border-right:1px solid var(--line);background:var(--page)}
.rail .wm{font-weight:800;letter-spacing:.15em;font-size:15px;padding:8px 12px 16px}
.rail a,.rail .ri{display:flex;align-items:center;gap:12px;min-height:44px;padding:0 12px;border-radius:var(--r-sm);color:var(--ink2);text-decoration:none;font-weight:500}
.rail .on{background:var(--wash);color:var(--ink);font-weight:700}
.rail .sp{flex:1}
.rail .who{display:flex;gap:10px;align-items:center;padding:8px 12px;border-top:1px solid var(--line);margin-top:8px;font-size:13px;color:var(--ink2)}
.col{flex:1;min-width:0;display:flex;flex-direction:column;position:relative}
.band{background:var(--glow),var(--band);flex:none}
.topbar{height:56px;display:flex;align-items:center;gap:8px;padding:0 16px}
.topbar .wm{font-weight:800;letter-spacing:.15em;font-size:15px}
.topbar .ctx{font-weight:700;font-size:15px;display:flex;align-items:center;gap:4px;min-width:0}
.topbar .ctx span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.topbar .sp{flex:1}
.av{width:32px;height:32px;border-radius:999px;background:var(--wash);color:var(--ink2);display:grid;place-items:center;font-size:12px;font-weight:700;flex:none}
.mast{padding:4px 16px 14px;display:flex;align-items:flex-end;gap:12px;flex-wrap:wrap}
.mast h1{font-size:30px;font-weight:700;line-height:1.08;letter-spacing:-.02em;flex:1;min-width:0}
.mast .sub{flex-basis:100%;font-size:13px;color:var(--ink3)}
.main{flex:1;min-height:0;display:flex;flex-direction:column;overflow:hidden}
.pin{display:flex;align-items:center;gap:8px;height:44px;padding:0 16px;flex:none;margin-bottom:8px}
.pin .sp{flex:1}
.door{display:inline-flex;align-items:baseline;gap:6px;min-height:44px;align-items:center;font-size:13px;color:var(--ink3);white-space:nowrap}
.door.on{color:var(--ink);font-weight:700}
.door u{text-decoration:underline;text-underline-offset:3px}
.door .slot{margin-right:2px}
.panes{flex:1;min-height:0;display:flex;gap:0}
.pane{min-width:0;flex:1;overflow:hidden;padding:0 16px 16px;display:flex;flex-direction:column;gap:12px}
.pane.detail{display:none}
.botnav{flex:none;display:flex;padding:6px 8px 8px;background:var(--glass);border-top:1px solid var(--line);-webkit-backdrop-filter:blur(18px);backdrop-filter:blur(18px)}
.botnav .c{flex:1;min-width:0;height:52px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;font-size:11px;color:var(--ink3);border-radius:999px;font-weight:500}
.botnav .c.on{background:var(--wash);color:var(--ink);font-weight:700}
.thumb{flex:none;display:flex;align-items:center;gap:8px;padding:8px 16px;height:64px}
.thumb .sp{flex:1}
.thumb .ib{width:44px;height:44px;background:var(--glass);border:1px solid var(--line);color:var(--ink);-webkit-backdrop-filter:blur(18px);backdrop-filter:blur(18px)}
.thumb .ib.pri{background:var(--acc);color:var(--on-acc);border-color:transparent}
.cta-bar{flex:none;padding:8px 16px 12px;display:flex;flex-direction:column;gap:8px}
@container (min-width:600px){
  .pane.detail{display:flex;border-left:1px solid var(--line);padding-top:0}
  .pane.list{flex:0 0 42%;max-width:420px}
  .only-phone{display:none!important}
}
@container (max-width:599px){.only-wide{display:none!important}}
@container (min-width:1000px){
  .rail{display:flex}.botnav{display:none}
  .topbar .wm,.topbar .ctx{display:none}
  .mast{padding:8px 32px 16px}.pin{padding:0 32px}.pane{padding:0 32px 24px}.topbar{padding:0 32px}
  .pane.list{flex:0 0 400px}
  .one-col .pane{max-width:824px}
}
@container (max-width:340px){.mast h1{font-size:26px}.pin{gap:6px}}

/* ───────── 1 · Button (ActionButton): icon + word, 40 paint in a 44 press ───────── */
.btn{position:relative;display:inline-flex;align-items:center;justify-content:center;gap:7px;height:40px;padding:0 14px;border-radius:999px;border:0;font:500 13px/1 var(--f-ui);white-space:nowrap;cursor:pointer;text-decoration:none;
  background:var(--sec);color:var(--ink);transition:transform var(--release) var(--spring),background-color var(--quick) var(--settle);-webkit-tap-highlight-color:transparent;flex:none}
.btn::after{content:"";position:absolute;inset:-2px 0}
.btn:active{transform:scale(.97);transition:transform var(--tap) var(--settle)}
.btn:focus-visible,.ib:focus-visible{outline:2px solid var(--acc);outline-offset:2px}
.btn.pri{background:var(--acc);color:var(--on-acc);font-weight:600}
.btn.line{background:transparent;box-shadow:inset 0 0 0 1px var(--line)}
.btn.link{background:transparent;padding:0 4px;color:var(--ink2);text-decoration:underline;text-underline-offset:3px;font-weight:500}
.btn.dngr{color:var(--danger)}
.btn.dngr.pri{background:var(--danger);color:var(--page)}
.btn.cta{height:52px;width:100%;font-size:16px;font-weight:600}
.btn.web{height:48px;width:100%;font-size:15px;font-weight:650}
.btn.wait{pointer-events:none}
.btn.off{opacity:.35;pointer-events:none}
.btn.pressed{transform:scale(.97)}
.btn.io{width:40px;padding:0}
.ib{position:relative;width:40px;height:40px;border-radius:999px;display:inline-grid;place-items:center;background:transparent;color:var(--ink2);border:0;flex:none;cursor:pointer;transition:transform var(--release) var(--spring)}
.ib::after{content:"";position:absolute;inset:-2px}
.ib:active{transform:scale(.97);transition:transform var(--tap) var(--settle)}
.ib.fill{background:var(--sec);color:var(--ink)}
.ib.pri{background:var(--acc);color:var(--on-acc)}
.ib .dot{position:absolute;top:8px;right:8px;width:8px;height:8px;border-radius:9px;background:var(--acc)}
.sel{display:inline-flex;align-items:center;gap:6px;height:40px;padding:0 12px 0 14px;border-radius:999px;background:var(--sec);font-weight:600;font-size:14px;white-space:nowrap}
.eq{display:grid;grid-auto-flow:column;grid-auto-columns:1fr;gap:8px}

/* ───────── cards, rows (hairline, no shadow; a list is ONE card) ───────── */
.card{background:var(--card);border:1px solid var(--line);border-radius:var(--r-md)}
.card.pad{padding:18px}
.rows>*+*{border-top:1px solid var(--line)}
.row{display:flex;align-items:center;gap:12px;min-height:60px;padding:10px 14px;transition:transform var(--release) var(--spring)}
.row:active{transform:scale(.985);transition:transform var(--tap) var(--settle)}
.row .t{flex:1;min-width:0}
.row .t b{display:block;font-weight:600;font-size:15px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.row .t>span{display:block;font-size:13px;color:var(--ink3);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.row .e{text-align:right;flex:none;font-size:13px;color:var(--ink3)}
.row .e b{display:block;font-size:15px;color:var(--ink);font-weight:700}
.row.on{background:var(--tile)}
.row.eg{opacity:.5}
.lab{font-size:12px;color:var(--ink3);font-weight:600;letter-spacing:.02em}
.h2{font-size:17px;font-weight:700;letter-spacing:-.01em}
.h3{font-size:15px;font-weight:700}
.q{font-size:13px;color:var(--ink3)}
.st{display:inline-flex;align-items:center;gap:6px;font-size:12px;font-weight:600;white-space:nowrap}
.st::before{content:"";width:6px;height:6px;border-radius:9px;background:currentColor}
.st.ok{color:var(--ok)}.st.warn{color:var(--warn)}.st.bad{color:var(--danger)}.st.q{color:var(--ink3)}.st.acc{color:var(--acc-word)}
.badge{font-size:11px;font-weight:600;padding:2px 6px;border-radius:var(--r-xs);border:1px solid var(--line);color:var(--ink2);white-space:nowrap}
.eg-tag{font:10px/1 var(--f-mono);letter-spacing:.08em;text-transform:uppercase;color:var(--ink3);border:1px solid var(--line);border-radius:4px;padding:3px 5px}
/* a labelled slot: a value READ at runtime (catalogue, reader). Never typed in a drawing. */
.slot{display:inline-flex;align-items:center;gap:4px;font:600 11px/1 var(--f-ui);padding:4px 6px;border-radius:4px;border:1px dashed currentColor;opacity:.85;white-space:nowrap;vertical-align:middle;font-weight:400;letter-spacing:0}
.slot.big{font-size:13px;padding:6px 8px}
.hero-n{font-size:30px;font-weight:700;letter-spacing:-.02em;line-height:1.08}
.hero-n .rf{font-size:19px}.hero-n .rf svg{width:18px;height:18px}

/* ───────── form rows: label left, one answer pill right ───────── */
.frow{display:flex;align-items:center;gap:12px;min-height:56px;padding:8px 14px}
.frow .l{flex:1;min-width:0;font-weight:500}
.frow .l small{display:block;font-size:12px;color:var(--ink3);font-weight:400}
.ans{display:inline-flex;align-items:center;gap:8px;min-height:40px;padding:0 12px;border-radius:var(--r-sm);background:var(--tile);font-size:14px;max-width:56%;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.ans svg{color:var(--acc)}
.sw2{width:44px;height:26px;border-radius:99px;background:var(--wash);position:relative;flex:none}
.sw2::after{content:"";position:absolute;top:3px;left:3px;width:20px;height:20px;border-radius:99px;background:var(--card);border:1px solid var(--line)}
.sw2.on{background:var(--acc)}.sw2.on::after{left:21px;border-color:transparent;background:var(--on-acc)}
.inp{display:flex;align-items:center;gap:8px;min-height:52px;padding:0 14px;border-radius:var(--r-sm);background:var(--card);border:1px solid var(--line);font-size:16px}
.inp.focus{border-color:var(--acc);box-shadow:0 0 0 1px var(--acc)}
.inp.bad{border-color:var(--danger)}
.inp .ph{color:var(--ink3)}
.caret{width:1.5px;height:20px;background:var(--acc)}
.pillin{display:flex;align-items:center;gap:8px;height:44px;padding:0 6px 0 14px;border-radius:999px;background:var(--card);border:1px solid var(--line);flex:1;min-width:0;font-size:15px;color:var(--ink3)}

/* ───────── 2 · Pop-up: ONE backdrop (dim + 6px blur), page behind inert + locked ───────── */
.ov{position:absolute;inset:0;z-index:50;display:flex;flex-direction:column;justify-content:flex-end}
.ov .bd{position:absolute;inset:0;background:var(--scrim);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px)}
.sheet{position:relative;background:var(--card);border-radius:var(--r-lg) var(--r-lg) 0 0;box-shadow:var(--shadow);display:flex;flex-direction:column;max-height:92%;min-height:50%}
.app.dark .sheet,.app.dark .menu,.app.dark .rise{border:1px solid var(--line);border-bottom:0}
.sheet.auto{min-height:0}
.grab{width:36px;height:4px;border-radius:9px;background:var(--line);margin:8px auto 0;flex:none}
.sh-h{display:flex;align-items:center;gap:8px;padding:8px 8px 8px 20px;flex:none}
.sh-h h2{flex:1;font-size:19px;font-weight:700;letter-spacing:-.01em;min-width:0}
.sh-b{padding:4px 20px 16px;display:flex;flex-direction:column;gap:12px;overflow:hidden;flex:1;min-height:0}
.sh-f{padding:8px 20px 16px;display:flex;flex-direction:column;gap:8px;flex:none}
.rise{position:absolute;inset:0;z-index:55;background:var(--page);display:flex;flex-direction:column}
.rise .rb{display:flex;align-items:center;gap:4px;min-height:60px;padding:0 12px 0 8px;flex:none;background:var(--glow);border-bottom:1px solid var(--line)}
.rise .rb h2 small{display:block;font-size:12px;font-weight:400;color:var(--ink3)}
.rise .rb h2{flex:1;font-size:17px;font-weight:700}
.menu{position:absolute;z-index:56;background:var(--card);border-radius:var(--r-md);box-shadow:var(--shadow);border:1px solid var(--line);padding:6px;min-width:220px}
.mi{display:flex;align-items:center;gap:10px;min-height:44px;padding:0 12px;border-radius:var(--r-sm);font-size:15px}
.mi.on{font-weight:700}.mi.on svg:last-child{color:var(--acc)}.mi .sp{flex:1}
.mi.hov{background:var(--tile)}
@container (min-width:700px){
  .ov{flex-direction:row;justify-content:flex-end;align-items:stretch}
  .sheet{border-radius:var(--r-lg) 0 0 var(--r-lg);width:352px;max-height:none;min-height:0;height:100%}
  .sheet.auto{height:100%}
  .grab{display:none}
  .app.dark .sheet{border-bottom:1px solid var(--line);border-right:0}
  .ov.cw{justify-content:center;align-items:center}
  .ov.cw .sheet{height:auto;width:min(400px,90%);border-radius:var(--r-lg)}
  .app.dark .ov.cw .sheet{border:1px solid var(--line)}
}
.ov.c{justify-content:center;align-items:center;flex-direction:column}
.ov.c .sheet{min-height:0;height:auto;width:min(340px,calc(100% - 48px));border-radius:var(--r-lg)}
.app.dark .ov.c .sheet{border:1px solid var(--line)}
.ov.c .grab{display:none}
.behind{filter:none}

/* ───────── 4 · states: empty / error / failed read never look alike ───────── */
.empty{display:flex;flex-direction:column;align-items:flex-start;gap:12px;padding:20px 18px}
.empty h3{font-size:17px;font-weight:700}
.err{display:flex;flex-direction:column;gap:12px;padding:18px;border-radius:var(--r-md);border:1px solid var(--line);background:var(--card)}
.err .b3{display:flex;flex-direction:column;gap:8px}
.err .b3>div{display:flex;gap:10px;align-items:flex-start;font-size:14px}
.err .b3 svg{margin-top:2px}
.err .b3 .x{color:var(--danger)}.err .b3 .k{color:var(--ok)}
.rf{display:inline-flex;align-items:center;gap:6px;color:var(--ink2);font-weight:600;font-size:13px;white-space:nowrap}
.rf svg{color:var(--warn)}
.rfrow{display:flex;align-items:center;gap:12px;padding:14px}
.rfrow .t{flex:1;min-width:0}.rfrow .t b{display:block}.rfrow .t span{font-size:13px;color:var(--ink3)}
.offbar{display:flex;align-items:center;gap:8px;justify-content:center;height:32px;font-size:13px;font-weight:600;background:var(--wash);color:var(--ink2);flex:none}

/* ───────── 5 · loading: Ghost (known words show at once; unknown = grey + the one Sheen loop) ───────── */
.sk{display:block;border-radius:var(--r-xs);background:var(--wash);position:relative;overflow:hidden;height:12px}
.sk::after{content:"";position:absolute;inset:0;background:linear-gradient(100deg,transparent 30%,rgb(255 255 255/.55) 50%,transparent 70%);transform:translateX(-100%);animation:sheen var(--sheen) linear infinite}
.app.dark .sk::after{background:linear-gradient(100deg,transparent 30%,rgb(255 255 255/.09) 50%,transparent 70%)}
@keyframes sheen{to{transform:translateX(100%)}}
@media (prefers-reduced-motion:reduce){.sk::after{animation:none}.btn,.ib,.row{transition:none}}

/* ───────── 6 · toast: from the bottom, above the thumb row; not a layer, no backdrop ───────── */
.toast{position:absolute;left:50%;transform:translateX(-50%);bottom:var(--tb,84px);z-index:60;display:flex;align-items:center;gap:8px;min-height:48px;max-width:calc(100% - 32px);width:max-content;padding:6px 8px 6px 16px;border-radius:999px;background:var(--acc);color:var(--on-acc);font-size:14px;font-weight:500;box-shadow:var(--shadow)}
.toast>span{padding-right:8px}
.toast .btn{height:34px;background:#fff;color:#2C2A29;font-weight:700;font-size:13px;padding:0 14px}
.toast.bad{background:#7A1A15;color:#fff}
.toast.note{background:var(--card);color:var(--ink);border:1px solid var(--line)}
@container (min-width:1000px){.toast{bottom:24px;left:calc(50% + 128px)}}

/* folds: one open at a time */
.fold{display:flex;align-items:center;gap:12px;min-height:56px;padding:0 14px}
.fold .t{flex:1;min-width:0}.fold .t b{font-weight:600;display:block}.fold .t>span{font-size:13px;color:var(--ink3);display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.fold-b{padding:0 14px 14px;display:flex;flex-direction:column;gap:10px}
.kv{display:flex;justify-content:space-between;gap:12px;font-size:14px;padding:6px 0}
.kv span:first-child{color:var(--ink3)}
.kv+.kv{border-top:1px solid var(--line)}
/* K4 step */
.step{flex:1;min-height:0;display:flex;flex-direction:column;padding:8px 20px 0;gap:16px}
.step .of{font-size:13px;color:var(--ink3);font-weight:600}
.step h2{font-size:22px;font-weight:700;letter-spacing:-.015em;line-height:1.15}
.opt{display:flex;align-items:center;gap:12px;min-height:56px;padding:0 16px;border-radius:var(--r-md);border:1px solid var(--line);background:var(--card);font-weight:600}
.opt.on{border-color:var(--acc);box-shadow:inset 0 0 0 1px var(--acc)}
.opt .sp{flex:1}.opt.on svg:last-child{color:var(--acc)}
.prog{height:3px;background:var(--wash);border-radius:9px;overflow:hidden}.prog i{display:block;height:100%;background:var(--ink);border-radius:9px}
.center{flex:1;display:flex;flex-direction:column;justify-content:center;gap:16px;padding:24px 20px}
.spark{display:block;width:100%;height:44px}
.ph{background:var(--wash);border-radius:var(--r-md);position:relative;overflow:hidden}
.ph.photo{background:linear-gradient(180deg,var(--wash),var(--tile))}
.ph .pl{position:absolute;left:10px;bottom:8px;font:10px var(--f-mono);letter-spacing:.06em;text-transform:uppercase;color:var(--ink3)}
.g2{display:grid;grid-template-columns:1fr 1fr;gap:12px}
.col-g{display:flex;flex-direction:column;gap:12px}
.rowf{display:flex;align-items:center;gap:8px}
.sp{flex:1}
.ctr{text-align:center;align-items:center}
.scrollfade{flex:1;min-height:0;overflow:hidden;display:flex;flex-direction:column;gap:12px}
.pinbadge{position:absolute;z-index:70;font:10px/1 var(--f-mono);background:#111;color:#fff;border-radius:99px;padding:4px 6px;letter-spacing:.04em}
/* ───────── T-Public (HOUSE Part H): static, light only, one terracotta button ───────── */
.pub .pbar{height:56px;display:flex;align-items:center;gap:8px;padding:0 8px 0 4px;flex:none;background:var(--page)}
.pub .pbar .wm{font-weight:800;letter-spacing:.15em;font-size:15px}
.pub .pbar .sp{flex:1}
.pub .pbar .lk{display:none;gap:20px;font-size:14px;font-weight:500;color:var(--ink2);margin-left:24px}
.pub .signin{display:inline-flex;align-items:center;height:44px;padding:0 16px;border-radius:999px;box-shadow:inset 0 0 0 1px var(--line);font-size:14px;font-weight:600}
.pscroll{flex:1;min-height:0;overflow:hidden;display:flex;flex-direction:column;gap:24px;padding:0 16px 16px}
.pscroll>*{flex:none}
.hero{position:relative;border-radius:var(--r-lg);overflow:hidden;aspect-ratio:358/420;max-height:460px;background:linear-gradient(180deg,var(--wash) 30%,#6b5a4a 100%);display:flex;flex-direction:column;justify-content:flex-end;padding:20px;color:#fff}
.hero.short{aspect-ratio:358/330}
.hero .pl{position:absolute;left:14px;top:12px;font:10px var(--f-mono);letter-spacing:.06em;text-transform:uppercase;color:var(--ink3)}
.hero::after{content:"";position:absolute;inset:40% 0 0;background:linear-gradient(180deg,rgb(24 19 17/0),rgb(24 19 17/.78))}
.hero>*{position:relative;z-index:1}
.hero .kick{font:10.5px var(--f-mono);letter-spacing:.16em;text-transform:uppercase;margin-bottom:8px}
.hero h1{font-size:34px;line-height:1.05;letter-spacing:-.025em;font-weight:700;text-wrap:balance}
.hero p{font-size:15px;margin-top:8px;opacity:.92}
.fine{font-size:12.5px;color:var(--ink3);text-align:center}
.chips{display:flex;gap:8px;flex-wrap:wrap}
.chip{display:inline-flex;align-items:center;height:32px;padding:0 12px;border-radius:var(--r-sm);background:var(--sec);font-size:13.5px;white-space:nowrap}
.shead{display:flex;align-items:baseline;gap:12px}.shead h2{font-size:19px;font-weight:700;letter-spacing:-.01em;flex:1}.shead a,.shead span{font-size:13px;color:var(--link);font-weight:600;white-space:nowrap}
.shelf{display:flex;gap:12px;overflow:hidden;margin-right:-16px}
.shelf>div{flex:none;width:150px}
.shelf .ph{aspect-ratio:4/5;margin-bottom:8px}
.shelf b{display:block;font-size:14px;font-weight:600}.shelf span{font-size:12.5px;color:var(--ink3)}
.plan{display:flex;align-items:center;gap:12px;padding:14px 0;border-top:1px solid var(--line)}
.plan:last-child{border-bottom:1px solid var(--line)}
.plan .t{flex:1;min-width:0}.plan .t b{display:block;font-weight:700}.plan .t span{font-size:13px;color:var(--ink2)}
.plan .p{font-size:17px;font-weight:700}
.pclose{display:flex;flex-direction:column;gap:12px;align-items:stretch;text-align:center;padding:12px 0}
.pclose h2{font-size:28px;line-height:1.08;font-weight:700;letter-spacing:-.02em;text-wrap:balance}
.pfoot{display:flex;flex-wrap:wrap;justify-content:center;gap:4px 20px;font-size:13px;color:var(--ink3);padding:8px 0;border-top:1px solid var(--line)}
.pfoot span{min-height:44px;display:inline-flex;align-items:center}
.psticky{flex:none;padding:8px 16px 12px;background:var(--page);border-top:1px solid var(--line)}
@container (min-width:600px){
  .pscroll{padding:0 max(16px,calc((100% - 720px)/2)) 16px}
  .hero{aspect-ratio:16/9}.hero.short{aspect-ratio:16/7}
  .pub .btn.web{width:auto;min-width:280px;align-self:center}
  .shelf{margin-right:0}.shelf>div{flex:1;width:auto}
  .pub .pbar{padding:0 max(16px,calc((100% - 720px)/2))}
}
@container (min-width:1000px){.pub .pbar .lk{display:flex}.pub .pbar .menu-b{display:none}}

/* ───────── T-Guest: the Event Hub. Theme = couple data; never the app look ───────── */
.hub{font-family:var(--f-ui)}
.hub .hserif{font-family:var(--f-hub);font-weight:600;letter-spacing:0}
.hcover{flex:none;display:flex;flex-direction:column;align-items:center;gap:6px;text-align:center;padding:28px 20px 20px}
.hcover .ov1{font:10.5px var(--f-mono);letter-spacing:.16em;text-transform:uppercase;color:var(--ink3)}
.hcover .mono{width:64px;height:64px;border-radius:999px;border:1px solid var(--line);display:grid;place-items:center;font-family:var(--f-hub);font-size:22px}
.hcover h1{font-family:var(--f-hub);font-size:40px;line-height:1;font-weight:600}
.hcover .dt{font-size:14px;color:var(--ink2)}
.hhead{flex:none;display:flex;align-items:center;gap:4px;min-height:56px;padding:0 12px 0 4px}
.hhead h1{font-family:var(--f-hub);font-size:26px;font-weight:600;flex:1;min-width:0}
.hbody{flex:1;min-height:0;overflow:hidden;display:flex;flex-direction:column;gap:14px;padding:0 16px 16px}
.hbody>*{flex:none}
.hnav{flex:none;display:flex;padding:6px 8px 8px;background:var(--glass);border-top:1px solid var(--line)}
.hnav .c{flex:1;height:52px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;font-size:11px;color:var(--ink3);border-radius:999px}
.hnav .c.on{background:var(--ink);color:var(--page);font-weight:700}
@container (min-width:600px){.hbody,.hcover{padding-left:max(16px,calc((100% - 560px)/2));padding-right:max(16px,calc((100% - 560px)/2))}.hhead{padding:0 max(12px,calc((100% - 580px)/2))}.hnav{justify-content:center}.hnav .c{flex:0 0 120px}}
`;
