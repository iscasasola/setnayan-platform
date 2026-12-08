/* Shared by the build script (static boards) and the page (live prototype). Plain script, no imports.
   Units are metres. The room is Cale-Ice's own: Quezon Ballroom 42.93 x 14.70 m, the foyer below it. People are samples. */
var HALL = { w: 42.93, d: 14.7 };
var FOYER = { x: 5.2, y: 14.7, w: 43, d: 7 };
var FIRST = ['Maria','Jose','Ana','Paolo','Liza','Carlo','Bea','Migs','Tess','Rafael','Joy','Nico','Camille','Andres','Patty','Lito','Grace','Enzo','Rina','Dodong','Kat','Bong','Mae','Jun','Ella','Ramon','Pia','Toto','Lea','Gabby'];
var LAST = ['Santos','Reyes','Cruz','Bautista','Ocampo','Garcia','Mendoza','Torres','Flores','Villanueva','Ramos','Aquino','Castillo','Navarro','Domingo','Salazar','Mercado','Pascual','Aguilar','Valdez'];
var ROUNDS = [
  ['8',3.86,3.09,12,12],['15',7.12,4.99,12,12],['24',3.86,6.86,12,10],['21',10.37,6.86,12,12],['19',7.12,8.76,12,11],['13',3.86,10.63,12,12],['23',10.09,11.05,12,12],['25',6.84,12.93,12,10],
  ['6',30.4,3.7,12,12],['2',34.64,3.7,12,12],['4',38.76,3.14,12,11],['R',32.5,6.6,12,12],['20',37.12,6.49,12,9],['C',30.6,12.25,12,12],['3A',34.2,12.88,12,12],['11',37.9,12.25,12,10]
];
var BOOTHS = [
  [1,4.68,0.56,4,1,'Carving station'],[2,11.0,1.03,4.5,1.5,'Quartet'],[3,16.0,0.28,1.5,0.5,'LED panel'],[4,20.6,0.28,7.3,0.5,'LED wall'],[5,25.2,0.28,1.5,0.5,'LED panel'],
  [6,32.06,0.91,4.5,1.5,'Mobile bar'],[7,37.96,0.56,4,1,'Carving station'],[8,26.6,2.5,1.5,1.5,'Cake table'],[9,42.6,3.7,0.5,3,'Widescreen'],[10,0.55,7.9,1,11,'Buffet'],
  [11,28.9,8.9,2.5,1,'Tech booth'],[12,41.6,7.9,1.5,11,'Buffet'],[13,42.6,8.4,0.5,3,'Widescreen'],[14,42.6,12.2,0.5,3,'Coffee station'],[15,1.99,14.05,3.5,1,'Registration'],
  [16,11.43,15.6,3.5,1,'Tipsy Fella'],[17,15.4,15.6,3,1,'Latte Bar'],[18,28.74,15.6,3.5,1,'Perfume Bar'],[19,44.6,15.6,3,1,'Poco'],[20,6.4,18.7,1.5,4.5,'Massage Area'],[21,12.27,21.3,3,0.5,'Photo wall']
];
var STANDING = [[10.35,17.75],[13.16,17.8],[16.09,17.8],[8.99,19.06],[11.64,19.23],[14.64,19.23],[17.8,19.06],[31.43,17.3],[34.92,17.33],[33.16,18.74],[35.9,18.69]];
var DOORS = [
  ['d1','hall','bottom',6.96,2.2,'main'],['d2','hall','bottom',10.6,2.2,'main'],['d3','hall','bottom',19.0,2.2,'main'],['d4','hall','bottom',22.5,2.2,'main'],['d5','hall','bottom',35.9,2.2,'main'],['d6','hall','bottom',39.55,3,'main'],
  ['d7','hall','top',5.46,1.6,'service'],['d8','hall','top',35.4,1.6,'service'],['d9','foyer','bottom',25.9,2.4,'main'],['d10','foyer','bottom',31.64,2.4,'main'],['d11','foyer','left',18.6,3,'main']
];
function seedName(i){ var F=FIRST.length, L=LAST.length; return FIRST[(i*7+3)%F]+' '+LAST[(i*11+5+Math.floor(i/F)*3)%L]; }
function buildPieces(){
  var P=[], gi=0;
  P.push({id:'foyer',kind:'foyer',name:'Foyer',fact:'43 × 7 m',x:FOYER.x+FOYER.w/2,y:FOYER.y+FOYER.d/2,w:FOYER.w,h:FOYER.d,shape:'rect',big:true});
  P.push({id:'dv1',kind:'divider',name:'Between Quezon 3 and Quezon 2',fact:'Open',x:13.15,y:HALL.d/2,w:0.3,h:HALL.d,shape:'rect',open:true});
  P.push({id:'dv2',kind:'divider',name:'Between Quezon 2 and Quezon 1',fact:'Open',x:29.48,y:HALL.d/2,w:0.3,h:HALL.d,shape:'rect',open:true});
  P.push({id:'truss',kind:'truss',name:'Truss',fact:'15.5 × 13 m · sent by your stylist',x:21.0,y:7.65,w:15.5,h:13,shape:'rect',big:true});
  P.push({id:'stage',kind:'stage',name:'Stage',fact:'7.3 × 3.7 m',x:20.6,y:2.45,w:7.3,h:3.7,shape:'rect'});
  P.push({id:'dance',kind:'dance',name:'Dance floor',fact:'5.5 m across · raised 0.3 m',x:20.96,y:8.6,w:5.5,h:5.5,shape:'round'});
  P.push({id:'tunnel',kind:'tunnel',name:'Tunnel',fact:'3.5 × 4.5 m · leads to the hall door',x:39.55,y:16.95,w:3.5,h:4.5,shape:'rect'});
  DOORS.forEach(function(d){
    var room=d[1]==='hall'?{x:0,y:0,w:HALL.w,d:HALL.d}:{x:FOYER.x,y:FOYER.y,w:FOYER.w,d:FOYER.d};
    var horiz=d[2]==='top'||d[2]==='bottom';
    var x=horiz?d[3]:(d[2]==='left'?room.x:room.x+room.w), y=horiz?(d[2]==='top'?room.y:room.y+room.d):d[3];
    P.push({id:d[0],kind:'door',name:d[5]==='service'?'Service door':'Main door',fact:(d[1]==='hall'?'Hall':'Foyer')+' · '+({bottom:'front',top:'back',left:'left',right:'right'})[d[2]]+' wall · '+d[4]+' m wide',x:x,y:y,w:horiz?d[4]:0.36,h:horiz?0.36:d[4],shape:'rect',service:d[5]==='service',horiz:horiz,hasTunnel:d[0]==='d6'});
  });
  BOOTHS.forEach(function(b){ P.push({id:'b'+b[0],kind:'booth',n:b[0],name:'Booth '+b[0],label:b[5],fact:b[3]+' × '+b[4]+' m',x:b[1],y:b[2],w:b[3],h:b[4],shape:'rect',supplier:null}); });
  STANDING.forEach(function(s,i){ P.push({id:'st'+(i+1),kind:'standing',name:'Standing table',fact:'0.8 m across · no chairs',x:s[0],y:s[1],w:0.8,h:0.8,shape:'round'}); });
  P.push({id:'tS',kind:'table',style:'sweet',name:'Sweetheart',x:21.5,y:3.2,w:1.7,h:0.75,shape:'rect',cap:2,seats:mkSeats(2,2)});
  ROUNDS.forEach(function(r){ P.push({id:'t'+r[0],kind:'table',style:'round',name:'Table '+r[0],x:r[1],y:r[2],w:1.7,h:1.7,shape:'round',cap:r[3],seats:mkSeats(r[3],r[4])}); });
  P.push({id:'t3B',kind:'table',style:'serp',name:'Table 3B',x:16.9,y:9.0,w:2.6,h:8.8,shape:'rect',cap:20,seats:mkSeats(20,19),flip:false});
  P.push({id:'t1',kind:'table',style:'serp',name:'Table 1',x:25.4,y:9.0,w:2.6,h:8.8,shape:'rect',cap:20,seats:mkSeats(20,20),flip:true});
  function mkSeats(cap,taken){ var a=[]; for(var i=0;i<cap;i++){ a.push(i<taken?seedName(gi++):null); } return a; }
  P.forEach(function(p){ if(p.kind==='table'){ var n=p.seats.filter(Boolean).length; p.fact=n+' of '+p.cap+' seated'; } });
  return P;
}
/* Where each chair of a table stands (world metres) and which way its back points. */
function chairSpots(t){
  var out=[], i, a;
  if(t.style==='round'){ for(i=0;i<t.cap;i++){ a=(i/t.cap)*Math.PI*2-Math.PI/2; out.push({x:t.x+Math.cos(a)*1.2,y:t.y+Math.sin(a)*1.2,deg:a*180/Math.PI}); } }
  else if(t.style==='sweet'){ out.push({x:t.x-0.4,y:t.y-0.7,deg:-90}); out.push({x:t.x+0.4,y:t.y-0.7,deg:-90}); }
  else { var n=t.cap/2; for(i=0;i<n;i++){ var u=(i+0.5)/n, c=serpPoint(t,u); out.push({x:c.x+c.nx*0.78,y:c.y+c.ny*0.78,deg:Math.atan2(c.ny,c.nx)*180/Math.PI}); out.push({x:c.x-c.nx*0.78,y:c.y-c.ny*0.78,deg:Math.atan2(-c.ny,-c.nx)*180/Math.PI}); } }
  return out;
}
function serpPoint(t,u){
  var s=t.flip?-1:1, y0=t.y-t.h/2+0.3, L=t.h-0.6, A=0.85;
  var x=t.x+s*A*Math.sin(u*Math.PI*2), y=y0+u*L, dx=s*A*Math.cos(u*Math.PI*2)*Math.PI*2/L, dy=1, m=Math.sqrt(dx*dx+dy*dy);
  return {x:x,y:y,nx:dy/m,ny:-dx/m};
}
function serpPath(t){ var d='',i,p; for(i=0;i<=40;i++){ p=serpPoint(t,i/40); d+=(i?'L':'M')+p.x.toFixed(2)+' '+p.y.toFixed(2); } return d; }
function f(n){ return (Math.round(n*100)/100).toString(); }
function esc(s){ return String(s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];}); }
/* One piece as SVG. `sel` adds the accent outline; `dim` fades it (used for "not this step"). */
function pieceSvg(p,o){
  o=o||{}; var c='pc '+p.kind+(o.sel?' sel':'')+(o.dim?' dimd':'')+(o.bad?' bad':'')+(o.unsaved?' unsaved':''), s='', x0=p.x-p.w/2, y0=p.y-p.h/2;
  var g='<g class="'+c+'" data-id="'+p.id+'">';
  if(p.kind==='foyer'){ s=g+'<rect class="zone" x="'+f(x0)+'" y="'+f(y0)+'" width="'+f(p.w)+'" height="'+f(p.h)+'"/><text class="roomname" x="'+f(x0+p.w-0.8)+'" y="'+f(y0+p.h-0.7)+'" font-size=".62" text-anchor="end">Foyer · 43 × 7 m</text></g>'; }
  else if(p.kind==='divider'){ s=g+'<line class="divl'+(p.open?'':' closed')+'" x1="'+f(p.x)+'" y1="0" x2="'+f(p.x)+'" y2="'+f(HALL.d)+'"/><rect class="divtab" x="'+f(p.x-0.35)+'" y="'+f(HALL.d/2-0.9)+'" width=".7" height="1.8" rx=".35"/></g>'; }
  else if(p.kind==='truss'){ s=g+'<rect class="tro" x="'+f(x0)+'" y="'+f(y0)+'" width="'+f(p.w)+'" height="'+f(p.h)+'"/><rect class="tri" x="'+f(x0+0.7)+'" y="'+f(y0+0.7)+'" width="'+f(p.w-1.4)+'" height="'+f(p.h-1.4)+'"/><rect class="tag" x="'+f(x0+0.25)+'" y="'+f(y0+p.h-1.15)+'" width="6.3" height=".9" rx=".2"/><text class="tagt" x="'+f(x0+0.5)+'" y="'+f(y0+p.h-0.52)+'" font-size=".5">Truss · stylist · 15.5 × 13 m</text></g>'; }
  else if(p.kind==='stage'){ s=g+'<rect class="body" x="'+f(x0)+'" y="'+f(y0)+'" width="'+f(p.w)+'" height="'+f(p.h)+'" rx=".3"/><text class="pt" x="'+f(p.x)+'" y="'+f(y0+0.95)+'" font-size=".55" text-anchor="middle">STAGE</text></g>'; }
  else if(p.kind==='dance'){ s=g+'<circle class="body raised" cx="'+f(p.x)+'" cy="'+f(p.y)+'" r="'+f(p.w/2)+'"/><circle class="edge" cx="'+f(p.x)+'" cy="'+f(p.y)+'" r="'+f(p.w/2-0.3)+'"/><text class="pt" x="'+f(p.x)+'" y="'+f(p.y-0.2)+'" font-size=".5" text-anchor="middle">DANCE FLOOR</text><text class="pt sz" x="'+f(p.x)+'" y="'+f(p.y+0.6)+'" font-size=".46" text-anchor="middle">5.5 m · raised</text></g>'; }
  else if(p.kind==='tunnel'){ s=g+'<rect class="tfill" x="'+f(x0)+'" y="'+f(y0)+'" width="'+f(p.w)+'" height="'+f(p.h)+'"/><line class="twall" x1="'+f(x0)+'" y1="'+f(y0)+'" x2="'+f(x0)+'" y2="'+f(y0+p.h)+'"/><line class="twall" x1="'+f(x0+p.w)+'" y1="'+f(y0)+'" x2="'+f(x0+p.w)+'" y2="'+f(y0+p.h)+'"/><text class="pt" transform="translate('+f(p.x+0.2)+' '+f(p.y+1.6)+') rotate(-90)" font-size=".5">TUNNEL · 3.5 × 4.5 m</text></g>'; }
  else if(p.kind==='door'){ s=g+'<rect class="body'+(p.service?' svc':'')+'" x="'+f(x0)+'" y="'+f(y0)+'" width="'+f(p.w)+'" height="'+f(p.h)+'" rx=".1"/></g>'; }
  else if(p.kind==='booth'){ s=g+'<rect class="body" x="'+f(x0)+'" y="'+f(y0)+'" width="'+f(p.w)+'" height="'+f(p.h)+'" rx=".18"/><circle class="num" cx="'+f(p.x)+'" cy="'+f(p.y)+'" r=".52"/><text class="numt" x="'+f(p.x)+'" y="'+f(p.y+0.2)+'" font-size=".56" text-anchor="middle">'+p.n+'</text></g>'; }
  else if(p.kind==='standing'){ s=g+'<circle class="body" cx="'+f(p.x)+'" cy="'+f(p.y)+'" r=".4"/></g>'; }
  else if(p.kind==='table'){
    s=g; var spots=chairSpots(p);
    spots.forEach(function(c,i){ var on=p.seats[i]; s+='<g transform="translate('+f(c.x)+' '+f(c.y)+') rotate('+f(c.deg+90)+')"><rect class="chair'+(on?' on':'')+'" x="-.21" y="-.17" width=".42" height=".38" rx=".09"/><rect class="chair-back'+(on?' on':'')+'" x="-.21" y="-.27" width=".42" height=".09" rx=".04"/></g>'; });
    if(p.style==='round'){ s+='<circle class="top-c" cx="'+f(p.x)+'" cy="'+f(p.y)+'" r=".85"/><circle class="cloth" cx="'+f(p.x)+'" cy="'+f(p.y)+'" r=".62"/><text class="nm" x="'+f(p.x)+'" y="'+f(p.y+0.08)+'" font-size=".5" text-anchor="middle">'+esc(p.name.replace('Table ',''))+'</text><text class="ct" x="'+f(p.x)+'" y="'+f(p.y+0.5)+'" font-size=".3" text-anchor="middle">'+p.seats.filter(Boolean).length+'/'+p.cap+'</text>'; }
    else if(p.style==='sweet'){ s+='<rect class="top-c" x="'+f(x0)+'" y="'+f(y0)+'" width="'+f(p.w)+'" height="'+f(p.h)+'" rx=".37"/><text class="nm" x="'+f(p.x)+'" y="'+f(p.y+0.15)+'" font-size=".42" text-anchor="middle">S</text>'; }
    else { var d=serpPath(p), m=serpPoint(p,0.5); s+='<path class="serp-o" d="'+d+'"/><path class="serp-i" d="'+d+'"/><text class="nm" x="'+f(m.x)+'" y="'+f(m.y+0.17)+'" font-size=".5" text-anchor="middle">'+esc(p.name.replace('Table ',''))+'</text>'; }
    s+='</g>';
  }
  return s;
}
function planSvg(P,o){
  o=o||{}; var s='';
  s+='<rect class="wall" x="0" y="0" width="'+HALL.w+'" height="'+HALL.d+'"/>';
  [['Quezon 3',6.6],['Quezon 2',21.3],['Quezon 1',36.2]].forEach(function(n){ s+='<text class="secname" x="'+n[1]+'" y="-.55" font-size=".62" text-anchor="middle">'+n[0].toUpperCase()+'</text>'; });
  var order=['foyer','divider','tunnel','door','stage','dance','booth','standing','table','truss'];
  order.forEach(function(k){ P.forEach(function(p){ if(p.kind===k) s+=pieceSvg(p,{sel:o.sel&&o.sel.indexOf(p.id)>=0,dim:o.dim?o.dim(p):false}); }); });
  return s;
}
/* Which pieces lie under a point, smallest first (the proposed rule). `reach` is the miss allowance in metres. */
function piecesAt(P,x,y,reach){
  var hits=[];
  P.forEach(function(p){
    var dx=Math.abs(x-p.x)-p.w/2, dy=Math.abs(y-p.y)-p.h/2, d;
    if(p.kind==='foyer'){ /* the foyer is picked by its name, bottom right; its floor is left for the pieces on it */ var fx=x-(p.x+p.w/2-3.6), fy=y-(p.y+p.h/2-0.9); if(Math.abs(fx)<=3.6+reach&&Math.abs(fy)<=0.7+reach) hits.push({p:p,d:0,area:7.2*1.4}); return; }
    if(p.kind==='truss'){ var dd=Math.max(dx,dy); if(dd<=0) hits.push({p:p,d:0,area:p.w*p.h,under:true}); else if(dd<=reach) hits.push({p:p,d:dd,area:p.w*p.h}); return; }
    if(p.kind==='table'&&p.style==='round'){ d=Math.sqrt((x-p.x)*(x-p.x)+(y-p.y)*(y-p.y))-1.45; }
    else if(p.kind==='table'&&p.style==='serp'){ d=1e9; for(var i=0;i<=20;i++){ var c=serpPoint(p,i/20); d=Math.min(d,Math.sqrt((x-c.x)*(x-c.x)+(y-c.y)*(y-c.y))-1.05); } }
    else if(p.shape==='round'){ d=Math.sqrt((x-p.x)*(x-p.x)+(y-p.y)*(y-p.y))-p.w/2; }
    else { d=Math.max(dx,dy); }
    if(d<=reach) hits.push({p:p,d:Math.max(0,d),area:p.w*p.h});
  });
  hits.sort(function(a,b){ return (a.d-b.d)||(a.area-b.area); });
  /* direct hits first by size; near-misses after them by distance */
  /* pieces that lie under everything (truss, foyer) never hide a near-miss on a small piece; they come last */
  var direct=hits.filter(function(h){return h.d===0&&!h.under;}).sort(function(a,b){return a.area-b.area;});
  var near=hits.filter(function(h){return h.d>0;});
  var under=hits.filter(function(h){return h.under;}).sort(function(a,b){return a.area-b.area;});
  return (direct.length?direct:near.slice(0,1)).concat(under).map(function(h){return h.p;});
}
/* The tap menu, by kind and step. acts: up to three, then More. type: now | strip | pick | sheet | go */
function menuFor(p,step,ctx){
  ctx=ctx||{};
  var isTable=p.kind==='table', partStep='room', home=isTable?'tables':partStep;
  if(ctx.viewOnly) return {name:p.name,fact:p.fact,acts:[{k:'take',label:'Take over',icon:'eye',type:'now'}],more:[]};
  if(ctx.seat!=null){
    var who=p.seats[ctx.seat];
    if(who) return {name:who,fact:p.name+' · seat '+(ctx.seat+1),acts:[{k:'move',label:'Move',icon:'move',type:'now'},{k:'unseat',label:'Unseat',icon:'userx',type:'now'}],more:[{k:'card',label:'Open their card'},{k:'swap',label:'Swap with someone…'},{k:'rmchair',label:'Remove this chair',danger:true}],back:true};
    return {name:'Seat '+(ctx.seat+1)+' · empty',fact:p.name,acts:[{k:'pickguest',label:'Pick a guest',icon:'userplus',type:'sheet',main:true}],more:[{k:'rmchair',label:'Remove this chair',danger:true}],back:true};
  }
  if(isTable&&step==='people') return {name:p.name,fact:p.fact,acts:[{k:'people',label:'People',icon:'users',type:'sheet',main:true}],more:[{k:'name',label:'Name…'},{k:'kind',label:'Kind (VIP, elders, spare)…'}],hint:'Tap a chair for one seat'};
  if(step!==home&&step!=='any') return {name:p.kind==='booth'?(p.supplier||p.name+' · '+p.label):p.name,fact:p.kind==='booth'&&p.supplier?p.name+' · '+p.fact:p.fact,acts:[{k:'go',label:'Edit in '+(home==='room'?'Room':'Tables'),icon:'arrow',type:'go',to:home}],more:[]};
  if(isTable){
    if(p.style==='serp') return {name:p.name,fact:p.fact+' · serpentine',acts:[{k:'turn',label:'Turn',icon:'rotate',type:'now'},{k:'seats',label:'Seats',icon:'chair',type:'strip'},{k:'flip',label:'Flip',icon:'flip',type:'now'}],more:[{k:'style',label:'Style…'},{k:'bend',label:'Shape: Curve or S-curve…'},{k:'sides',label:'Chairs: one side or both…'},{k:'name',label:'Name…'},{k:'kind',label:'Kind…'},{k:'remove',label:'Remove this table',danger:true}]};
    return {name:p.name,fact:p.fact,acts:[{k:'turn',label:'Turn',icon:'rotate',type:'now'},{k:'seats',label:'Seats',icon:'chair',type:'strip'},{k:'style',label:'Style',icon:'shapes',type:'sheet'}],more:[{k:'name',label:'Name…'},{k:'kind',label:'Kind (VIP, elders, spare)…'},{k:'swap',label:'Swap places with another table…'},{k:'link',label:'Join to another table…'},{k:'remove',label:'Remove this table',danger:true}]};
  }
  switch(p.kind){
    case 'booth': return p.supplier
      ? {name:p.supplier,fact:p.name+' · '+p.fact,acts:[{k:'supplier',label:'Change',icon:'store',type:'sheet'},{k:'size',label:'Size',icon:'ruler',type:'strip'}],more:[{k:'card',label:'See their card'},{k:'offer',label:'What they offer…'},{k:'shape',label:'Shape: rectangle or round…'},{k:'remove',label:'Remove this booth',danger:true}]}
      : {name:p.name+' · '+p.label,fact:'No supplier yet · '+p.fact,acts:[{k:'supplier',label:'Pick a supplier',icon:'store',type:'sheet',main:true},{k:'size',label:'Size',icon:'ruler',type:'strip'}],more:[{k:'label',label:'Name…'},{k:'offer',label:'What it offers…'},{k:'shape',label:'Shape: rectangle or round…'},{k:'remove',label:'Remove this booth',danger:true}]};
    case 'stage': return {name:'Stage',fact:p.fact+' · stays on the plan',acts:[{k:'size',label:'Size',icon:'ruler',type:'strip'}],more:[]};
    case 'dance': return {name:'Dance floor',fact:p.fact,acts:[{k:'size',label:'Size',icon:'ruler',type:'strip'},{k:'raise',label:'Height',icon:'layers',type:'strip'}],more:[{k:'shape',label:'Shape: rectangle or round…'},{k:'remove',label:'Remove the dance floor',danger:true}]};
    case 'door': return {name:p.name,fact:p.fact,acts:[{k:'slide',label:'Slide',icon:'slide',type:'strip'},{k:'width',label:'Width',icon:'ruler',type:'strip'},p.hasTunnel?{k:'tunnel',label:'Tunnel',icon:'arrow',type:'go'}:{k:'addtunnel',label:'Add tunnel',icon:'plus',type:'now'}],more:[{k:'doorkind',label:p.service?'Make it a main door':'Make it a service door'},{k:'wall',label:'Move to another wall…'},{k:'remove',label:'Remove this door',danger:true}]};
    case 'divider': return {name:p.name,fact:p.open?'Open · a dashed line':'Closed · folding panels',acts:[{k:'open',label:p.open?'Close it':'Open it',icon:'panel',type:'now'},{k:'slide',label:'Slide',icon:'slide',type:'strip'}],more:[{k:'remove',label:'Remove this divider',danger:true}]};
    case 'tunnel': return {name:'Tunnel',fact:p.fact,acts:[{k:'size',label:'Size',icon:'ruler',type:'strip'},{k:'leads',label:'Leads to',icon:'door',type:'pick'}],more:[{k:'side',label:'Stands in: the Foyer or the hall…'},{k:'remove',label:'Remove the tunnel',danger:true}]};
    case 'truss': return {name:'Truss · ceiling design',fact:p.fact,acts:[{k:'size',label:'Size',icon:'ruler',type:'strip'}],more:[{k:'std',label:'Use a standard size'},{k:'remove',label:'Remove the truss',danger:true}]};
    case 'standing': return {name:'Standing table',fact:p.fact+' · not counted as seats',acts:[{k:'more1',label:'One more',icon:'plus',type:'now'}],more:[{k:'remove',label:'Remove this table',danger:true}]};
    case 'foyer': return {name:'Foyer',fact:p.fact+' · its parts move while it is picked',acts:[{k:'roomsize',label:'Room size',icon:'ruler',type:'sheet'}],more:[{k:'rename',label:'Name…'},{k:'remove',label:'Remove this room',danger:true}]};
  }
  return {name:p.name,fact:p.fact||'',acts:[],more:[]};
}
var ICONS={
  x:['M18 6 6 18','M6 6l12 12'],plus:['M5 12h14','M12 5v14'],minus:['M5 12h14'],chev:['m6 9 6 6 6-6'],check:['M20 6 9 17l-5-5'],back:['m15 18-6-6 6-6'],
  search:['M21 21l-4.3-4.3','C11 11 8'],more:['C5 12 1','C12 12 1','C19 12 1'],
  rotate:['M21 12a9 9 0 1 1-9-9c2.5 0 4.8 1 6.5 2.7L21 8','M21 3v5h-5'],
  ruler:['M3 17 17 3l4 4L7 21z','M7 13l2 2','M10 10l2 2','M13 7l2 2'],
  users:['C9 7 4','M3 21v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2','M16 3.1a4 4 0 0 1 0 7.8','M21 21v-2a4 4 0 0 0-3-3.9'],
  userplus:['C9 7 4','M2 21v-2a4 4 0 0 1 4-4h6a4 4 0 0 1 4 4v2','M19 8v6','M22 11h-6'],
  userx:['C9 7 4','M2 21v-2a4 4 0 0 1 4-4h6a4 4 0 0 1 4 4v2','m17 8 5 5','m22 8-5 5'],
  store:['M3 9l1.5-5h15L21 9','M4 9v11h16V9','M3 9a3 3 0 0 0 6 0a3 3 0 0 0 6 0a3 3 0 0 0 6 0','M9 20v-6h6v6'],
  chair:['M6 19v2','M18 19v2','M5 11V6a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v5','M4 11h16v6H4z'],
  shapes:['C7 7 4','M14 3h7v7h-7z','M3 21l4.5-7 4.5 7z','C17.5 17.5 3.5'],
  flip:['M12 3v18','M8 7 4 12l4 5z','M16 7l4 5-4 5z'],
  layers:['M12 3 2 8l10 5 10-5z','m2 13 10 5 10-5','m2 18 10 5 10-5'],
  slide:['M3 12h18','m7 8-4 4 4 4','m17 8 4 4-4 4'],
  panel:['M4 3v18','M20 3v18','M4 7h16','M4 17h16','M12 7v10'],
  door:['M5 21V4a1 1 0 0 1 1-1h9a1 1 0 0 1 1 1v17','M3 21h18','M13 12h.01'],
  arrow:['M5 12h14','m13 6 6 6-6 6'],move:['M12 2v20','M2 12h20','m9 5 3-3 3 3','m9 19 3 3 3-3','m5 9-3 3 3 3','m19 9 3 3-3 3'],
  eye:['M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z','C12 12 3'],
  gear:['M20 7h-9','M14 17H5','C17 17 3','C7 7 3'],share:['M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8','M16 6l-4-4-4 4','M12 2v13'],
  square:['M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z'],
  undo:['M3 7v6h6','M3 13a9 9 0 1 0 3-7.7L3 8'],alert:['M12 9v4','M12 17h.01','M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z'],
  list:['M8 6h13','M8 12h13','M8 18h13','M3 6h.01','M3 12h.01','M3 18h.01'],pin:['M12 21s7-6.2 7-11a7 7 0 0 0-14 0c0 4.8 7 11 7 11z','C12 10 2.5']
};
function icon(n,cls){ var p=ICONS[n]||ICONS.square; var s=p.map(function(d){ if(d[0]==='C'){ var a=d.slice(1).trim().split(' '); return '<circle cx="'+a[0]+'" cy="'+a[1]+'" r="'+a[2]+'"/>'; } return '<path d="'+d+'"/>'; }).join(''); return '<svg class="ic'+(cls?' '+cls:'')+'" viewBox="0 0 24 24" aria-hidden="true">'+s+'</svg>'; }
/* The menu's markup. One card: a name line, then one row. */
function menuHtml(m,o){
  o=o||{}; var s='<div class="tm-name"'+(o.also?' data-also="1"':'')+'>'+(m.back?'<span class="tm-up" data-act="up">'+icon('back')+'</span>':'')+'<b>'+esc(m.name)+'</b>'+(m.fact?'<span>'+esc(m.fact)+'</span>':'')+(o.also?'<em>'+o.also+icon('chev')+'</em>':'')+'</div>';
  if(o.strip){ s+='<div class="tm-row strip"><button class="tmb ico" data-act="stripback" aria-label="Back">'+icon('back')+'</button>'+o.strip+'</div>'; return s; }
  if(!m.acts.length&&!m.more.length) return s;
  s+='<div class="tm-row">';
  m.acts.forEach(function(a){ s+='<button class="tmb'+(a.main?' main':'')+'" data-act="'+a.k+'">'+icon(a.icon)+'<span>'+esc(a.label)+'</span></button>'; });
  if(m.more.length) s+='<button class="tmb ico" data-act="more" aria-label="More">'+icon('more')+'</button>';
  s+='</div>';
  if(m.hint) s+='<div class="tm-hint">'+esc(m.hint)+'</div>';
  return s;
}
function counterHtml(word,val,k){ return '<span class="cn"><i>'+word+'</i><button data-act="'+k+'-" aria-label="Less">'+icon('minus')+'</button><b>'+val+'</b><button data-act="'+k+'+" aria-label="More">'+icon('plus')+'</button></span>'; }
if(typeof module!=='undefined') module.exports={HALL:HALL,FOYER:FOYER,buildPieces:buildPieces,planSvg:planSvg,pieceSvg:pieceSvg,piecesAt:piecesAt,menuFor:menuFor,menuHtml:menuHtml,icon:icon,counterHtml:counterHtml,chairSpots:chairSpots,serpPoint:serpPoint,serpPath:serpPath,esc:esc,f:f,seedName:seedName};
