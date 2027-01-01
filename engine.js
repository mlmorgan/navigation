// Works out how the roads you picked join up, legally, and writes the notes. It never picks a road for you.
// An entry in the route is {r} for a named road, or {i} for one unnamed piece such as a slip road. Both may carry q, the spot that was tapped.
// Roads arrive a file at a time through add(). Files hold either every street in a small square ('s') or just the main roads, simplified,
// in a big one ('m'). When the small square arrives, its streets take the place of the simplified ones. Ids are the same everywhere.
function Engine(){
  const roads={},names={},hours={},where={},jn={},S=[],adj={},at={},byRoad={},ban=new Set(),long=new Map(),way=new Map();
  const have={s:new Set(),m:new Set()},local=new Map(),rough=new Map();       // rough: simplified pieces, by the small square they stand in for
  const KY=111270,kx=y=>111320*Math.cos(y*Math.PI/180);
  const dist=(a,b)=>Math.hypot((a[0]-b[0])*kx(a[1]),(a[1]-b[1])*KY);
  const drop=(l,i)=>{const k=l?l.indexOf(i):-1;if(k>=0)l.splice(k,1)};
  const FAR=2**23;        // simplified pieces get ids of their own, up here
  function add(kind,key,D){
    if(have[kind].has(key))return;have[kind].add(key);near1.clear();
    const m=kind==='m',G=D.groups;
    for(const g of G){roads[g[0]]=[g[1]||'Unnamed road',g[2],g[3],!g[1]];byRoad[g[0]]??=[];if(g[5]||!where[g[0]])where[g[0]]=g[4]?{m:g[5]||[key]}:{s:g[5]||[key]}}
    for(const r of D.roads)names[r[0]]=[r[1]||'Unnamed road',r[2],r[3]];
    for(const k in D.hours||{})hours[D.roads[k][0]]=D.hours[k];
    for(const k in D.jn||{})jn[+k+D.n]=D.jn[k];
    if(!m)for(const i of rough.get(key)||[]){const s=S[i];s.gone=true;drop(adj[s.u],i);drop(adj[s.v],i);if(s.r>=0)drop(byRoad[s.r],i)}
    D.seg.forEach((a,q)=>{
      const n=D.seg.length-(D.x||[]).length,home=m?D.ts[D.t[q]]:q<n?key:D.xt[q-n],g=(m?FAR:0)+D.b+(q<n?q:D.x[q-n]);
      if(local.has(g)||m&&have.s.has(home))return;
      const p=[];let x=D.o[0],y=D.o[1],L=0;for(let i=6;i<a.length;i+=2){x+=a[i];y+=a[i+1];p.push([x/1e5,y/1e5])}for(let k=1;k<p.length;k++)L+=dist(p[k-1],p[k]);
      const r=a[2]<0?null:D.roads[a[2]],i=S.length,s={g,t:home,m,u:a[0]+D.n,v:a[1]+D.n,r:r?G[r[4]][0]:-1,nm:r?r[0]:-1,c:a[3],one:a[4]&1,link:a[4]&2,rb:a[4]&4,acc:a[4]&8,sign:a[5]<0?'':D.signs[a[5]],back:D.back&&q in D.back?D.signs[D.back[q]]:'',p,L};
      S.push(s);local.set(g,i);(adj[s.u]??=[]).push(i);if(s.v!==s.u)(adj[s.v]??=[]).push(i);at[s.u]=p[0];at[s.v]=p[p.length-1];if(s.r>=0)byRoad[s.r].push(i);
      if(m)rough.has(home)?rough.get(home).push(i):rough.set(home,[i]);
      const xs=p.map(z=>z[0]),ys=p.map(z=>z[1]);s.b=[Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)];
      const T=m?coarse:grid,z=m?G2:G1;for(let X=Math.floor(s.b[0]/z);X<=Math.floor(s.b[2]/z);X++)for(let Y=Math.floor(s.b[1]/z);Y<=Math.floor(s.b[3]/z);Y++){const k=X+','+Y;T.has(k)?T.get(k).push(i):T.set(k,[i])}
    });
    const f=(m?FAR:0)+D.b;
    for(let i=0;i<(D.bans||[]).length;i+=2)ban.add((D.bans[i]+2*f)*33554432+(D.bans[i+1]+2*f)%33554432);
    for(const l of D.long||[]){const e=[l[0]+2*f,...l.slice(1)];long.has(e[0])?long.get(e[0]).push(e):long.set(e[0],[e])}
    for(let i=0;i<(D.way||[]).length;i+=3){const k=local.get(D.way[i]+f);if(k!==undefined)way.set(k,[D.way[i+1],D.way[i+2]])}
  }
  const G1=.004,G2=.05,grid=new Map(),coarse=new Map(),near1=new Map();
  // directed pieces: seg*2 forwards, seg*2+1 backwards
  const head=e=>e&1?S[e>>1].u:S[e>>1].v,pts=e=>e&1?[...S[e>>1].p].reverse():S[e>>1].p;
  const wide=e=>S[e>>1].g*2+(e&1);
  // may you drive from piece e onto piece f? past() starts a walk back over what was driven before e, one piece per call
  function legal(e,f,past){
    if(e>>1===f>>1||ban.has(wide(e)*33554432+wide(f)%33554432))return false;
    if(S[e>>1].acc&&!S[f>>1].acc){const b=past();let x=e;while(x!=null&&S[x>>1].acc)x=b();if(x!=null)return false}   // access only: no cutting through
    for(const l of long.get(wide(f))||[]){
      const want=l.slice(3).reverse(),b=past();let x=e,ok=true;
      for(const g of want){if(!way.has(x>>1)||way.get(x>>1)[0]!==g){ok=false;break}while(x!=null&&way.has(x>>1)&&way.get(x>>1)[0]===g)x=b();if(x==null){ok=false;break}}
      if(ok&&way.has(x>>1)){const [g,d]=way.get(x>>1);if(g===l[1]&&(l[2]<0||l[2]===(d^(x&1))))return false}
    }
    return true;
  }
  const nexts=v=>{const o=[];for(const i of adj[v]||[]){if(S[i].u===v)o.push(i*2);if(S[i].v===v&&!S[i].one)o.push(i*2+1)}return o};
  // finding what was tapped
  function toLine(q,p){let b=1e9;const KX=kx(q[1]);for(let k=1;k<p.length;k++){const ax=(p[k-1][0]-q[0])*KX,ay=(p[k-1][1]-q[1])*KY,bx=(p[k][0]-q[0])*KX,by=(p[k][1]-q[1])*KY,dx=bx-ax,dy=by-ay,t=Math.max(0,Math.min(1,-(ax*dx+ay*dy)/(dx*dx+dy*dy||1)));b=Math.min(b,Math.hypot(ax+t*dx,ay+t*dy))}return b}
  function around(q,m){const s=new Set();for(const [T,G] of[[grid,G1],[coarse,G2]]){const a=m/kx(q[1]),b=m/KY;for(let x=Math.floor((q[0]-a)/G);x<=Math.floor((q[0]+a)/G);x++)for(let y=Math.floor((q[1]-b)/G);y<=Math.floor((q[1]+b)/G);y++)for(const k of T.get(x+','+y)||[])if(!S[k].gone)s.add(k)}return s}
  const isRoad=s=>s.r>=0&&!s.link;
  // everything you could mean by a tap: named roads, and single unnamed pieces
  function near(q,m,minClass){const best=new Map();for(const i of around(q,m)){const s=S[i];if(s.c<minClass)continue;const d=toLine(q,s.p);if(d>m)continue;
      const k=isRoad(s)?'r'+s.r:'i'+i,o=best.get(k);if(!o||d<o.d)best.set(k,{...(isRoad(s)?{r:s.r}:{i}),d,q,seg:i})}
    return[...best.values()].sort((a,b)=>a.d-b.d)}
  function snap(q){let b=null;for(let m=150;!b&&m<3000;m*=3)for(const i of around(q,m)){const s=S[i];if(s.c===7||s.link)continue;const d=toLine(q,s.p);if(!b||d<b.d)b={d,i}}
    if(!b)return null;const s=S[b.i];return{node:dist(q,s.p[0])<dist(q,s.p[s.p.length-1])?s.u:s.v}}
  const label=e=>e.r!==undefined?roads[e.r][0]:S[e.i].link?'Slip road':S[e.i].rb?'Roundabout':'Unnamed road';

  class Heap{constructor(){this.a=[]}push(k,v){const a=this.a;let i=a.push([k,v])-1;while(i){const p=(i-1)>>1;if(a[p][0]<=a[i][0])break;[a[p],a[i]]=[a[i],a[p]];i=p}}
    pop(){const a=this.a,t=a[0],l=a.pop();if(a.length){a[0]=l;let i=0;for(;;){let c=2*i+1;if(c>=a.length)break;if(c+1<a.length&&a[c+1][0]<a[c][0])c++;if(a[i][0]<=a[c][0])break;[a[i],a[c]]=[a[c],a[i]];i=c}}return t}}

  // Your route is a line through the spots you tapped, in order. Each entry is a road (or one unnamed piece) and the spot on it.
  // A spot covers the piece of road under it, and the other carriageway beside it, as you can't choose which side you'll be on.
  const bear=s=>deg(s.p[0],s.p[s.p.length-1]);
  function under(e){
    let b=null,o=null;for(const i of byRoad[e.r]||[]){const s=S[i];if(s.link)continue;const d=toLine(e.q,s.p);if(!b||d<b.d)b={d,i}}
    if(!b)return new Set();const w=bear(S[b.i]);
    if(S[b.i].one)for(const i of around(e.q,150)){const s=S[i];if(s.r!==e.r||s.link||!s.one||s.rb||Math.abs(diff(w,bear(s)))<90)continue;const d=toLine(e.q,s.p);if(d<150&&(!o||d<o.d))o={d,i}}
    return new Set(o?[b.i,o.i]:[b.i]);
  }
  // Follows the entries in order. Layer 0 gets from the start to the first road; after that you may only use the road you're on,
  // plus slip roads, roundabouts and the unnamed bits that join it to the next one. A layer with `at` begins at a tapped spot.
  // Wrong ways and banned turns don't exist here.
  function run(list,start){
    const L=[];list.forEach((x,k)=>{if(x.r===undefined)return L.push({i:x.i,e:k+1});if(!k||list[k-1].r!==x.r)L.push({r:x.r,e:k+1});L.push({r:x.r,e:k+1,at:under(x)})});
    const hit=(k,i)=>{const t=k?L[k-1]:null;return!!t&&(t.r!==undefined?S[i].r===t.r&&!S[i].link:i===t.i)};
    const meets=(k,v)=>adj[v].some(j=>hit(k,j)),touches=(k,v)=>adj[v].some(j=>hit(k,j)||hit(k+1,j));
    const layers=[];let init=new Map();const free=start==null;
    if(free&&L.length){layers.push(new Map());for(const i of L[0].r!==undefined?L[1].at:[L[0].i]){init.set(i*2,{c:0,from:null});if(!S[i].one)init.set(i*2+1,{c:0,from:null})}}
    for(let k=free?1:0;k<=L.length;k++){
      const ends=k===0||k===L.length||!!(L[k-1]&&L[k-1].i!==undefined)||!!(L[k]&&L[k].i!==undefined),seen=new Map(),h=new Heap(),ni=new Map(),at=L[k]&&L[k].at;
      const cost=f=>{const i=f>>1,s=S[i];
        if(k&&hit(k,i))return 1;if(s.rb)return 1.2;if(s.link)return 1.5;if(s.r<0)return s.c>0||ends?3:0;
        if(s.L<30&&(adj[head(f)]||[]).some(j=>S[j].link||S[j].rb||hit(k,j)||hit(k+1,j)))return 3;   // the few metres inside a junction
        if(k&&meets(k,s.u)&&meets(k,s.v))return 3;     // straight across another road and back onto your own
        if(roads[s.r][3]&&touches(k,s.u)&&touches(k,s.v))return 3;   // one unnamed piece with your roads at both ends
        return 0};
      const go=(c,from,v)=>{for(const f of nexts(v)){if(from!=null&&!legal(from,f,past(from)))continue;const s=S[f>>1];
          if(!at&&hit(k+1,f>>1)){const w=c+s.L;if(!(ni.get(f)?.c<=w))ni.set(f,{c:w,from})}
          if(seen.has(f))continue;const w=cost(f);if(w)h.push(c+s.L*w,{f,from})}};
      const past=e=>()=>{let q=k,x=e;return()=>{if(x==null)return null;let r=(q===k?seen:layers[q]).get(x);while(r&&r.same)r=layers[--q].get(x);x=r?r.from??null:null;if(r&&r.entry)q--;return x}};
      if(!k)go(0,null,start);
      init.forEach((e,f)=>h.push(e.c,{f,from:e.from,entry:true,same:e.same}));
      while(h.a.length){const [c,x]=h.pop();if(seen.has(x.f))continue;seen.set(x.f,{c,from:x.from,entry:x.entry,same:x.same});if(at&&at.has(x.f>>1))ni.set(x.f,{c,from:x.f,same:true});go(c,x.f,head(x.f))}
      layers.push(seen);if(k===L.length)break;
      if(!ni.size)return{L,layers,fail:L[k].e-1};
      init=ni;
    }
    return{L,layers,fail:-1};
  }
  function trace({L,layers},f){
    const items=[];
    for(let k=layers.length-1;k>=0&&f!=null;k--)for(;;){const e=layers[k].get(f);if(!e)return null;if(e.same)break;
      const s=S[f>>1],t=L[k-1];items.push({f,i:f>>1,s,p:pts(f),v:head(f),k:t?t.e:0,on:!!t&&(t.r!==undefined?s.r===t.r&&!s.link:f>>1===t.i)});
      f=e.from;if(e.entry||f==null)break}
    return items.reverse();
  }
  function reach(list,start){        // the cheapest legal way to the last spot
    const R=run(list,start);if(R.fail>=0)return{fail:R.fail};
    const t=R.L[R.L.length-1];let b=null;
    for(const [f,e] of R.layers[R.layers.length-1])if((t.at?e.same:f>>1===t.i)&&(!b||e.c<b.w))b={w:e.c,f};
    return b?{f:b.f,items:trace(R,b.f)}:{fail:list.length-1};
  }
  // Breaks the list into stretches that join up legally. The first is tied to the start if it can be; the rest hang free.
  const endsAt=(R,end)=>{let b=null;if(end!=null)for(const [f,e] of R.layers[R.layers.length-1])if(head(f)===end&&(!b||e.c<b.c))b={c:e.c,f};return b};
  function split(list,start,end){
    const C=[];let i=0,a=start??null,tied=false;
    while(i<list.length){
      let R=run(list.slice(i),a),n=R.fail<0?list.length-i:R.fail;
      if(!n&&a!=null){a=null;continue}
      n=Math.max(n,1);C.push({at:i,list:list.slice(i,i+n),from:a,R:R.fail<0?R:null});if(a!=null)tied=true;i+=n;a=null}
    const last=C[C.length-1],fin=last&&last.R?endsAt(last.R,end):null;
    return{C,tied,fin,holes:(tied?0:1)+Math.max(0,C.length-1)+(fin?0:1)};
  }
  // the part of a line from one end to the spot nearest q
  function upto(p,q){let b={d:1e12};const KX=kx(q[1]);for(let k=1;k<p.length;k++){const ax=(p[k-1][0]-q[0])*KX,ay=(p[k-1][1]-q[1])*KY,dx=(p[k][0]-p[k-1][0])*KX,dy=(p[k][1]-p[k-1][1])*KY,t=Math.max(0,Math.min(1,-(ax*dx+ay*dy)/(dx*dx+dy*dy||1))),d=Math.hypot(ax+t*dx,ay+t*dy);if(d<b.d)b={d,k,c:[p[k-1][0]+(p[k][0]-p[k-1][0])*t,p[k-1][1]+(p[k][1]-p[k-1][1])*t]}}
    return[...p.slice(0,b.k),b.c]}
  // a short length of the road either side of the spot you tapped
  function stub(e,m){
    const s=lines(e).reduce((b,s)=>{const d=toLine(e.q,s.p);return!b||d<b.d?{d,p:s.p}:b},null).p;
    const half=p=>{const l=upto(p,e.q).reverse(),o=[l[0]];let left=m;for(let k=1;k<l.length&&left>0;k++){const d=dist(l[k-1],l[k]);o.push(d<=left?l[k]:[l[k-1][0]+(l[k][0]-l[k-1][0])*left/d,l[k-1][1]+(l[k][1]-l[k-1][1])*left/d]);left-=d}return o};
    return[...half(s).reverse(),...half([...s].reverse()).slice(1)]}
  function solve(list,start,end){
    const {C,tied,fin,holes}=split(list,start,end),done=!!list.length&&!holes;let items=[],out=[],tail=[];
    C.forEach((c,n)=>{
      const f=n===C.length-1?fin:null;let it=[];
      if(f)it=trace(c.R,f.f)||[];else if(c.from!=null||c.list.length>1)it=reach(c.list,c.from).items||[];
      const G=[],of=[0];c.list.forEach((e,k)=>{if(k&&sameAs(e,c.list[k-1]))G[G.length-1].to=c.at+k;else G.push({e,at:c.at+k,to:c.at+k});of.push(G.length)});      // tapping one road twice is still one road
      const N=notes(it.map(x=>({...x,k:of[x.k]})),G.map(g=>g.e),!!f,c.from!=null);if(f)tail=N.tail;
      N.out.forEach((o,k)=>out.push({...o,at:G[k].at,to:G[k].to}));
      const I=it.map(x=>({...x,k:x.k+c.at,run:n}));      // a loose end stops at the spot you tapped
      if(I.length&&c.from==null)I[0].p=upto([...I[0].p].reverse(),c.list[0].q).reverse();
      if(I.length&&!f){const z=I[I.length-1];z.p=upto(z.p,c.list[c.list.length-1].q)}
      items.push(...I);
    });
    // where something is still missing: the number is how many taps come before it
    const gaps=[...(tied?[]:[0]),...C.slice(1).map(c=>c.at),...(fin||!list.length?[]:[list.length])];
    return{items,done,gaps,holes,notes:{out,tail}};
  }
  // How far apart two things are, in a straight line, at their closest. A thing is a spot or a road.
  const lines=e=>Array.isArray(e)?[{p:[e],b:[...e,...e]}]:e.r!==undefined?byRoad[e.r].map(i=>S[i]):[S[e.i]];
  const tag=e=>Array.isArray(e)?e.join():e.r!==undefined?'r'+e.r:'i'+e.i;
  function apart(a,b){
    if(!a||!b)return{d:0};const key=tag(a)+' '+tag(b);if(near1.has(key))return near1.get(key);
    let m={d:1e12};const A=lines(a),B=lines(b),KX=kx(A[0].b[1]);
    for(const s of A)for(const t of B){const gx=Math.max(0,s.b[0]-t.b[2],t.b[0]-s.b[2])*KX,gy=Math.max(0,s.b[1]-t.b[3],t.b[1]-s.b[3])*KY;if(gx*gx+gy*gy>=m.d)continue;
      for(const p of s.p)for(const q of t.p){const x=(p[0]-q[0])*KX,y=(p[1]-q[1])*KY,d=x*x+y*y;if(d<m.d)m={d,p,q}}}
    m={...m,d:Math.sqrt(m.d)};near1.set(key,m);return m}
  const sameAs=(a,b)=>a.r!==undefined?a.r===b.r:a.i===b.i;
  // Where a new spot goes in the line: where it joins up best, then where it adds the least distance. Nothing else in the line moves.
  // Two spots on the same road belong together, so whether they join up doesn't say which comes first.
  function place(list,x,start,end){
    const Q=[start!=null?at[start]:null,...list.map(e=>e.q),end!=null?at[end]:null],d=(a,b)=>a&&b?dist(a,b):0;let b=null;
    for(let p=0;p<=list.length;p++){const l=[...list.slice(0,p),x,...list.slice(p)],w=d(Q[p],x.q)+d(x.q,Q[p+1])-d(Q[p],Q[p+1]),s=split(l,start,end),h=s.holes-s.C.filter(c=>c.at&&sameAs(l[c.at],l[c.at-1])).length;if(!b||h<b.h||h===b.h&&w<b.w)b={w,h,list:l,at:p}}
    return b;
  }
  function why(list,p){
    const a=list[p-1],b=list[p];
    if(!a||!b)return'';
    const own=e=>(e.r!==undefined?byRoad[e.r].filter(i=>!S[i].link):[e.i]).map(i=>S[i]),T=new Set(own(b).flatMap(s=>[s.u,s.v]));
    if(!own(a).some(s=>T.has(s.u)||T.has(s.v)))return'';
    if(sameAs(a,b))return `${label(a)} breaks here. Tap a road in between.`;
    const part=(a.r!==undefined?byRoad[a.r]:[a.i]).some(i=>S[i].acc)?` Part of ${label(a)} is for access only.`:'';
    return `You can't legally get from ${label(a)} onto ${label(b)} this way.${part}`;
  }

  const deg=(a,b)=>Math.atan2((b[0]-a[0])*kx(a[1]),(b[1]-a[1])*KY)*180/Math.PI,diff=(a,b)=>(b-a+540)%360-180;
  function along(items,q,dir,m){  // the point m metres before or after the start of item q
    let left=m,prev=items[q]?items[q].p[0]:null;
    for(let j=dir>0?q:q-1;j>=0&&j<items.length;j+=dir){const p=dir>0?items[j].p:[...items[j].p].reverse();
      for(let k=0;k<p.length;k++){if(prev){const d=dist(prev,p[k]);if(d>=left)return[prev[0]+(p[k][0]-prev[0])*left/d,prev[1]+(p[k][1]-prev[1])*left/d];left-=d}prev=p[k]}}
    return prev}
  // Which way each road leaves a junction, looking a little way along it.
  function arm(v,i){
    let m=30,n=v,j=i,prev=at[v];const been=new Set();
    for(;;){been.add(j);const s=S[j],p=s.u===n?s.p:[...s.p].reverse();for(const q of p){const d=dist(prev,q);if(d>=m)return deg(at[v],[prev[0]+(q[0]-prev[0])*m/d,prev[1]+(q[1]-prev[1])*m/d]);m-=d;prev=q}
      n=s.u===n?s.v:s.u;const o=adj[n].filter(k=>!been.has(k)&&(S[k].r===s.r&&s.r>=0||adj[n].length===2));if(o.length!==1)return deg(at[v],prev);j=o[0]}
  }
  // Is piece b simply where piece a goes next? Yes if each is the other's straightest partner at the junction, so nobody would call it a turn.
  function carriesOn(v,a,b){
    const A=adj[v],W=new Map(A.map(i=>[i,arm(v,i)])),bend=(i,j)=>180-Math.abs(diff(W.get(i),W.get(j)));
    const best=i=>A.filter(j=>j!==i).sort((x,y)=>bend(i,x)-bend(i,y))[0];
    return best(a)===b&&best(b)===a;
  }
    // The shape of a roundabout as you meet it: every exit's angle, clockwise from where you come in (0 = back the way you came).
  function ring(it,q,to){
    const go=[it[q].f],seen=new Set([it[q].i]);for(let f=it[q].f;go.length<40;){const g=nexts(head(f)).find(g=>S[g>>1].rb&&!seen.has(g>>1));if(g===undefined)break;seen.add(g>>1);go.push(g);f=g}
    const P=go.flatMap(f=>pts(f)),c=[P.reduce((s,p)=>s+p[0],0)/P.length,P.reduce((s,p)=>s+p[1],0)/P.length];
    const zero=deg(c,it[q].p[0]),ang=v=>(deg(c,at[v])-zero+720)%360,arms=[];let out=360;
    go.forEach((f,k)=>{const v=head(f);if(nexts(v).some(g=>!S[g>>1].rb))arms.push(ang(v))});
    out=ang(it[to].v);return{arms,out:out<5?360:out};
  }
  // One sign for each thing you do. a = left, right, ahead, exit, round, start or arrive; the sign shows the road you're then on.
  function notes(it,list,done,tied){
    const out=[],first=[];
    // the road as a sign shows it. From piece q on, it lists the names you'll meet, up to the next thing you do on that road.
    // A numbered road goes by its number, so only the name where you join it is given, and any stretch that's shut to cars at times.
    const road=(k,q,z)=>{const x=list[k-1];if(!x)return{name:'',ref:'',c:0};if(x.r===undefined)return{name:label(x),ref:'',c:S[x.i].c};
      const R=roads[x.r],o={name:R[1]&&R[1]!==R[0]||R[1]&&!/^M/.test(R[1])?'':R[0],ref:R[1],c:R[2],more:[]};
      if(q!=null){const n=[];for(let j=q;j<(z??it.length);j++){const y=it[j];if(y.k!==k||!y.on||y.s.rb||n.includes(y.s.nm))continue;if(!n.length)o.c=names[y.s.nm][2];n.push(y.s.nm)}
        const w=[];for(const m of n){const t=names[m][0];if(t===R[1]||w.some(a=>a.name===t)||R[1]&&m!==n[0]&&!hours[m])continue;w.push({name:t,shut:hours[m]})}
        if(w.length){o.name=w[0].name;o.shut=w[0].shut;o.more=w.slice(1)}}
      return o};
    const signAt=(q,to)=>{for(let j=q;j<it.length&&j<=to;j++){const w=it[j].f&1?it[j].s.back:it[j].s.sign;if(w)return w}return''};
    const put=(k,o,at=here)=>out.push({k,at,...o}); let here=0;                     // k = the road you're on when you do it
    let busy=-1;      // up to here is already described
    for(let q=0;q<it.length;q++){
      const x=it[q],pv=it[q-1];here=q;
      if(x.s.rb&&!(pv&&pv.s.rb)){
        let j=q,n=0;while(j<it.length&&it[j].s.rb){if(nexts(it[j].v).some(f=>!S[f>>1].rb&&f>>1!==it[j].i))n++;j++}
        if(j<it.length){put(x.k,{a:'round',n,ring:ring(it,q,j-1),sign:signAt(j,j+1),to:j});busy=j}
        continue;
      }
      if(!pv||q<=busy)continue;
      const a=along(it,q,-1,30),b=along(it,q,1,45);let t=diff(deg(a,x.p[0]),deg(along(it,q,1,x.s.L<15?12:3),b));
      // A gentle fork off a road that carries on isn't "straight on": it's to the left or right of the road you're leaving.
      const act=()=>{if(Math.abs(t)>=30)return t<0?'left':'right';
        const e=pv.on&&(!x.on||x.k!==pv.k)&&list[pv.k-1],c=e&&e.r!==undefined?nexts(pv.v).find(f=>f>>1!==pv.i&&f>>1!==x.i&&S[f>>1].r===e.r&&!S[f>>1].link):undefined;
        return c===undefined?'ahead':diff(arm(pv.v,c>>1),arm(pv.v,x.i))<0?'left':'right'};
      const own=(i,e)=>e.r!==undefined?S[i].r===e.r&&!S[i].link:false,goesOn=e=>nexts(pv.v).some(f=>f>>1!==pv.i&&f>>1!==x.i&&own(f>>1,e));
      if(pv.on&&!x.on){                       // leaving the road you're on
        const e=list[pv.k-1];let to=q;while(to+1<it.length&&!it[to].on)to++;
        if(to===it.length-1&&!it[to].on){if(done&&!x.s.link)put(pv.k,{a:act(),arrive:true});busy=it.length;continue}
        let rb=q;while(rb<=to&&!it[rb].s.rb)rb++;
        const mw=pv.s.c===7&&!pv.s.link,more=goesOn(e)||mw&&x.s.link&&nexts(pv.v).some(f=>S[f>>1].c===7&&!S[f>>1].link);      // the motorway may carry on under another number
        if(mw&&more)put(pv.k,{a:'exit',j:jn[pv.v],sign:signAt(q,rb<=to?rb:to),to:rb<=to?null:to});
        else if(rb<=to&&rb-q<3)continue;      // the roundabout says it
        else{
          // where a road simply ends, what matters is which way you come out, not the first bend of the slip road
          if(!more&&it[to].on){const u=diff(deg(a,x.p[0]),deg(it[to].p[0],along(it,to,1,45)));if(Math.abs(u)<150)t=u}
          put(pv.k,{a:act(),end:!more,sign:signAt(q,to),to:rb<=to?null:to})}
        busy=mw&&rb<=to?q:to;
      }else if(pv.on&&x.on&&pv.k!==x.k){      // straight from one road onto the next
        const e=list[pv.k-1],J=pv.s.c===7&&x.s.link&&goesOn(e)?jn[pv.v]:0;
        const on=!J&&carriesOn(pv.v,pv.i,x.i);
        put(pv.k,J?{a:'exit',j:J,sign:signAt(q,q),to:q}:{a:on?'ahead':act(),end:!on&&!goesOn(e),sign:signAt(q,q),to:q});
      }else if(pv.on&&x.on&&pv.s.nm!==x.s.nm&&!carriesOn(pv.v,pv.i,x.i)&&act()!=='ahead'){     // the number turns off here onto a street of another name
        put(pv.k,{a:act(),end:!nexts(pv.v).some(f=>f>>1!==pv.i&&S[f>>1].nm===pv.s.nm),sign:signAt(q,q),to:q});
      }else if(pv.on&&x.on&&Math.abs(t)>40){  // your road turns off at a junction and something of the same name carries on
        if(nexts(pv.v).some(f=>{const s=S[f>>1];if(f>>1===pv.i||f>>1===x.i||s.nm!==x.s.nm||s.link||s.L<15)return false;const p=pts(f);return Math.abs(diff(deg(a,p[0]),deg(p[0],p[1])))<Math.abs(t)-20}))
          put(pv.k,{a:act(),to:q});
      }
    }
    // hand each sign to the road it leads onto
    const per=list.map(()=>[]),tail=[],from=k=>it.findIndex(x=>x.k===k&&x.on);
    // Staying on a numbered road isn't a sign of its own: its number is on the signs at every junction. It goes inside that road's sign, as a small icon.
    // Coming off a slip road onto it still counts, because that's where you pick your direction, and so does turning back along it.
    const stays=o=>{const e=list[o.k-1],j=it.findIndex((x,i)=>i>=o.at&&x.on&&!x.s.rb);if(o.arrive||j<0||it[j].k!==o.k||e?.r===undefined||!roads[e.r][1]||!it.some((x,i)=>i<o.at&&x.k===o.k&&x.on&&!x.s.rb&&!x.s.link))return false;
      const p=along(it,o.at,-1,200);return dist(p,along(it,j,1,200))>dist(p,it[o.at].p[0])};
    const say=out.filter(o=>!stays(o)&&!(o.a==='ahead'&&!o.arrive&&o.to!=null&&it[o.to].on&&it[o.to].k===o.k));      // carrying on along your own road is nothing to do
    // how long you stay on a road: from where you join it to the next thing you do. Not known where it runs into a gap.
    const len=(a,m)=>{const z=say[m];if(!z&&!done)return null;let d=0;for(let j=a;j<(z?z.at:it.length);j++)d+=it[j].s.L;return d};
    say.forEach((o,m)=>{const n=o.to!=null&&it[o.to]&&it[o.to].on?it[o.to].k:0;
      if(o.arrive)tail.push({...o,on:road(o.k)});
      else if(n){const z=say.slice(m+1).find(p=>p.to!=null);per[n-1].push({...o,on:road(o.k),...road(n,o.to,z&&z.to),far:len(o.to,m+1)})}
      else (per[o.k]||tail).push({...o,on:road(o.k),part:true})});
    per.forEach((l,k)=>{
      const f=from(k+1),own=l.find(o=>!o.part&&o.k!==k+1);      // the sign that gets you onto this road, not one further along it
      const turn=say.find(p=>p.to!=null&&p.to>f&&p.k===k+1),mine=f<0?road(k+1):road(k+1,f,turn&&turn.to);
      if(own)return;
      if(!k)l.unshift({a:tied?'start':'loose',...mine,far:tied&&it.length?len(0,0):null});
      else if(f>=0){const rb=l.find(o=>!o.part&&o.a==='round'&&o.at===f),q=rb&&l.filter(o=>o.part).pop();      // you join it at a roundabout, and that sign says so
        if(rb){if(q)Object.assign(q,mine,{part:false,far:null});return}
        const nx=say.findIndex(p=>p.at>f),far=len(f,nx<0?say.length:nx),p=l.filter(o=>o.part).pop();if(p)Object.assign(p,mine,{part:false,far});else l.unshift({a:'ahead',on:road(k),...mine,far})}});
    // what you do to stay on a road goes inside that road's sign, with how far it is to each from the last, and then to the end
    for(const o of out)if(stays(o)&&!(o.a==='ahead')){const l=per[o.k-1].filter(s=>!s.part),s=l.filter(s=>(s.to??0)<=o.at).pop()||l[0];if(!s)continue;
      let d=0;for(let j=s.at2??s.to??Math.max(0,from(o.k));j<o.at;j++)d+=it[j].s.L;s.at2=o.at;(s.stay=s.stay||[]).push({...o,leg:d});if(s.far!=null)s.rest=(s.rest??s.far)-d}
    return{first,tail,out:list.map((x,k)=>({name:label(x),signs:per[k],items:it.filter(o=>o.k===k+1)}))};
  }
  // Which files does this need? Small squares have to be there wherever something happens on the route, so that every junction is complete.
  const size=k=>k==='s'?4096:256,sq=(k,x,y)=>{const n=size(k);return Math.floor((x+180)/360*n)*n+Math.floor((1-Math.asinh(Math.tan(y*Math.PI/180))/Math.PI)/2*n)};
  function cover(q,m){       // the files around a spot
    const o=[],a=m/kx(q[1]),b=m/KY;for(const [k,e] of[['s',0],['m',.09]]){const n=size(k),A=sq(k,q[0]-a-e,q[1]+b+e*.6),Z=sq(k,q[0]+a+e,q[1]-b-e*.6);for(let x=Math.floor(A/n);x<=Math.floor(Z/n);x++)for(let y=A%n;y<=Z%n;y++)o.push([k,x*n+y])}return o}
  const whole=r=>Object.entries(where[r]||{}).flatMap(([k,l])=>l.map(t=>[k,t]));
  function wants(R){
    const o=new Set(),I=R.items,big=x=>x.s.rb||x.s.link||!x.on;
    I.forEach((x,n)=>{const p=I[n-1];if(big(x))o.add(x.s.t);if(p&&p.run===x.run&&(big(x)||big(p)||p.k!==x.k||p.s.nm!==x.s.nm)){o.add(x.s.t);o.add(p.s.t)}});
    return[...o].filter(t=>!have.s.has(t)).map(t=>['s',t])}
  const find=(name,q)=>{let b=null;for(const m of[300,3000])if(!b)for(const i of around(q,m)){const s=S[i];if(s.nm>=0&&!s.link&&(names[s.nm][0]===name||roads[s.r][1]===name)){const d=toLine(q,s.p);if(!b||d<b.d)b={r:s.r,q,d,i}}}return b};
  return{add,have,where,cover,whole,wants,local,sq,hours,names,find,toLine,S,byRoad,at,roads,arm,near,snap,solve,split,place,stub,spotOn:(i,q)=>upto(S[i].p,q).at(-1),apart,why,sameAs,label,dist,run,legal};
}
if(typeof module!=='undefined')module.exports=Engine;
