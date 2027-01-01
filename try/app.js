{

const $=i=>document.getElementById(i),X=Engine();
const BLANK={start:null,end:null,roads:[]};
const KEY='uk-route-2';
let T=structuredClone(BLANK),R=X.solve([],null,null),ready=false,warn='',info='',arm=null,hot=-1,sel=-1;const past=[];   // arm = 'start' or 'end' while you're setting one
// ---- road files, fetched when they're needed and kept
const files=new Map();let IX=null,waiting=0;
const get=(f,parse)=>{if(!files.has(f)){const p=index().then(()=>fetch(`../data/${f}?v=${IX.v}`)).then(r=>{if(!r.ok)throw Error(f);return new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).text()}).then(parse);p.catch(()=>files.delete(f));files.set(f,p)}return files.get(f)};
const index=async()=>IX??=await fetch('../data/index.json',{cache:'no-cache'}).then(r=>{if(!r.ok)throw Error('index');return r.json()}).then(d=>({...d,s:new Set(d.s),m:new Set(d.m),p:new Set(d.p)}));
async function load(list){      // true if anything new arrived
  await index();const l=list.filter(([k,t])=>IX[k].has(t)&&!X.have[k].has(t));if(!l.length)return false;
  await Promise.all(l.map(([k,t])=>get(`${k}/${t}.bin`,JSON.parse).then(d=>{X.add(k,t,d);files.delete(`${k}/${t}.bin`)})));return true;
}
// one thing at a time: a second tap waits for the first to finish loading
let queue=Promise.resolve();
const next=f=>queue=queue.then(async()=>{const t=setTimeout(()=>{$('say').className='';$('say').textContent='Loading roads…';$('say').hidden=false;waiting=1},250);
  try{await f()}catch(e){console.error(e);warn='Couldn\'t load the roads there. Check your connection and try again.';update()}finally{clearTimeout(t);if(waiting){waiting=0;if($('say').textContent==='Loading roads…')$('say').hidden=true}}});
// Your route stays on this phone. A road is kept with the files it's in, and with its name and the spot you tapped in case the road data is updated.
const save=()=>{if(!IX||!ready)return;try{localStorage.setItem(KEY,JSON.stringify({v:IX.v,start:T.start,end:T.end,roads:T.roads.map(e=>({q:e.q,n:X.label(e),r:e.r,i:e.i===undefined?undefined:X.S[e.i].g,
  f:[...(e.r!==undefined?X.whole(e.r):[]),...(e.i!==undefined?[['s',X.S[e.i].t]]:[])]}))}))}catch{}};
async function restore(){
  let s;try{s=JSON.parse(localStorage.getItem(KEY))}catch{}
  if(!s)return;await index();const same=s.v===IX.v,roads=[];
  await load([s.start,s.end].filter(Boolean).flatMap(p=>X.cover(p.at,1000)));
  for(const e of s.roads){
    if(same){await load(e.f);const o={q:e.q};if(e.r!==undefined)o.r=e.r;if(e.i!==undefined)o.i=X.local.get(e.i);roads.push(o);continue}
    await load(X.cover(e.q,300));const x=X.near(e.q,60,0).find(x=>X.label(x)===e.n);if(x){if(x.r!==undefined)await load(X.whole(x.r));roads.push(x.r!==undefined?{r:x.r,q:e.q}:{i:x.i,q:e.q})}
  }
  T={start:s.start,end:s.end,roads};
}
const spot=async q=>{await load(X.cover(q,300));if(!X.snap(q))await load(X.cover(q,3000));return X.snap(q)};
// The map only moves or turns when you move or turn it. There is no location dot and no suggested route.
const map=new maplibregl.Map({container:'map',style:'https://tiles.openfreemap.org/styles/liberty',bounds:[[-7.6,50],[1.8,58.7]],fitBoundsOptions:{padding:{top:20,bottom:220,left:10,right:10}},maxPitch:0,maxBounds:[[-16,47.5],[9,62.5]],pitchWithRotate:false,touchPitch:false,attributionControl:{compact:true},fadeDuration:0});
window.map=map;window.X=X;window.settled=()=>queue;window.loadAt=q=>load(X.cover(q,3000));
map.addControl(new maplibregl.NavigationControl({showCompass:false}),'bottom-right');
const north=$('north');
map.on('rotate',()=>{north.firstElementChild.style.transform=`rotate(${-map.getBearing()}deg)`});
north.onclick=()=>map.easeTo({bearing:0,duration:300});
setTimeout(()=>document.querySelector('.maplibregl-compact-show')?.classList.remove('maplibregl-compact-show'),6000);
// The map is roads, water and parks. Shops, stops and buildings appear only while you're choosing where to start or finish.
const HIDE=['parking','bicycle_parking','motorcycle_parking','gate','lift_gate','bollard','cycle_barrier','stile','waste_basket','recycling','telephone','atm','drinking_water','garden','brownfield','office','shelter','parcel_locker'];
const PLACES=[],DROP=/^(natural_earth|landuse|landcover|aeroway|airport|boundary|road_area|waterway_(tunnel|other|line_label))|rail|water_name_line/;
function tidy(){
  for(const l of map.getStyle().layers){
    if(DROP.test(l.id)){map.removeLayer(l.id);continue}
    // footpaths go; streets shared with people on foot stay
    if(/path/.test(l.id))map.setFilter(l.id,['all',l.filter,['==',['get','subclass'],'pedestrian']]);
    if(l['source-layer']==='poi'){PLACES.push(l.id);map.setFilter(l.id,['all',l.filter,['!',['in',['get','class'],['literal',HIDE]]],['!',['in',['get','subclass'],['literal',HIDE]]]])}
    if(l['source-layer']==='building')PLACES.push(l.id);
  }
  const bus=map.getLayoutProperty('poi_transit','text-field');
  map.setLayoutProperty('poi_transit','text-field',['case',['==',['get','subclass'],'bus_stop'],'',bus]);
  map.setLayerZoomRange('label_other',12,24);      // district names wait until you zoom in
}

