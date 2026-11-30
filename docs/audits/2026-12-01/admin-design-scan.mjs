import fs from 'node:fs'; import path from 'node:path';
const ROOT = process.argv[2]; // apps/web/app/admin
const walk = d => fs.readdirSync(d,{withFileTypes:true}).flatMap(e=>{const p=path.join(d,e.name); return e.isDirectory()?walk(p):(/\.(tsx|ts|css)$/.test(e.name)&&!/\.test\.ts$/.test(e.name)?[p]:[])});
const strip = s => s.replace(/\/\*[\s\S]*?\*\//g,'').replace(/(^|[^:'"`])\/\/.*$/gm,'$1').replace(/\{\/\*[\s\S]*?\*\/\}/g,'');
const areas = {};
for (const e of fs.readdirSync(ROOT,{withFileTypes:true})) if (e.isDirectory()) areas[e.name]=walk(path.join(ROOT,e.name));
areas['(root)'] = fs.readdirSync(ROOT).filter(f=>/\.(tsx|ts)$/.test(f)&&!/test/.test(f)).map(f=>path.join(ROOT,f));
const C = (s,re)=> (s.match(re)||[]).length;
const out=[];
for (const [a,files] of Object.entries(areas)) {
  const r={area:a,files:files.length,pages:0,loading:0,consoleTable:0,rawTable:0,h1:0,loadingText:0,pulse:0,select:0,pickMenu:0,handScrim:0,dialog:0,backdrop:0,confirm:0,empty:0,errState:0,readFailed:0,swallow:0,textpx:0,offSpace:0,smallBtn:0,buttons:0,hex:0,palette:0,white:0,dark:0,froms:0,promiseAll:0,actionBtn:0,legacyBtn:0, worst:{}};
  for (const f of files){
    const raw=fs.readFileSync(f,'utf8'); const s=strip(raw); const rel=path.relative(ROOT,f);
    if (/\/page\.tsx$|^[^/]*page\.tsx$/.test(rel)) r.pages++;
    if (/loading\.tsx$/.test(rel)) r.loading++;
    const add=(k,n)=>{r[k]+=n; if(n) {r.worst[rel]=(r.worst[rel]||0)+n;}};
    r.consoleTable+=C(s,/<ConsoleTable\b/g);
    add('rawTable',C(s,/<table\b/g));
    r.h1+=C(s,/<h1\b(?![^>]*sr-only)/g);
    add('loadingText',C(s,/>\s*Loading(…|\.\.\.)|['"`]Loading(…|\.\.\.)['"`]/g));
    add('pulse',C(s,/animate-(pulse|spin)/g));
    add('select',C(s,/<select\b/g));
    r.pickMenu+=C(s,/<(PickMenu|FieldPick|LinkPickMenu)\b/g);
    add('handScrim',C(s,/fixed inset-0[^"'`]*(bg-(black|ink|neutral|gray|slate|zinc)[^\s"'`]*\/|bg-black|backdrop-blur)/g));
    r.dialog+=C(s,/role=["']dialog["']|aria-modal/g);
    r.backdrop+=C(s,/<OverlayBackdrop\b|<Sheet\b|<RiseScreen\b|useModalA11y/g);
    add('confirm',C(s,/\b(window\.)?(confirm|alert)\(/g));
    r.empty+=C(s,/<EmptyState\b/g); r.errState+=C(s,/<ErrorState\b/g); r.readFailed+=C(s,/<ReadFailed\b/g);
    r.swallow+=C(s,/\{\s*data(\s*:\s*\w+)?\s*\}\s*=\s*await/g);
    r.textpx+=C(s,/text-\[\d+(\.\d+)?px\]/g);
    r.offSpace+=C(s,/(?<![\w-])-?(p|px|py|pt|pb|pl|pr|ps|pe|m|mx|my|mt|mb|ml|mr|gap|gap-x|gap-y|space-x|space-y)-(5|7|9|10|11|14|0\.5|1\.5|2\.5|3\.5)(?![\w.])|(p|px|py|pt|pb|m|mt|mb|gap)-\[\d+px\]/g);
    // buttons: find each <button ...> open tag, flag small heights
    for (const m of s.matchAll(/<button\b[\s\S]*?>/g)){ r.buttons++; const t=m[0];
      if (/sn-hit|sn-dot-btn|min-h-(\[4[4-9]px\]|11|12)|h-11|h-12|ActionButton/.test(t)) continue;
      if (/\bh-(4|5|6|7|8|9)\b|\bh-\[(1|2|3)\d px\]|\bpy-(0|0\.5|1)\b|\bh-\[[1-3]\dpx\]|text-\[(9|10|11)(\.5)?px\]/.test(t)) add('smallBtn',1);
    }
    r.actionBtn+=C(s,/<ActionButton\b/g);
    add('legacyBtn',C(s,/\bbutton-(primary|secondary|ghost|danger|outline)\b/g));
    r.hex+=C(s,/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b(?=['"`;\s)])/g);
    r.palette+=C(s,/\b(bg|text|border|ring)-(red|green|blue|amber|yellow|emerald|sky|indigo|purple|violet|rose|pink|orange|teal|cyan|lime|gray|slate|zinc|neutral|stone)-\d{2,3}/g);
    r.white+=C(s,/\bbg-white\b/g);
    r.dark+=C(s,/\bdark:/g);
    if (/page\.tsx$/.test(rel)) { r.froms+=C(s,/\.from\(['"]/g); r.promiseAll+=C(s,/Promise\.all(Settled)?\(/g); }
  }
  out.push(r);
}
fs.writeFileSync(process.argv[3], JSON.stringify(out,null,1));
console.log(out.length,'areas');
