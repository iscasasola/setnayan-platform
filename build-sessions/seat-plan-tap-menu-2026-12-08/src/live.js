/* The live prototype. Nothing is saved; reload to start again. core.js is inlined above this file. */
(function(){
'use strict';
var root=document.documentElement; root.classList.add('js');
var host=document.getElementById('live'); if(!host) return;
var BOOKED=[['TM','Tagay Mobile Bar','Mobile bar'],['HC','Hain Catering','Catering'],['KS','Kuha Studio','Photo and video'],['LL','Liwanag Lights and Sounds','Lights and sounds'],['BA','Bulaklak Atelier','Stylist']];
var WAITING=['Inday Soriano','Kiko Dela Paz','Marites Lim','Jojo Abad','Carlo Reyes','Nene Pascual'];
var S={P:buildPieces(),step:'tables',sel:null,seat:null,strip:null,layer:null,toast:null,view:null,undo:[],moving:null,q:'',find:false,cyc:null,drag:null};
S.P.filter(function(p){return p.id==='b6';})[0].supplier='Tagay Mobile Bar';
host.innerHTML='<div class="livebar"><span class="seg jsonly" id="lv-size"><button class="on" data-w="phone">Phone</button><button data-w="wide">Computer</button></span><span class="seg" id="lv-theme"><button data-theme-set="light">Light</button><button data-theme-set="dark">Dark</button></span><button class="btn neutral" id="lv-reset">'+icon('undo')+'Start again</button><span class="hint">Sample people. Nothing is saved.</span></div>'+
 '<div class="ph"><div class="top"><div class="eyebrow">For the <b>Reception</b> · Cale-Ice · sample people</div><div class="titlerow"><h3>Seat plan</h3></div><div class="steps" id="lv-steps"></div><div class="thumb" id="lv-tools"></div></div>'+
 '<div class="floorwrap" id="lv-floor"><svg class="plan" id="lv-svg" preserveAspectRatio="xMidYMid slice"></svg><div id="lv-over"></div></div></div>';
var floor=document.getElementById('lv-floor'), svg=document.getElementById('lv-svg'), over=document.getElementById('lv-over'), stepsEl=document.getElementById('lv-steps'), toolsEl=document.getElementById('lv-tools');
function by(id){ for(var i=0;i<S.P.length;i++) if(S.P[i].id===id) return S.P[i]; return null; }
function size(){ var r=floor.getBoundingClientRect(); return {W:Math.max(200,r.width),H:Math.max(200,r.height),l:r.left,t:r.top}; }
function fitView(){ var z=size(), pad=1.2, ww=FOYER.x+FOYER.w+pad*2, hh=FOYER.y+FOYER.d+pad*2; var ppm=Math.min(z.W/ww,(z.H-70)/hh); return {cx:(FOYER.x+FOYER.w)/2,cy:(FOYER.y+FOYER.d)/2+35/ppm,ppm:ppm}; }
function openView(){ var z=size(); if(z.W>700) return fitView(); return {cx:21,cy:7.4+60/Math.max(18,z.W/21),ppm:Math.max(18,z.W/21)}; }
function w2s(x,y){ var z=size(); return {x:(x-S.view.cx)*S.view.ppm+z.W/2,y:(y-S.view.cy)*S.view.ppm+z.H/2}; }
function s2w(x,y){ var z=size(); return {x:(x-z.W/2)/S.view.ppm+S.view.cx,y:(y-z.H/2)/S.view.ppm+S.view.cy}; }
function clampView(){ var v=S.view; v.ppm=Math.max(fitView().ppm*0.9,Math.min(70,v.ppm)); v.cx=Math.max(-2,Math.min(FOYER.x+FOYER.w+2,v.cx)); v.cy=Math.max(-2,Math.min(FOYER.y+FOYER.d+4,v.cy)); }
function snap(){ S.undo.push(JSON.stringify(S.P)); if(S.undo.length>30) S.undo.shift(); }
function undo(){ var s=S.undo.pop(); if(!s) return; S.P=JSON.parse(s); if(S.sel&&!by(S.sel)){ S.sel=null; S.seat=null; } S.toast=null; draw(); }
function say(text,act,bad,fn){ S.toast={text:text,act:act,bad:bad,fn:fn}; clearTimeout(say.t); say.t=setTimeout(function(){ S.toast=null; draw(); },bad?7000:4500); }
function home(p){ return p.kind==='table'?'tables':'room'; }
function canMove(p){ return S.step===home(p)&&p.kind!=='truss'||(p.kind==='truss'&&S.step==='room'); }
function glide(to,then){ var from={cx:S.view.cx,cy:S.view.cy,ppm:S.view.ppm}, t0=performance.now(), still=matchMedia('(prefers-reduced-motion: reduce)').matches;
  (function tick(now){ var k=still?1:Math.min(1,(now-t0)/320), e=1-Math.pow(1-k,3); S.view={cx:from.cx+(to.cx-from.cx)*e,cy:from.cy+(to.cy-from.cy)*e,ppm:from.ppm+(to.ppm-from.ppm)*e}; draw(); if(k<1) requestAnimationFrame(tick); else if(then) then(); })(t0); }
function bounds(p,seat){ if(seat!=null){ var c=chairSpots(p)[seat]; return {x:c.x,top:c.y-0.45,bot:c.y+0.45}; }
  if(p.kind==='table'&&p.style==='round') return {x:p.x,top:p.y-1.45-(S.step==='tables'?0.95:0),bot:p.y+1.45};
  if(p.kind==='truss') return {x:p.x-p.w/2+3.4,top:p.y+p.h/2-1.3,bot:p.y+p.h/2+0.1};
  if(p.kind==='foyer') return {x:p.x+p.w/2-3.6,top:p.y+p.h/2-1.5,bot:p.y+p.h/2-0.3};
  if(p.kind==='divider') return {x:p.x,top:p.y-1.1,bot:p.y+1.1};
  return {x:p.x,top:p.y-p.h/2,bot:p.y+p.h/2}; }
function stripHtml(p){ var k=S.strip;
  if(k==='seats') return counterHtml('Seats',p.cap,'cap')+'<span class="tm-hint" style="padding:0 8px;white-space:nowrap">'+p.seats.filter(Boolean).length+' seated</span>';
  if(k==='size') return p.shape==='round'?counterHtml('Across',f(p.w),'w'):counterHtml('W',f(p.w),'w')+counterHtml('L',f(p.h),'h');
  if(k==='raise') return counterHtml('Height',f(p.raise==null?0.3:p.raise),'raise');
  if(k==='slide') return counterHtml(p.kind==='divider'||p.horiz?'From the left':'From the back',f(p.kind==='divider'||p.horiz?p.x:p.y)+' m','slide');
  if(k==='width') return counterHtml('Width',f(p.horiz?p.w:p.h)+' m','dw');
  return ''; }
function menu(){ var p=by(S.sel); if(!p||S.layer||S.find) return '';
  var z=size(), b=bounds(p,S.seat), a=w2s(b.x,b.top), c=w2s(b.x,b.bot), ctx={seat:S.seat};
  var m=menuFor(p,S.step,ctx), html;
  if(S.moving!=null){ html=menuHtml({name:p.seats[S.moving],fact:'Tap a chair: empty moves, taken trades',acts:[{k:'cancelmove',label:'Cancel',icon:'x'}],more:[]}); }
  else html=menuHtml(m,{strip:S.strip?stripHtml(p):null,also:S.cyc&&S.cyc.list.length>1?((S.cyc.i%S.cyc.list.length)+1)+' of '+S.cyc.list.length:null});
  var pc=Math.max(3,Math.min(97,a.x/z.W*100)), near=96+(S.toast?64:0), below=S.seat!=null?(chairSpots(p)[S.seat].y>p.y||a.y<near):a.y<near, off=c.y<8||a.y>z.H-80||a.x<-20||a.x>z.W+20;
  if(off){ var left=a.x<z.W/2, top=Math.max(12,Math.min(z.H-150,a.y)); return '<button class="edgechip glass" data-act="comeback" style="'+(left?'left:8px':'right:8px')+';top:'+Math.round(top)+'px">'+icon(left?'back':'arrow')+esc(S.seat!=null&&p.seats[S.seat]?p.seats[S.seat]:p.name)+'</button>'; }
  var pos=below?'top:'+Math.round(Math.min(z.H-170,c.y+10))+'px':'bottom:'+Math.round(z.H-a.y+10)+'px';
  return '<div class="tm glass'+(S.drag&&S.drag.kind==='piece'?' away':'')+'" style="left:'+pc.toFixed(1)+'%;transform:translateX(-'+pc.toFixed(1)+'%);'+pos+'">'+html+'</div>'; }
function minimap(){ var z=size(), v=S.view, vw=z.W/v.ppm, vh=z.H/v.ppm, full=fitView(); if(v.ppm<=full.ppm*1.05) return '';
  var pad=1, x0=-pad, y0=-pad, ww=FOYER.x+FOYER.w+pad*2, hh=FOYER.y+FOYER.d+pad*2, s='<rect class="mfoy" x="'+FOYER.x+'" y="'+FOYER.y+'" width="'+FOYER.w+'" height="'+FOYER.d+'"/><rect class="mroom" x="0" y="0" width="'+HALL.w+'" height="'+HALL.d+'"/>';
  S.P.forEach(function(p){ if(p.kind==='table') s+='<circle class="'+(p.id===S.sel?'msel':'mdot')+'" cx="'+f(p.x)+'" cy="'+f(p.y)+'" r="'+(p.id===S.sel?1.1:0.8)+'"/>'; else if(p.kind==='stage'||p.kind==='dance') s+='<rect class="mpart" x="'+f(p.x-p.w/2)+'" y="'+f(p.y-p.h/2)+'" width="'+f(p.w)+'" height="'+f(p.h)+'" rx="'+(p.kind==='dance'?p.w/2:0.3)+'"/>'; });
  var rx=Math.max(x0,v.cx-vw/2), ry=Math.max(y0,v.cy-vh/2); s+='<rect class="mview" x="'+f(rx)+'" y="'+f(ry)+'" width="'+f(Math.min(vw,ww))+'" height="'+f(Math.min(vh,hh))+'" rx=".6"/>';
  return '<div class="mm glass" id="lv-mm" role="button" aria-label="The whole room. Tap to go there."><svg viewBox="'+x0+' '+y0+' '+ww+' '+hh+'">'+s+'</svg></div>'; }
function row(o){ return '<button class="row'+(o.danger?' danger':'')+'" data-row="'+esc(o.k)+'" style="width:100%;text-align:left">'+(o.face?'<span class="face">'+esc(o.face)+'</span>':o.icon?icon(o.icon):'')+'<div class="grow"><div class="lbl">'+esc(o.lbl)+'</div>'+(o.note?'<div class="note">'+esc(o.note)+'</div>':'')+'</div>'+(o.at?'<span class="at">'+esc(o.at)+'</span>':'')+'</button>'; }
function ini(n){ return n.split(' ').map(function(x){return x[0];}).join('').slice(0,2).toUpperCase(); }
function sheetHtml(){ var L=S.layer; if(!L) return ''; var p=by(S.sel), body='', title='', sub='', q=(L.q||'').toLowerCase();
  if(L.kind==='more'){ title=menuFor(p,S.step,{seat:S.seat}).name; sub=p.fact||''; body=menuFor(p,S.step,{seat:S.seat}).more.map(function(m){ return row({k:m.k,lbl:m.label,danger:m.danger}); }).join(''); }
  else if(L.kind==='also'){ title='What is here'; sub=S.cyc.list.length+' pieces under your tap'; body=S.cyc.list.map(function(id,i){ var x=by(id); return row({k:'also:'+i,lbl:x.kind==='booth'?x.name+' · '+x.label:x.name,note:x.fact,at:id===S.sel?'Picked':''}); }).join(''); }
  else if(L.kind==='supplier'){ title='Pick a supplier'; sub='For '+p.name+' · '+p.label;
    var list=BOOKED.filter(function(b){ return !q||b[1].toLowerCase().indexOf(q)>=0||b[2].toLowerCase().indexOf(q)>=0; });
    body='<label class="sfield">'+icon('search')+'<input id="lv-q" placeholder="Search suppliers" value="'+esc(L.q||'')+'" style="flex:1;min-width:0;border:0;background:none;font:inherit;color:inherit;outline:0"></label>';
    if(list.length){ body+='<div class="cap">Booked · '+list.length+'</div>'+list.map(function(b){ var at=S.P.filter(function(x){return x.kind==='booth'&&x.supplier===b[1];})[0]; return row({k:'sup:'+b[1],face:b[0],lbl:b[1],note:b[2],at:at?(at.id===p.id?'Here now':'At '+at.name+' · moves here'):''}); }).join(''); }
    else body+='<div class="state"><b>No booked supplier matches “'+esc(L.q)+'”</b><span>Booked elsewhere? Use a custom booth and name it.</span></div>';
    body+='<div class="cap">Stations</div>'+row({k:'station:Front desk',icon:'door',lbl:'Front desk',note:'Where guests check in'})+row({k:'supname',icon:'plus',lbl:L.q?'Custom booth: “'+L.q+'”':'Custom booth',note:'You name it. For a supplier you booked elsewhere'})+(p.supplier?row({k:'supnone',icon:'x',lbl:'No supplier',note:'Leave this booth without a name'}):''); }
  else if(L.kind==='guest'){ title='Pick a guest'; sub='For '+p.name+' · seat '+(S.seat+1);
    var w=WAITING.filter(function(n){ return !q||n.toLowerCase().indexOf(q)>=0; });
    body='<label class="sfield">'+icon('search')+'<input id="lv-q" placeholder="Search guests" value="'+esc(L.q||'')+'" style="flex:1;min-width:0;border:0;background:none;font:inherit;color:inherit;outline:0"></label>';
    body+=w.length?'<div class="cap">Not seated · '+w.length+'</div>'+w.map(function(n){ return row({k:'guest:'+n,face:ini(n),lbl:n,note:'Not seated yet'}); }).join(''):'<div class="state"><b>'+(WAITING.length?'No one matches “'+esc(L.q)+'”':'Everyone has a seat')+'</b><span>'+(WAITING.length?'Check the spelling, or clear the search.':'Move someone here from another table instead.')+'</span></div>'; }
  else if(L.kind==='people'){ title=p.name; sub=p.fact; body=p.seats.map(function(n,i){ return row({k:'seat:'+i,face:n?ini(n):'',icon:n?null:'chair',lbl:n||'Empty seat',note:'Seat '+(i+1),at:n?'':'Pick a guest'}); }).join(''); }
  else if(L.kind==='style'){ title='Style'; sub=p.name; body=[['Round','Seats 8 to 12'],['Long','Seats 6 to 14'],['Square','Seats 4 to 8'],['Serpentine','Grows by pieces'],['Sweetheart','Seats 2'],['Cocktail','Standing']].map(function(x){ return row({k:'style:'+x[0],icon:'shapes',lbl:x[0],note:x[1],at:(p.style==='round'&&x[0]==='Round')||(p.style==='serp'&&x[0]==='Serpentine')?'Now':''}); }).join(''); }
  else if(L.kind==='leads'){ title='Leads to'; sub='Tunnel'; body=S.P.filter(function(x){return x.kind==='door'&&!x.service;}).slice(0,6).map(function(x,i){ return row({k:'lead:'+x.id,icon:'door',lbl:x.name,note:x.fact,at:x.hasTunnel?'Now':''}); }).join(''); }
  return '<div class="scrim" data-act="closelayer"></div><div class="sheet" role="dialog" aria-label="'+esc(title)+'" style="max-height:'+(L.kind==='more'||L.kind==='also'?'70%':'88%')+'"><div class="grip"></div><div class="shead"><h4>'+esc(title)+(sub?'<small>'+esc(sub)+'</small>':'')+'</h4><button class="round" data-act="closelayer" aria-label="Close">'+icon('x')+'</button></div><div class="sbody" style="overflow:auto">'+body+'</div></div>'; }
function findWord(){ return S.step==='room'?'Find a part':S.step==='tables'?'Find a table':'Find a guest'; }
function findHtml(){ if(!S.find) return ''; var q=S.q.toLowerCase().trim(); if(!q) return '<div class="findlist glass"><div class="state" style="padding:16px"><span>'+(S.step==='room'?'Type a booth, a door or another part of the room.':S.step==='tables'?'Type a table’s number or name.':'Type a guest’s name, or a table.')+'</span></div></div>';
  var T=[],G=[],R=[]; S.P.forEach(function(p){ if(p.kind==='table'){ if(p.name.toLowerCase().indexOf(q)>=0) T.push(row({k:'go:'+p.id,lbl:p.name,note:p.fact})); p.seats.forEach(function(n,i){ if(n&&n.toLowerCase().indexOf(q)>=0) G.push(row({k:'go:'+p.id+':'+i,face:ini(n),lbl:n,note:p.name+' · seat '+(i+1)})); }); } else { var nm=p.kind==='booth'?p.name+' · '+p.label+(p.supplier?' · '+p.supplier:''):p.name; if(nm.toLowerCase().indexOf(q)>=0) R.push(row({k:'go:'+p.id,lbl:nm,note:p.fact})); } });
  WAITING.forEach(function(n){ if(n.toLowerCase().indexOf(q)>=0) G.push(row({k:'none',face:ini(n),lbl:n,note:'Not seated yet'})); });
  if(S.step==='room'){ G=[]; } else if(S.step==='tables'){ G=[]; } else { R=[]; }
  if(!T.length&&!G.length&&!R.length) return '<div class="findlist glass"><div class="state" style="padding:16px"><b>Nothing matches “'+esc(S.q)+'”</b><span>'+(S.step==='people'?'Try a first name or a table number.':S.step==='tables'?'Try a table number. Guests are found in People.':'Try a booth number or “door”. Guests are found in People.')+'</span></div></div>';
  return '<div class="findlist glass" style="overflow:auto">'+(S.step==='room'?(R.length?'<div class="cap">Room</div>'+R.slice(0,5).join(''):'')+(T.length?'<div class="cap">Tables</div>'+T.slice(0,3).join(''):''):S.step==='tables'?(T.length?'<div class="cap">Tables</div>'+T.slice(0,5).join(''):'')+(R.length?'<div class="cap">Room</div>'+R.slice(0,3).join(''):''):(G.length?'<div class="cap">Guests</div>'+G.slice(0,5).join(''):'')+(T.length?'<div class="cap">Tables</div>'+T.slice(0,3).join(''):''))+'</div>'; }
function draw(){
  var z=size(), v=S.view, p=by(S.sel), extra='';
  svg.setAttribute('viewBox',f(v.cx-z.W/2/v.ppm)+' '+f(v.cy-z.H/2/v.ppm)+' '+f(z.W/v.ppm)+' '+f(z.H/v.ppm));
  if(p){ extra=pieceSvg(p,{sel:!S.drag||!S.drag.bad,bad:S.drag&&S.drag.bad});
    if(p.kind==='table'&&p.style==='round'&&S.step==='tables'&&S.seat==null){ var t=p.y-1.45; extra+='<line class="hdl-l" x1="'+f(p.x)+'" y1="'+f(t)+'" x2="'+f(p.x)+'" y2="'+f(t-0.55)+'"/><circle class="hdl" cx="'+f(p.x)+'" cy="'+f(t-0.7)+'" r=".24"/>'; }
    if(S.strip==='size'&&p.shape!=='round'){ var x0=p.x-p.w/2,y0=p.y-p.h/2; [[x0,y0],[x0+p.w,y0],[x0,y0+p.h],[x0+p.w,y0+p.h]].forEach(function(c){ extra+='<circle class="hdl" cx="'+f(c[0])+'" cy="'+f(c[1])+'" r=".22"/>'; }); }
    if(S.seat!=null){ var c=chairSpots(p)[S.seat]; extra+='<circle class="seatring" cx="'+f(c.x)+'" cy="'+f(c.y)+'" r=".42"/>'; }
    if(S.drag&&S.drag.kind==='piece'&&S.drag.ghost) extra='<g class="ghost">'+pieceSvg(S.drag.ghost)+'</g>'+extra; }
  svg.innerHTML=planSvg(S.P,{dim:function(x){ return S.step==='room'?x.kind==='table':S.step==='tables'?false:false; }})+extra;
  stepsEl.innerHTML=[['room','Room'],['tables','Tables'],['people','People']].map(function(s,i){ return '<button class="step'+(s[0]===S.step?' on':'')+'" data-step="'+s[0]+'"><span class="n">'+(i+1)+'</span>'+s[1]+'</button>'; }).join('');
  var keep=document.activeElement&&document.activeElement.id, pos=keep&&document.activeElement.selectionStart;
  over.innerHTML=(S.find||S.layer||S.toast?'':minimap())+menu()+(S.toast&&!S.find?'<div class="toast glass'+(S.toast.bad?' bad':'')+'" role="status">'+(S.toast.bad?icon('alert'):'')+'<span class="grow">'+S.toast.text+'</span>'+(S.toast.act?'<button data-act="toast">'+esc(S.toast.act)+'</button>':'')+'</div>':'')+findHtml()+sheetHtml();
  toolsEl.innerHTML='<label class="field glass">'+icon('search')+'<input id="lv-find" placeholder="'+(S.find?findWord():'Find')+'" aria-label="'+findWord()+'" value="'+esc(S.q)+'" autocomplete="off"></label>'+(S.find?'<button class="round glass" data-act="closefind" aria-label="Close the search">'+icon('x')+'</button>':'<div class="zoomp glass"><button data-act="fit" aria-label="Show the whole room">'+icon('square')+'</button><button data-act="zout" aria-label="Zoom out">'+icon('minus')+'</button><button data-act="zin" aria-label="Zoom in">'+icon('plus')+'</button></div><button class="addb" data-act="add" aria-label="Add">'+icon('plus')+'</button>');
  if(keep){ var el=document.getElementById(keep); if(el){ el.focus(); try{ el.setSelectionRange(pos,pos); }catch(e){} } } }
function pick(id,seat){ S.sel=id; S.seat=seat==null?null:seat; S.strip=null; S.moving=null; }
function unpick(){ S.sel=null; S.seat=null; S.strip=null; S.moving=null; S.cyc=null; }
function showPiece(p,seat,then){ var z=size(), ppm=Math.max(S.view.ppm,p.kind==='table'?34:p.big?S.view.ppm:28); glide({cx:p.x,cy:p.y+(z.H*0.08)/ppm,ppm:ppm},then); }
function collide(p){ if(p.kind!=='table'||p.style!=='round') return null; if(p.x<1.5||p.x>HALL.w-1.5||p.y<1.5||p.y>HALL.d-1.5) return 'Past the wall.';
  for(var i=0;i<S.P.length;i++){ var o=S.P[i]; if(o.id===p.id||o.kind!=='table'||o.style!=='round') continue; if(Math.hypot(o.x-p.x,o.y-p.y)<3.05) return 'Too close to '+o.name+'.'; } return null; }
function nearestFree(p,want){ for(var r=0;r<8;r+=0.25) for(var a=0;a<24;a++){ var t={id:p.id,kind:'table',style:'round',x:want.x+Math.cos(a/24*6.283)*r,y:want.y+Math.sin(a/24*6.283)*r}; if(!collide(t)) return t; } return null; }
function act(k,el){ var p=by(S.sel), n;
  if(k==='more'){ S.layer={kind:'more'}; }
  else if(k==='closelayer'){ S.layer=null; }
  else if(k==='stripback'){ S.strip=null; }
  else if(k==='up'){ S.seat=null; S.moving=null; }
  else if(k==='comeback'){ showPiece(p,S.seat); return; }
  else if(k==='toast'){ var fn=S.toast&&S.toast.fn; S.toast=null; if(fn) fn(); else undo(); return; }
  else if(k==='fit'){ glide(fitView()); return; }
  else if(k==='zin'||k==='zout'){ glide({cx:S.view.cx,cy:S.view.cy,ppm:Math.max(fitView().ppm*0.9,Math.min(70,S.view.ppm*(k==='zin'?1.4:1/1.4)))}); return; }
  else if(k==='closefind'){ S.find=false; S.q=''; }
  else if(k==='add'){ say(S.step==='room'?'Add opens the room’s parts, as today.':S.step==='tables'?'Add opens Add a table, as today.':'Add opens the people still to seat, as today.'); }
  else if(k==='go'){ S.step=home(p); }
  else if(k==='take'){ say('You are editing now.'); }
  else if(k==='turn'){ snap(); if(p.kind!=='table'){ n=p.w; p.w=p.h; p.h=n; } p.rot=((p.rot||0)+45)%360; say(esc(p.name)+' turned to '+p.rot+'°','Undo'); }
  else if(k==='flip'){ snap(); p.flip=!p.flip; say(esc(p.name)+' flipped','Undo'); }
  else if(k==='seats'||k==='size'||k==='raise'||k==='slide'||k==='width'){ S.strip=k; }
  else if(/^(cap|w|h|raise|slide|dw)[+-]$/.test(k)){ var up=k.slice(-1)==='+', key=k.slice(0,-1); snap();
    if(key==='cap'){ var seated=p.seats.filter(Boolean).length; if(!up&&p.cap<=seated){ S.undo.pop(); say('<b>'+seated+' people sit here.</b> Move one first.',null,true); } else if(up&&p.cap>=(p.style==='serp'?30:12)){ S.undo.pop(); say('<b>This style seats up to '+p.cap+'.</b> Change the style for more.',null,true); } else { if(up){ p.cap++; p.seats.push(null); } else { p.cap--; var e=p.seats.lastIndexOf(null); p.seats.splice(e,1); } p.fact=seated+' of '+p.cap+' seated'; } }
    else if(key==='w'){ p.w=Math.max(0.5,p.w+(up?0.5:-0.5)); if(p.shape==='round') p.h=p.w; p.fact=p.shape==='round'?f(p.w)+' m across':f(p.w)+' × '+f(p.h)+' m'; }
    else if(key==='h'){ p.h=Math.max(0.5,p.h+(up?0.5:-0.5)); p.fact=f(p.w)+' × '+f(p.h)+' m'; }
    else if(key==='raise'){ p.raise=Math.max(0,Math.round(((p.raise==null?0.3:p.raise)+(up?0.1:-0.1))*10)/10); }
    else if(key==='slide'){ if(p.kind==='divider'||p.horiz) p.x=Math.max(1,Math.min(HALL.w-1,p.x+(up?0.5:-0.5))); else p.y+=up?0.5:-0.5; }
    else if(key==='dw'){ if(p.horiz) p.w=Math.max(1,p.w+(up?0.5:-0.5)); else p.h=Math.max(1,p.h+(up?0.5:-0.5)); } }
  else if(k==='open'){ snap(); p.open=!p.open; p.fact=p.open?'Open':'Closed'; say(p.open?'Divider opened':'Divider closed','Undo'); }
  else if(k==='more1'){ snap(); n=JSON.parse(JSON.stringify(p)); n.id='st'+Date.now(); n.x+=1.4; S.P.push(n); S.sel=n.id; say('One more standing table','Undo'); }
  else if(k==='addtunnel'){ say('A tunnel starts at this door. In the build it is drawn here.'); }
  else if(k==='tunnel'){ pick('tunnel'); showPiece(by('tunnel')); return; }
  else if(k==='supplier'){ S.layer={kind:'supplier',q:''}; }
  else if(k==='pickguest'){ S.layer={kind:'guest',q:''}; }
  else if(k==='people'){ S.layer={kind:'people'}; }
  else if(k==='style'){ S.layer={kind:'style'}; }
  else if(k==='leads'){ S.layer={kind:'leads'}; }
  else if(k==='roomsize'){ say('Room size opens the room sheet, as today.'); }
  else if(k==='unseat'){ snap(); n=p.seats[S.seat]; p.seats[S.seat]=null; WAITING.unshift(n); p.fact=p.seats.filter(Boolean).length+' of '+p.cap+' seated'; say(esc(n)+' has no seat now','Undo'); }
  else if(k==='move'){ S.moving=S.seat; }
  else if(k==='cancelmove'){ S.moving=null; }
  draw(); }
function rowAct(k){ var p=by(S.sel), a=k.split(':'), n;
  if(a[0]==='also'){ S.cyc.i=+a[1]; pick(S.cyc.list[S.cyc.i]); S.layer=null; }
  else if(a[0]==='sup'){ snap(); S.P.forEach(function(x){ if(x.supplier===a[1]) x.supplier=null; }); p.supplier=a[1]; S.layer=null; say(esc(a[1])+' is at '+esc(p.name),'Undo'); }
  else if(k==='supname'){ var q=(S.layer.q||'').trim(); if(!q){ var i=document.getElementById('lv-q'); if(i) i.focus(); return; } snap(); p.supplier=q; S.layer=null; say('“'+esc(q)+'” is at '+esc(p.name),'Undo'); }
  else if(a[0]==='station'){ snap(); p.supplier=a[1]; S.layer=null; say(esc(p.name)+' is the '+esc(a[1].toLowerCase()),'Undo'); }
  else if(k==='supnone'){ snap(); p.supplier=null; S.layer=null; say(esc(p.name)+' has no supplier','Undo'); }
  else if(a[0]==='guest'){ snap(); p.seats[S.seat]=a[1]; WAITING.splice(WAITING.indexOf(a[1]),1); p.fact=p.seats.filter(Boolean).length+' of '+p.cap+' seated'; S.layer=null; say(esc(a[1])+' sits at '+esc(p.name)+', seat '+(S.seat+1),'Undo'); }
  else if(a[0]==='seat'){ S.seat=+a[1]; S.layer=p.seats[S.seat]?null:{kind:'guest',q:''}; if(!S.layer) showPiece(p); }
  else if(a[0]==='style'){ S.layer=null; say('In the build, '+esc(a[1])+' re-draws the table and keeps its people.'); }
  else if(a[0]==='lead'){ S.layer=null; say('The tunnel now leads to that door.'); }
  else if(a[0]==='go'){ var t=by(a[1]); S.find=false; S.q=''; if(t.kind==='table'&&a[2]!=null&&S.step!=='people') S.step='people'; pick(t.id,a[2]!=null&&S.step==='people'?+a[2]:null); showPiece(t); return; }
  else if(k==='remove'||k==='rmchair'){ snap(); if(k==='rmchair'){ n=p.seats[S.seat]; if(n){ S.undo.pop(); S.layer=null; say('<b>'+esc(n)+' sits here.</b> Unseat them first.',null,true); draw(); return; } p.seats.splice(S.seat,1); p.cap--; p.fact=p.seats.filter(Boolean).length+' of '+p.cap+' seated'; S.seat=null; S.layer=null; say('Chair removed','Undo'); }
    else if(p.kind==='table'&&p.seats.filter(Boolean).length){ S.undo.pop(); S.layer=null; say('<b>'+p.seats.filter(Boolean).length+' people sit here.</b> They would lose their seats.','Remove anyway',true,function(){ snap(); S.P.splice(S.P.indexOf(p),1); unpick(); say(esc(p.name)+' removed','Undo'); draw(); }); }
    else { S.P.splice(S.P.indexOf(p),1); S.layer=null; unpick(); say(esc(p.kind==='booth'?p.name:p.name)+' removed','Undo'); } }
  else if(k==='none'){ return; }
  else { S.layer=null; say('“'+esc((menuFor(p,S.step,{seat:S.seat}).more.filter(function(m){return m.k===k;})[0]||{label:k}).label.replace('…',''))+'” opens its own small sheet in the build.'); }
  draw(); }
function tap(sx,sy){ var w=s2w(sx,sy), reach=22/S.view.ppm, p=by(S.sel);
  if(S.find){ S.find=false; S.q=''; }
  /* a chair of the picked table (People step) */
  if(p&&p.kind==='table'&&S.step==='people'){ var sp=chairSpots(p), best=-1, bd=0.55; sp.forEach(function(c,i){ var d=Math.hypot(c.x-w.x,c.y-w.y); if(d<bd){ bd=d; best=i; } });
    if(best>=0){ if(S.moving!=null){ if(best===S.moving){ S.moving=null; } else if(p.seats[best]){ snap(); var sa=p.seats[S.moving], sb=p.seats[best]; p.seats[best]=sa; p.seats[S.moving]=sb; S.moving=null; S.seat=best; say(esc(sa)+' and '+esc(sb)+' traded seats','Undo'); } else { snap(); p.seats[best]=p.seats[S.moving]; p.seats[S.moving]=null; var nm=p.seats[best]; S.moving=null; S.seat=best; say(esc(nm)+' moved to seat '+(best+1),'Undo'); } draw(); return; } S.seat=best; S.strip=null; draw(); return; } }
  /* the step's own pieces first: tables in Tables and People, room parts in Room */
  var hit=piecesAt(S.P,w.x,w.y,reach), mine=hit.filter(function(x){ return (x.kind==='table')===(S.step!=='room'); });
  var list=(mine.length?mine:hit).map(function(x){return x.id;});
  if(S.moving!=null&&list.length){ var t=by(list[0]); if(t.kind==='table'){ var e=t.seats.indexOf(null); if(e<0){ say('<b>'+esc(t.name)+' is full.</b> Pick another table.',null,true); draw(); return; } snap(); var from=by(S.sel); t.seats[e]=from.seats[S.moving]; from.seats[S.moving]=null; from.fact=from.seats.filter(Boolean).length+' of '+from.cap+' seated'; t.fact=t.seats.filter(Boolean).length+' of '+t.cap+' seated'; var who=t.seats[e]; pick(t.id,e); say(esc(who)+' moved to '+esc(t.name),'Undo'); draw(); return; } }
  if(!list.length){ unpick(); draw(); return; }
  var same=S.cyc&&Math.hypot(S.cyc.sx-sx,S.cyc.sy-sy)<14&&S.cyc.list.join()===list.join();
  if(same){ if(list.length>1){ S.cyc.i=(S.cyc.i+1)%list.length; pick(list[S.cyc.i]); } }
  else { S.cyc={sx:sx,sy:sy,list:list,i:0}; pick(list[0]); }
  /* People: the picked table comes close, so its chairs are big enough to tap */
  var pt=by(S.sel); if(S.step==='people'&&pt&&pt.kind==='table'&&S.view.ppm<30){ showPiece(pt); return; }
  draw(); }
/* pointers: pan, pinch, drag the picked piece */
var pts={}, start=null;
svg.addEventListener('pointerdown',function(e){ var z=size(); svg.setPointerCapture(e.pointerId); pts[e.pointerId]={x:e.clientX-z.l,y:e.clientY-z.t}; var ids=Object.keys(pts);
  if(ids.length===1){ var w=s2w(pts[e.pointerId].x,pts[e.pointerId].y), p=by(S.sel), on=p&&S.seat==null&&piecesAt([p],w.x,w.y,14/S.view.ppm).length&&canMove(p)&&!S.strip;
    start={x:pts[e.pointerId].x,y:pts[e.pointerId].y,moved:false,view:{cx:S.view.cx,cy:S.view.cy,ppm:S.view.ppm},piece:on?{x:p.x,y:p.y,wx:w.x,wy:w.y}:null,mouse:e.pointerType==='mouse'};
    if(!on&&e.pointerType==='mouse'){ var l=piecesAt(S.P,w.x,w.y,6/S.view.ppm)[0]; if(l&&canMove(l)&&!l.big&&l.kind!=='divider'&&l.kind!=='door'){ start.maybe={id:l.id,x:l.x,y:l.y,wx:w.x,wy:w.y}; } } }
  else if(ids.length===2){ var a=pts[ids[0]], b=pts[ids[1]]; start={pinch:Math.hypot(a.x-b.x,a.y-b.y),view:{cx:S.view.cx,cy:S.view.cy,ppm:S.view.ppm},moved:true}; S.drag=null; } });
svg.addEventListener('pointermove',function(e){ if(!pts[e.pointerId]||!start) return; var z=size(); pts[e.pointerId]={x:e.clientX-z.l,y:e.clientY-z.t}; var ids=Object.keys(pts);
  if(start.pinch&&ids.length>=2){ var a=pts[ids[0]], b=pts[ids[1]]; S.view.ppm=start.view.ppm*Math.hypot(a.x-b.x,a.y-b.y)/start.pinch; clampView(); draw(); return; }
  var dx=pts[e.pointerId].x-start.x, dy=pts[e.pointerId].y-start.y; if(!start.moved&&Math.hypot(dx,dy)<6) return;
  if(!start.moved&&start.maybe){ pick(start.maybe.id); start.piece=start.maybe; }
  start.moved=true;
  if(start.piece){ var p=by(S.sel); if(!S.drag){ snap(); S.drag={kind:'piece',ghost:JSON.parse(JSON.stringify(p)),from:{x:start.piece.x,y:start.piece.y}}; }
    p.x=start.piece.x+dx/S.view.ppm; p.y=start.piece.y+dy/S.view.ppm; if(p.kind==='door'){ if(p.horiz) p.y=start.piece.y; else p.x=start.piece.x; } if(p.kind==='divider') p.y=start.piece.y; S.drag.bad=!!collide(p); }
  else { S.drag={kind:'pan'}; S.view.cx=start.view.cx-dx/S.view.ppm; S.view.cy=start.view.cy-dy/S.view.ppm; clampView(); }
  draw(); });
function up(e){ if(!pts[e.pointerId]) return; var pt=pts[e.pointerId]; delete pts[e.pointerId]; if(!start) return;
  if(Object.keys(pts).length){ return; }
  var d=S.drag, st=start; start=null; S.drag=null;
  if(!st.moved){ tap(pt.x,pt.y); return; }
  if(d&&d.kind==='piece'){ var p=by(S.sel), why=collide(p);
    if(why){ var want={x:p.x,y:p.y}; p.x=d.from.x; p.y=d.from.y; S.undo.pop(); say('<b>'+why+'</b> It went back.','Nearest spot',true,function(){ var t=nearestFree(p,want); if(t){ snap(); p.x=t.x; p.y=t.y; say(esc(p.name)+' moved','Undo'); } draw(); }); }
    else say(esc(p.kind==='booth'?p.name:p.name)+' moved','Undo'); }
  draw(); }
svg.addEventListener('pointerup',up); svg.addEventListener('pointercancel',up);
svg.addEventListener('wheel',function(e){ e.preventDefault(); var z=size(), sx=e.clientX-z.l, sy=e.clientY-z.t, before=s2w(sx,sy); S.view.ppm*=e.deltaY<0?1.12:1/1.12; clampView(); var after=s2w(sx,sy); S.view.cx+=before.x-after.x; S.view.cy+=before.y-after.y; clampView(); draw(); },{passive:false});
svg.addEventListener('contextmenu',function(e){ e.preventDefault(); var z=size(); tap(e.clientX-z.l,e.clientY-z.t); if(S.sel&&menuFor(by(S.sel),S.step,{seat:S.seat}).more.length){ S.layer={kind:'more'}; draw(); } });
host.addEventListener('click',function(e){ var t=e.target.closest('[data-act],[data-row],[data-step],[data-w],[data-theme-set],#lv-reset,#lv-mm,.tm-name[data-also]'); if(!t||!host.contains(t)) return;
  if(t.hasAttribute('data-theme-set')){ root.setAttribute('data-theme',t.getAttribute('data-theme-set')); document.querySelectorAll('#lv-theme button').forEach(function(b){ b.classList.toggle('on',b===t); }); return; }
  if(t.id==='lv-reset'){ S.P=buildPieces(); by('b6').supplier='Tagay Mobile Bar'; S.undo=[]; unpick(); S.layer=null; S.toast=null; S.step='tables'; S.view=openView(); draw(); return; }
  if(t.id==='lv-mm'){ var r=t.getBoundingClientRect(), pad=1, ww=FOYER.x+FOYER.w+pad*2, hh=FOYER.y+FOYER.d+pad*2, k=(r.width-8)/ww; glide({cx:-pad+(e.clientX-r.left-4)/k,cy:-pad+(e.clientY-r.top-4)/k,ppm:S.view.ppm}); return; }
  if(t.hasAttribute('data-w')){ host.classList.toggle('wide',t.getAttribute('data-w')==='wide'); document.querySelectorAll('#lv-size button').forEach(function(b){ b.classList.toggle('on',b===t); }); setTimeout(function(){ S.view=openView(); draw(); },0); return; }
  if(t.hasAttribute('data-step')){ S.step=t.getAttribute('data-step'); S.strip=null; S.seat=S.step==='people'?S.seat:null; S.moving=null; draw(); return; }
  if(t.hasAttribute('data-row')){ rowAct(t.getAttribute('data-row')); return; }
  if(t.classList.contains('tm-name')&&!e.target.closest('[data-act]')){ S.layer={kind:'also'}; draw(); return; }
  act(t.getAttribute('data-act'),t); });
host.addEventListener('input',function(e){ if(e.target.id==='lv-find'){ S.q=e.target.value; S.find=true; draw(); } else if(e.target.id==='lv-q'){ S.layer.q=e.target.value; draw(); } });
host.addEventListener('focusin',function(e){ if(e.target.id==='lv-find'&&!S.find){ S.find=true; draw(); } });
document.addEventListener('keydown',function(e){ if(!host.contains(document.activeElement)&&document.activeElement!==document.body) return; var p=by(S.sel), typing=/INPUT|TEXTAREA/.test((document.activeElement||{}).tagName||'');
  if(e.key==='Escape'){ if(S.layer) S.layer=null; else if(S.find){ S.find=false; S.q=''; } else if(S.strip) S.strip=null; else if(S.seat!=null){ S.seat=null; S.moving=null; } else unpick(); draw(); return; }
  if(typing) return;
  if(e.key==='/'){ e.preventDefault(); var i=document.getElementById('lv-find'); if(i) i.focus(); return; }
  if(!p||S.layer) return;
  var d={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
  if(d&&canMove(p)&&S.seat==null){ e.preventDefault(); snap(); var s=e.shiftKey?0.5:0.1, ox=p.x, oy=p.y; p.x+=d[0]*s; p.y+=d[1]*s; if(collide(p)){ var why=collide(p); p.x=ox; p.y=oy; S.undo.pop(); say('<b>'+why+'</b> It stayed.',null,true); } draw(); }
  else if((e.key==='r'||e.key==='R')&&p.kind==='table'&&S.step==='tables'){ act('turn'); }
  else if((e.key==='Delete'||e.key==='Backspace')&&canMove(p)&&p.kind!=='stage'&&S.seat==null){ e.preventDefault(); rowAct('remove'); } });
window.addEventListener('resize',function(){ clampView(); draw(); });
S.view=openView(); draw();
})();