// Roads drawn as in a UK road atlas: thick blue motorways, green main routes, red A roads, yellow B roads, thin pale lanes. The same tiles, other colours and widths.
// Zoomed out, only the roads you'd cross the country on are drawn, and the smaller ones come in softly as there's room for them.
const ROAD={motorway:['#2f7fd0','#1a5596',[1.6,2.6,4,7.5,11,28]],trunk:['#3fa76c','#21754a',[.5,1,2.1,5,8.5,23]],primary:['#e5695e','#a8382f',[0,0,1.2,4,7.2,21]],secondary:['#f5cd5b','#b18b2b',[0,0,.5,3.2,6.2,17]],tertiary:['#fdf3bd','#bbae78',[0,0,0,2.1,5,15]]},REDS=8;
function atlas(){
  const Z=[5,7,9,12,14,20],C=Object.entries(ROAD),by=(f,other)=>['match',['get','class'],...C.flatMap(([c,v])=>[c,f(v)]),other];
  for(const l of map.getStyle().layers){
    const m=/^(road|bridge|tunnel)_(motorway|trunk_primary|secondary_tertiary|motorway_link|link)(_casing)?$/.exec(l.id);if(!m)continue;
    const edge=m[3],slip=/link/.test(m[2]),w=(v,k)=>{const x=v[2][k]*(slip?.6:1);return x&&edge?x+[0,0,.5,1.5,2.2,3][k]:x};
    map.setPaintProperty(l.id,'line-color',by(v=>v[edge?1:0],edge?'#b3a468':'#fdf0a8'));
    map.setPaintProperty(l.id,'line-width',['interpolate',['exponential',1.2],['zoom'],...Z.flatMap((z,k)=>[z,by(v=>w(v,k),edge?k+1:k)])]);
    if(m[1]==='tunnel'&&!edge)map.setPaintProperty(l.id,'line-opacity',.55);
  }
  // red A roads wait until you're close enough to read them
  for(const l of map.getStyle().layers)if(/_(trunk_primary)(_casing)?$/.test(l.id))map.setPaintProperty(l.id,'line-opacity',['interpolate',['linear'],['zoom'],REDS,['match',['get','class'],'primary',0,1],REDS+1,1]);
  for(const id of['road_minor_casing','road_service_track_casing'])map.setPaintProperty(id,'line-color','#bdb8b0');
  for(const id of['highway-name-major','highway-name-minor'])for(const [k,v] of[['text-color','#333'],['text-halo-color','#fff'],['text-halo-width',2],['text-halo-blur',0]])map.setPaintProperty(id,k,v);      // names stay readable over your route
  // road numbers in the colours of their signs
  for(const [id,bg,rim] of[['no-m','#0b5aa8','#fff'],['no-t','#005c3c','#ffd21f'],['no-a','#fff','#111']]){const c=document.createElement('canvas');c.width=40;c.height=32;const x=c.getContext('2d');for(const [k,f] of[[0,rim],[2.5,bg]]){x.fillStyle=f;x.beginPath();x.roundRect(k,k,40-2*k,32-2*k,7-k);x.fill()}
    map.addImage(id,x.getImageData(0,0,40,32),{pixelRatio:2,stretchX:[[10,30]],stretchY:[[10,22]],content:[7,5,33,27]})}
  const N='highway-shield-non-us',pick=(m,t,a)=>['match',['get','class'],'motorway',m,'trunk',t,a];
  for(const [k,v] of[['icon-image',pick('no-m','no-t','no-a')],['icon-text-fit','both'],['text-font',['Noto Sans Bold']],['text-size',11]])map.setLayoutProperty(N,k,v);
  map.setLayerZoomRange(N,6,24);map.setLayoutProperty(N,'symbol-sort-key',pick(0,1,2));map.setLayoutProperty(N,'symbol-spacing',260);
  map.setPaintProperty(N,'text-color',pick('#fff','#ffd21f','#111'));
}

