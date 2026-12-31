// Builds random routes by tapping random nearby roads, then checks every step against the raw files, on its own.
const {X,load,solve}=require('./load.js'),fs=require('fs'),z=require('zlib'),path=require('path');
const PLACES={manchester:[-2.24,53.47],london:[-.12,51.51],cumbria:[-3.2,54.6],belfast:[-5.93,54.6],highlands:[-4.2,57.45],cornwall:[-5.0,50.3]};
let seed=+process.argv[3]||7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
const c=PLACES[process.argv[2]||'manchester'];for(const dx of[-.06,0,.06])for(const dy of[-.03,0,.03])load(X.cover([c[0]+dx,c[1]+dy],300));
const ban=new Set(),read=new Set(),one=new Map(),F=2**23;
const raw=()=>{for(const k of'sm')for(const t of X.have[k]){if(read.has(k+t))continue;read.add(k+t);const D=JSON.parse(z.gunzipSync(fs.readFileSync((process.env.DATA||path.join(__dirname,"../data"))+`/${k}/${t}.bin`))),b=D.b+(k==='m'?F:0);
  for(let i=0;i<(D.bans||[]).length;i+=2)ban.add((D.bans[i]+2*b)+'_'+(D.bans[i+1]+2*b));D.seg.forEach((a,i)=>{const n=D.seg.length-(D.x||[]).length;one.set(b+(i<n?i:D.x[i-n]),[a[4]&1,a[0]+D.n,a[1]+D.n])})}};
let routes=0,steps=0,whole=0,taps=0,refused=0,slow=0;const bad={wrongWay:0,jump:0,banned:0,uTurn:0,cutThrough:0,twice:0,count:0};const t0=Date.now();
const pool=[...X.S.keys()].filter(i=>!X.S[i].gone&&!X.S[i].m&&X.S[i].c<7);
while(Date.now()-t0<20000){
  const s=X.S[pool[Math.floor(rnd()*pool.length)]],q=s.p[0],st=X.snap(q);let w=q,l=[];const S0=rnd()<.7?st.node:null,en=X.snap([q[0]+(rnd()-.5)*.03,q[1]+(rnd()-.5)*.02]),E0=rnd()<.5&&en?en.node:null;
  for(let k=0;k<7;k++){
    if(l.length&&rnd()<.7){const e=l[l.length-1],own=e.r!==undefined?X.byRoad[e.r]:[e.i],y=X.S[own[Math.floor(rnd()*own.length)]];w=y.p[rnd()<.5?0:y.p.length-1]}else w=[w[0]+(rnd()-.5)*.02,w[1]+(rnd()-.5)*.012];
    const near=X.near(w,120,0).filter(x=>!l.some(e=>X.sameAs(e,x)));if(!near.length)continue;const x=near[Math.floor(rnd()*Math.min(4,near.length))];taps++;
    if(x.r!==undefined)load(X.whole(x.r));const t=Date.now(),r=X.place(l,{...(x.r!==undefined?{r:x.r}:{i:x.i}),q:w},S0,E0);if(r.list)l=X.mend(r.list,S0,E0);else refused++;slow=Math.max(slow,Date.now()-t);
    if(l.some((e,i)=>i&&X.sameAs(e,l[i-1])))bad.twice++;
  }
  if(!l.length)continue;const z=l[l.length-1],E1=rnd()<.5?E0:X.S[z.r!==undefined?X.byRoad[z.r][0]:z.i].v;l=X.mend(l,S0,E1);const R=solve(l,S0,E1),I=R.items;raw();routes++;if(R.done)whole++;if(R.notes.out.length!==l.length)bad.count++;
  I.forEach((x,k)=>{steps++;const g=X.S[x.i].g,[o,u,v]=one.get(g);if(x.f&1&&o)bad.wrongWay++;const p=I[k-1];if(!p||p.run!==x.run)return;
    const [,pu,pv]=one.get(X.S[p.i].g);if((p.f&1?pu:pv)!==(x.f&1?v:u))bad.jump++;if(p.i===x.i)bad.uTurn++;if(ban.has(X.S[p.i].g*2+(p.f&1)+'_'+(g*2+(x.f&1))))bad.banned++;
    if(X.S[p.i].acc&&!X.S[x.i].acc&&I.slice(0,k).some(y=>y.run===x.run&&!X.S[y.i].acc))bad.cutThrough++});
}
console.log(process.argv[2]||'manchester',{routes,whole,taps,refused,steps,slowestTapMs:slow},JSON.stringify(bad),Object.values(bad).some(Boolean)?'FAIL':'ok');
if(Object.values(bad).some(Boolean))process.exitCode=1;