const LINE='#111';      // your route: no road is this colour
const fc=f=>({type:'FeatureCollection',features:f}),ln=(c,p={})=>({type:'Feature',properties:p,geometry:{type:'LineString',coordinates:c}});
const el=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!==undefined)e.textContent=x;return e};
// ---- road signs
const NS='http://www.w3.org/2000/svg';
function icon(s){
  const g=document.createElementNS(NS,'svg');g.setAttribute('viewBox','0 0 60 60');g.setAttribute('aria-hidden','true');
  const path=(d,w,o)=>{const e=document.createElementNS(NS,'path');e.setAttribute('d',d);e.setAttribute('fill','none');e.setAttribute('stroke','currentColor');e.setAttribute('stroke-width',w);e.setAttribute('stroke-linejoin','round');if(o)e.setAttribute('opacity',o);g.append(e)};
  const tip=(x,y,a,z=10)=>{const e=document.createElementNS(NS,'path');e.setAttribute('d',`M0 ${-z}L${z*.95} ${z*.55}L${-z*.95} ${z*.55}Z`);e.setAttribute('transform',`translate(${x} ${y}) rotate(${a})`);e.setAttribute('fill','currentColor');g.append(e)};
  if(s.a==='loose'||s.a==='start')return g;
  const m=s.a==='right'?x=>60-x:x=>x,sd=s.a==='right'?90:-90;
  if(s.a==='round'){
    // the real shape of this roundabout, coming in from the bottom
    const R=17,at=(a,r)=>{const t=(a+180)*Math.PI/180;return[30+r*Math.sin(t),30-r*Math.cos(t)]};
    path(`M30 ${30-R}A${R} ${R} 0 1 1 29.9 ${30-R}Z`,4,.45);
    for(const a of s.ring.arms)if(Math.abs(a-s.ring.out)>8){const p=at(a,R),q=at(a,R+9);path(`M${p}L${q}`,5,.45)}
    const o=Math.min(s.ring.out,350),p=at(o,R),q=at(o,R+6),t=at(o,R+8);
    path(`M30 58V${30+R}A${R} ${R} 0 ${o>180?1:0} 1 ${p}L${q}`,7);tip(t[0],t[1],o+180,9);
    const n=document.createElementNS(NS,'text');for(const[k,v]of[['x',30],['y',36.5],['text-anchor','middle'],['font-size',18],['fill','currentColor']])n.setAttribute(k,v);n.textContent=s.n;g.append(n);
  }else if(s.a==='exit'){path('M40 58V4',8,.45);path('M40 56V44L22 22',8);tip(17,16,-39,11)}
  else if(s.a==='ahead'){path('M30 58V18',9);tip(30,13,0,12)}
  else if(s.a==='from'){const e=document.createElementNS(NS,'circle');for(const[k,v]of[['cx',30],['cy',30],['r',13],['fill','currentColor']])e.setAttribute(k,v);g.append(e)}
  else{if(s.end)path(`M${m(30)} 22H${m(56)}`,9,.45);path(`M${m(s.end?30:40)} 58V22H${m(18)}`,9);tip(m(13),22,sd,12)}
  return g;
}
const SAY={left:'Left',right:'Right',ahead:'Straight on',exit:'Leave the motorway',start:'Start on',loose:''};
// as road signs give it: yards, then quarters of a mile, then whole miles
function distance(m){
  if(m==null)return'';const y=m/.9144,q=Math.round(y/440);
  if(q<1||y<400)return Math.max(50,Math.round(y/50)*50)+' yds';
  if(q<12){const w=q>>2,f=['','¼','½','¾'][q&3];return(w||'')+f+(q>4?' miles':' mile')}
  return Math.round(y/1760)+' miles';
}
function sign(s){
  const c=s.part&&s.a==='exit'?7:s.part?(s.on.c||0):s.c||0,e=el('div','sign '+(c===7?'mw':c===6?'pr':'np')),t=el('div');
  // "Sale A6144" on the real sign: number big, place under it
  const m=/^(.*?)\s*\b([ABM]\d+(?:\(M\))?)$/.exec(s.sign||''),place=m?m[1]:s.sign||'',seen=m?m[2]:'';
  const num=s.part?seen:s.ref||(c===7?s.name:''),name=s.part||num===s.name?'':s.name;
  const rows=[num,name,place&&place!==name?place:''].filter(Boolean);
  if(!rows.length)rows.push(s.on?.ref||s.on?.name||'');
  if(s.shut&&!s.part)rows.push(`No cars ${s.shut}`);
  for(const m of s.more||[]){rows.push(m.name);if(m.shut)rows.push(`${m.name}: no cars ${m.shut}`)}
  rows.forEach((x,k)=>t.append(el(k?'i':'b',x===num&&num?'num':'',x)));
  const far=s.part?'':distance(s.far),side=el('div','side');if(s.j)side.append(el('span','jn',String(s.j)));if(far)side.append(el('span','far',far));
  e.append(icon(s),t);if(side.childNodes.length)e.append(side);
  e.setAttribute('role','img');
  e.ariaLabel=[s.a==='round'?`Roundabout, exit ${s.n}`:(s.end?'At the end, ':'')+SAY[s.a],s.j?'junction '+s.j:'',...rows,far&&'for '+far].filter(Boolean).join(', ');
  return e;
}
const tailSign=s=>sign({...s,part:false,name:T.end.name,ref:'',c:0});
// the lines of the notes that aren't roads: where you start, where you're going, and the space for the next road
const FLAG='M16 56V6M16 9H48L40 20L48 31H16';
function plain(kind,big,small,cls){
  const e=el('div','sign '+cls),t=el('div');let g;
  if(kind==='from')g=icon({a:'from'});
  else{g=document.createElementNS(NS,'svg');g.setAttribute('viewBox','0 0 60 60');g.setAttribute('aria-hidden','true');const r=document.createElementNS(NS,'path');
    for(const[k,v]of[['d',kind==='to'?FLAG:'M30 14V46M14 30H46'],['fill','none'],['stroke','currentColor'],['stroke-width',7],['stroke-linejoin','round'],['stroke-linecap',kind==='to'?'butt':'round']])r.setAttribute(k,v);g.append(r)}
  t.append(el('b','',big));if(small)t.append(el('i','',small));e.append(g,t);return e;
}
// which joined-up stretch of the line a tapped spot is in
const runOf=k=>R.gaps.filter(p=>p&&p<=k).length;
function update(){
  $('ask').hidden=true;
  const a=T.start&&X.snap(T.start.at),z=T.end&&X.snap(T.end.at),n=T.roads.length;
  R=X.solve(T.roads,a?a.node:null,z?z.node:null);save();
  // every junction on the route needs its small streets, for counting exits and working out turns
  const more=X.wants(R);if(more.length&&IX&&more.some(([k,t])=>IX[k].has(t)))next(async()=>{if(await load(more))update()});
  if(ready){
    // one line from start to finish: solid where your roads join up, dashed straight across whatever is still missing, and a dot everywhere you tapped
    const run=[];for(const x of R.items){const l=run[x.run]??=[];l.push(...(l.length?x.p.slice(1):x.p))}
    map.getSource('trip').setData(fc(run.filter(Boolean).map(l=>ln(l))));
    const from=p=>p?(run[runOf(p-1)]?.at(-1)??T.roads[p-1].q):T.start?.at,to=p=>p<n?T.roads[p].q:T.end?.at;
    map.getSource('gaps').setData(fc((n?R.gaps:[0]).map(p=>[from(p),to(p)]).filter(([a,b])=>a&&b).map(l=>ln(l))));
    map.getSource('dots').setData(fc(T.roads.map(e=>({type:'Feature',properties:{},geometry:{type:'Point',coordinates:e.q}}))));
    map.getSource('ends').setData(fc([[T.start,'start'],[T.end,'end']].filter(x=>x[0]).map(([p,kind])=>({type:'Feature',properties:{name:p.name,kind},geometry:{type:'Point',coordinates:p.at}}))));
    for(const id of PLACES)map.setLayoutProperty(id,'visibility',arm?'visible':'none');
  }
  const gaps=n?R.gaps.filter(p=>(p||T.start)&&(p<n||T.end)):[],blank=!n&&!T.start&&!T.end;
  const S=$('say');clearTimeout(S.t);S.className=warn?'bad':'';S.textContent=warn||info;S.hidden=!S.textContent;S.t=setTimeout(()=>{S.hidden=true},7000);warn=info='';
  $('state').textContent=blank?'Plan your own route':!n?'':R.done?'Ready to go':gaps.length?(gaps.length===1?'1 gap left':gaps.length+' gaps left'):'';
  const full=document.body.classList.contains('read');$('open').textContent=full?'Map':'Full screen';
  $('fresh').hidden=blank||full;$('undo').hidden=!past.length||full;$('open').hidden=!n;$('bar').hidden=!!arm||!$('state').textContent&&blank;
  $('arm').hidden=!arm;$('list').hidden=!!arm;$('arm').firstElementChild.textContent=arm==='start'?'Tap the map where you\'re starting.':'Tap the map where you\'re going.';
  const L=$('list');L.replaceChildren();
  const name=p=>p<0?T.start?.name:p>=n?T.end?.name:X.label(T.roads[p]);
  const row=(signs,f,on)=>{const li=el('li'),b=el('button',on?'on':'');b.append(...signs);b.onclick=f;li.append(b);L.append(li);return li};
  // The next thing to do is always a dashed space in the notes, exactly where the missing road will go.
  const slot=p=>{const A=name(p-1),B=name(p),y=n?X.why(T.roads,p):'';
    row([plain('add',n?'Tap the next road':'Tap roads to build your route',y||(!n?'Your route goes through every spot you tap, in any order':A&&B?`Between ${A} and ${B}`:A?`After ${A}`:`Before ${B}`),'slot')],()=>{if(!n){if(T.start)fit([T.start.at],15)}else if((p||T.start)&&(p<n||T.end))lookGap(p);else fit([T.roads[p?p-1:0].q],14)}).className='gap'};
  const place=(kind,ask)=>row([T[kind]?plain(kind==='start'?'from':'to',T[kind].name,'','np'):plain(kind==='start'?'from':'to',ask,'','empty')],()=>search(kind));
  place('start','Where from?');
  R.notes.out.forEach((o,k)=>{if(gaps.includes(o.at))slot(o.at);
    const li=row(o.signs.map(sign),()=>{const s=sel===k&&!document.body.classList.contains('read')?-1:k;if(document.body.classList.contains('read'))shut();sel=s;hot=-1;update();if(s>=0)look(k)},k===sel);if(hot>=o.at&&hot<=o.to)li.className='hot';
    if(k===sel){const x=el('button','off','Remove '+o.name);x.onclick=()=>drop(k);li.append(x);li.classList.add('hot')}});
  if(!R.done)if(gaps.includes(n)||!n||!T.end&&!gaps.length)slot(n);
  if(R.done&&R.notes.tail.length)row(R.notes.tail.map(tailSign),()=>fit([T.end.at],15.5));
  place('end','Where to?');
  // keep the road you just added and the space after it in view
  const h=L.querySelector('.hot'),g=h?(h.nextElementSibling?.className==='gap'?h.nextElementSibling:h):L.querySelector('.gap');
  if(h)h.scrollIntoView({block:'nearest'});(n?g:null)?.scrollIntoView({block:'nearest'});
  document.documentElement.style.setProperty('--ph',document.body.classList.contains('read')?'0px':$('panel').offsetHeight+'px');
}
const fit=(p,z)=>map.fitBounds(p.reduce((b,q)=>b.extend(q),new maplibregl.LngLatBounds(p[0],p[0])),{padding:{top:70,left:50,right:60,bottom:$('panel').offsetHeight+50},maxZoom:z,bearing:map.getBearing(),animate:false});
function lookGap(p){     // the two spots either side of it
  fit([p?T.roads[p-1].q:T.start.at,p<T.roads.length?T.roads[p].q:T.end.at],16);
}
function look(k){     // show the stretch of map behind one line of the notes
  const o=R.notes.out[k];
  fit(o.items.length?o.items.flatMap(x=>x.p):[T.roads[o.at].q],o.items.length?16:14);
}
// ---- search, like the index at the back of an atlas: it finds the place and shows you where it is, and that's all
const flat=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f'’.]/g,'').replace(/[^a-z0-9]+/g,' ').trim();
const rows=t=>t.split('\n').map(l=>{const [k,n,w,x,y]=l.split('\t'),f=flat(n);return{k:+k,n,w,at:[x/1e5,y/1e5],f,a:f+' '+flat(w)}});
async function lookup(v){      // the files that could hold this, and whether there are too many to look through yet
  await index();const w=v.split(' '),last=w[w.length-1],rare=w.filter(x=>!IX.common.includes(x)),dull=w.filter(x=>IX.common.includes(x)).sort((a,b)=>IX.common.indexOf(a)-IX.common.indexOf(b));
  const at=x=>{let a=0,b=IX.w.length-1;while(a<b){const m=(a+b+1)>>1;if(IX.w[m]<=x)a=m;else b=m-1}return a},F=new Set();let more=false;
  for(const x of[...rare,...dull.slice(0,1)]){const a=at(x),b=x===last?at(x+'\uffff'):a;if(b-a>3)more=true;for(let i=a;i<=Math.min(b,a+3);i++)F.add(i)}
  const o=(await Promise.all([...F].map(i=>get(`w/${i}.bin`,rows)))).flat();
  const m=/^(\S+) (\d\w{0,2})$/.exec(v)||/^(\S+)(\d[a-z]{2})$/.exec(v)||[,v,''];      // M34 3LN, m343ln or just m34
  if(IX.p.has(m[1]))o.push(...(await get(`p/${m[1]}.bin`,t=>t.split('\n').map(l=>{const [n,x,y]=l.split('\t');return{k:6,n:m[1].toUpperCase()+' '+n,w:'Postcode',at:[x/1e5,y/1e5],f:v,p:n.toLowerCase(),a:''}}))).filter(e=>e.p.startsWith(m[2])).map(e=>({...e,f:v})));
  return{o,more};
}
// the phone's own back button closes search or full screen, rather than leaving the page
let pushed=false,want=null;
const over=()=>{if(!pushed)try{history.pushState(1,'');pushed=true}catch{}};
const hide=()=>{$('find').hidden=true;if(document.body.classList.contains('read')){document.body.classList.remove('read');update()}};
const shut=()=>{hide();if(pushed){pushed=false;history.back()}};
addEventListener('popstate',()=>{pushed=false;hide()});
function search(kind){if(document.body.classList.contains('read'))document.body.classList.remove('read');want=kind;arm=null;sel=-1;update();over();$('find').hidden=false;$('q').value='';$('q').placeholder=want==='start'?'Where from?':'Where to?';hits();$('q').focus();index().catch(()=>{})}
let asked=0;
async function hits(){
  const v=flat($('q').value),H=$('hits'),me=++asked;$('credit').hidden=!!v;
  if(v.length<2){H.replaceChildren();$('hint').textContent='';return}
  let L;try{L=await lookup(v)}catch{if(me===asked){H.replaceChildren();$('hint').textContent='Search needs an internet connection.'}return}
  if(me!==asked)return;H.replaceChildren();
  const w=v.split(' '),c=map.getCenter().toArray(),o=[],seen=new Set();
  for(const e of L.o){const s=e.f===v?0:e.f.startsWith(v)||v.startsWith(e.f+' ')&&w.every(t=>(' '+e.a).includes(' '+t))?1:w.every(t=>(' '+e.f).includes(' '+t))?2:w.every(t=>(' '+e.a).includes(' '+t))?3:9,id=e.n+e.at;if(s<9&&!seen.has(id)){seen.add(id);o.push([s,Math.min(e.k,4),X.dist(c,e.at),e])}}
  o.sort((a,b)=>a[0]-b[0]||a[1]-b[1]||a[2]-b[2]);      // best match, then towns before roads and shops, then nearest to your map
  $('hint').textContent=o.length?(o.length>40||L.more?'Best matches, nearest to your map first. Type more to narrow it down.':''):L.more?'Keep typing.':'Nothing found. Try the town or postcode, or choose it on the map.';
  for(const [,,,e] of o.slice(0,40)){const li=el('li'),b=el('button','',e.n);b.append(el('small','',e.w));b.onclick=()=>{const k=want;shut();fit([e.at],e.k<2?13:15.5);next(async()=>{
      if(!await spot(e.at)){warn='There\'s no road near there. Try choosing it on the map.';return update()}
      keep();T[k]={at:e.at,name:e.n};update()})};li.append(b);H.append(li)}
}
$('q').oninput=hits;$('quit').onclick=shut;
$('onmap').onclick=()=>{shut();arm=want;update()};
$('unarm').onclick=()=>{arm=null;update()};$('insearch').onclick=()=>search(arm);
const nodes=()=>[T.start&&X.snap(T.start.at).node,T.end&&X.snap(T.end.at).node];
const keep=()=>past.push(JSON.stringify(T));
function add(x){      // the line now goes through this spot; nothing else about it changes
  keep();const e={...(x.r!==undefined?{r:x.r}:{i:x.i}),q:X.spotOn(x.seg,x.q)};({list:T.roads,at:hot}=X.place(T.roads,e,...nodes()));sel=-1;
  const it=X.solve(T.roads,...nodes()).items.filter(x=>x.k===hot+1&&x.on),h=[X.S[x.seg].nm,...it.map(x=>x.s.nm)].find(m=>X.hours[m]);
  if(h!==undefined)warn=`Careful: part of ${X.names[h][0]} is closed to cars ${X.hours[h].replace('-',' to ')}.`;update()}
function drop(k){const o=R.notes.out[k];keep();info=`Removed ${o.name}.`;T.roads.splice(o.at,o.to-o.at+1);hot=sel=-1;update()}
map.on('click',e=>{if(ready)next(()=>tap(e))});
async function tap(e){
  const q=[e.lngLat.lng,e.lngLat.lat];
  if(arm){
    const f=map.queryRenderedFeatures([[e.point.x-14,e.point.y-14],[e.point.x+14,e.point.y+14]]).find(f=>f.sourceLayer==='poi'&&f.properties.name&&f.properties.subclass!=='bus_stop');
    const k=arm;if(!await spot(q)){warn='There\'s no road near there.';return update()}
    keep();T[k]={at:q,name:f?f.properties.name:k==='start'?'Start':'Destination'};arm=null;hot=sel=-1;return update();
  }
  const m=40075016*Math.cos(q[1]*Math.PI/180)/(512*2**map.getZoom()),z=map.getZoom();
  // only what you can see at this zoom, and only what's right under your finger
  const low=z<REDS?6:z<11?5:z<12.5?4:z<14?3:0;
  await load(X.cover(q,20*m).filter(([k])=>k==='m'||z>=11));
  const say=t=>{warn=t;hot=sel=-1;update()},all=X.near(q,20*m,low).filter(x=>x.r!==undefined||z>=13);
  // Tap your line to take that road off. Tap any other road and the line goes through that spot.
  const it=R.items.map(o=>({o,d:X.toLine(q,o.p)})).filter(x=>x.d<20*m).sort((a,b)=>a.d-b.d)[0],dot=T.roads.map((e,k)=>({k,d:X.dist(q,e.q)})).filter(x=>x.d<20*m).sort((a,b)=>a.d-b.d)[0];
  const at=dot&&(!it||dot.d<it.d+8*m)?dot.k:it?.o.on?it.o.k-1:-1,mine=at<0?-1:R.notes.out.findIndex(o=>at>=o.at&&at<=o.to),red=Math.min(it?it.d:1e9,dot?dot.d:1e9);
  const on=x=>R.items.some(o=>(x.r!==undefined?o.s.r===x.r&&!o.s.link:o.i===x.i)&&X.toLine(q,o.p)<20*m)||mine>=0&&X.sameAs(x,T.roads[at]);
  // where roads are too close together to tell apart, it's the one drawn biggest
  const c=all.filter(x=>!on(x)),near=Math.min(...c.map(x=>x.d)),size=x=>x.r===undefined?-1:X.S[x.seg].c,x=c.filter(x=>x.d<near+8*m).sort((a,b)=>size(b)-size(a)||a.d-b.d)[0];
  const put=async()=>{if(x.r!==undefined)await load(X.whole(x.r));await load(X.cover(q,300).filter(([k])=>k==='m'||z>=11));add(x)};
  if(red<1e9&&(!x||red<=x.d)){
    if(mine<0)return x?put():say('That joins two of your roads. Tap one of them to take it off.');
    if(!x||x.r===undefined||x.d>red+8*m)return drop(mine);
    const d=$('ask').querySelector('div');d.replaceChildren();const opt=(t,f)=>{const b=el('button','',t);b.onclick=f;d.append(b)};      // taking one off and adding another are too different to guess between
    opt('Add '+X.label(x),()=>next(put));opt('Remove '+X.label(T.roads[at]),()=>drop(mine));opt('Cancel',()=>{$('ask').hidden=true});$('ask').hidden=false;return;
  }
  return x?put():say('No road there. Zoom in and try again.');
}
// fetch the streets you're looking at, so a tap answers at once
map.on('moveend',()=>{if(map.getZoom()>=13)load(X.cover(map.getCenter().toArray(),300)).catch(()=>{})});
$('fresh').onclick=()=>{keep();T={start:null,end:null,roads:[]};arm=null;hot=sel=-1;update();$('list').scrollTop=0};
$('undo').onclick=()=>{T=JSON.parse(past.pop());arm=null;hot=sel=-1;info='Undone.';update()};
$('open').onclick=()=>{const r=document.body.classList.toggle('read');if(r){sel=hot=-1;over();update();$('list').scrollTop=0}else{document.body.classList.add('read');shut()}};
map.on('load',()=>{
  // Buildings are drawn as flat outlines, not 3D blocks that lean over the streets.
  for(const l of map.getStyle().layers){
    if(l.type==='fill-extrusion')map.removeLayer(l.id);
    else if(l.type==='fill'&&l['source-layer']==='building')map.setLayerZoomRange(l.id,l.minzoom||0,24);
  }
  tidy();atlas();
  // start and destination
  const mark=(id,color,r)=>{const c=document.createElement('canvas');c.width=c.height=48;const x=c.getContext('2d');
    for(const [k,f] of [[2,'#fff'],[8,color]]){x.fillStyle=f;x.beginPath();x.roundRect(k,k,48-2*k,48-2*k,Math.max(0,r-k));x.fill()}
    map.addImage(id,x.getImageData(0,0,48,48),{pixelRatio:2})};
  mark('start','#1b1b1b',24);mark('end','#d4351c',10);
  map.addSource('ends',{type:'geojson',data:{type:'FeatureCollection',features:[]}});
  map.addLayer({id:'ends',type:'symbol',source:'ends',
    layout:{'icon-image':['get','kind'],'icon-allow-overlap':true,'text-allow-overlap':true,'text-field':['get','name'],'text-font':['Noto Sans Bold'],'text-size':15,'text-max-width':9,'text-variable-anchor':['bottom','top','left','right'],'text-radial-offset':1},
    paint:{'text-color':'#1b1b1b','text-halo-color':'#fff','text-halo-width':2}});

  const all=map.getStyle().layers,lastRoad=all.findLastIndex(l=>l['source-layer']==='transportation'&&l.type!=='symbol'),names=all.slice(lastRoad+1).find(l=>l.type==='symbol').id;
  for(const s of['gaps','trip','dots'])map.addSource(s,{type:'geojson',data:fc([])});
  const line=(id,p,source=id)=>map.addLayer({id,type:'line',source,layout:{'line-cap':'round','line-join':'round'},paint:p},names);
  line('gaps-edge',{'line-color':'#fff','line-width':8,'line-dasharray':[.05,1.1]},'gaps');line('gaps',{'line-color':LINE,'line-width':4.5,'line-dasharray':[.1,1.95]});
  line('trip-edge',{'line-color':'#fff','line-width':13},'trip');line('trip',{'line-color':LINE,'line-width':8});
  // one-way arrows, much earlier than the map normally shows them
  for(const id of['road_one_way_arrow','road_one_way_arrow_opposite']){map.setLayerZoomRange(id,13.5,24);map.setLayoutProperty(id,'icon-size',1.3);map.setLayoutProperty(id,'symbol-spacing',110);map.moveLayer(id,names)}
  // which way you're going
  const A=document.createElement('canvas');A.width=A.height=28;const y=A.getContext('2d');y.strokeStyle='#fff';y.lineWidth=5;y.lineCap=y.lineJoin='round';y.beginPath();y.moveTo(9,5);y.lineTo(19,14);y.lineTo(9,23);y.stroke();map.addImage('way',y.getImageData(0,0,28,28),{pixelRatio:2});
  map.addLayer({id:'ways',type:'symbol',source:'trip',layout:{'symbol-placement':'line','symbol-spacing':70,'icon-image':'way','icon-size':1,'icon-allow-overlap':true,'icon-ignore-placement':true}},names);
  map.addLayer({id:'dots',type:'circle',source:'dots',paint:{'circle-radius':8,'circle-color':'#fff','circle-stroke-color':LINE,'circle-stroke-width':5}});map.moveLayer('dots','ends');
  next(async()=>{await restore();ready=true;update();if(T.start&&T.end)fit([T.start.at,T.end.at],16);else if(T.start||T.end)fit([(T.start||T.end).at],14)});
});
map.on('error',()=>{if(!ready)$('say').textContent='The map could not load. It needs an internet connection.'});
}
