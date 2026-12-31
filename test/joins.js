// How roads get joined: no driving past and turning round unless you ask for it, a connecting road goes where it saves the detour,
// and an unnamed lane is one road for as long as it simply carries on.
const {X,load,at,road,solve,text}=require('./load.js');
const km=R=>+(R.items.reduce((s,x)=>s+x.s.L,0)/1000).toFixed(1);
const deg=(a,b)=>Math.atan2((b[0]-a[0])*.6,b[1]-a[1])*180/Math.PI,mid=x=>x.p[x.p.length>>1];
// pieces driven a second time in the other direction after 300 m or more, on the same road: the same tarmac, or the opposite carriageway
const back=(R,say)=>{const I=R.items.filter(x=>x.on);let n=0;for(let k=0;k<I.length;k++)for(let j=0;j<k;j++){const x=I[k],y=I[j];if(x.run!==y.run||x.k!==y.k||X.dist(mid(x),mid(y))>40)continue;
  const d=Math.abs((deg(x.p[0],x.p[x.p.length-1])-deg(y.p[0],y.p[y.p.length-1])+540)%360-180);if(d>150&&I.slice(j,k).reduce((s,z)=>s+z.s.L,0)>300){n++;if(say)return[x.k,mid(x),mid(y),R.items.indexOf(y),R.items.indexOf(x)].join(' ');break}}return n};
module.exports={km,back};
const tap=(l,x,s,e)=>{const r=X.place(l,x,s,e);if(!r.list){console.log('   refused',r.why);return l}l=X.mend(r.list,s,e);solve(l,s,e);return l};
let bad=0;const ok=(n,c,m)=>{if(!c)bad++;console.log(c?'ok  ':'FAIL',n,m??'')};
// 1. pairs of roads near each other: does joining them send you miles away?
if(require.main===module){
  const areas=[[-2.24,53.45],[-1.55,53.8],[-3.02,51.82],[-1.9,52.48],[-4.25,55.86]];let pairs=0,joined=0,long=[];
  for(const c of areas){load(X.cover(c,6000));const near=[...new Set(X.S.filter(s=>!s.gone&&s.r>=0&&s.c>=4&&X.dist(s.p[0],c)<6000).map(s=>s.r))].slice(0,45);for(const r of near)load(X.whole(r));
    let seed=5;const rnd=n=>(seed=seed*16807%2147483647)%n;
    for(let t=0;t<400;t++){let r=near[rnd(near.length)],l=[],q=null;const own=X.byRoad[r],s=X.S[own[rnd(own.length)]].u;
      for(let k=0;k<3;k++){l.push({r,q:q||undefined});const o=near.filter(b=>b!==r&&X.apart({r},{r:b}).d<100);if(!o.length)break;const b=o[rnd(o.length)];q=X.apart({r},{r:b}).q;r=b}
      if(l.length<2)continue;pairs++;const R=X.solve(l,s,null);if(R.gaps.length>1)continue;joined++;if(back(R)){long.push([km(R),...l.map(X.label)]);if(process.env.SHOW&&long.length<=+process.env.SHOW)console.log(l.map(X.label).join(' > '),text(R).join(' | '),'\n  ',R.items.map(x=>x.k+(x.on?'':'-')+(x.s.rb?'R':x.s.link?'L':'')+' '+(X.names[x.s.nm]?.[1]||X.names[x.s.nm]?.[0]||'')).filter((x,i,a)=>x!==a[i-1]).join(', '),back(R,1))}}}
  console.log(pairs,'chains of roads,',joined,'join up;',long.length,'drive back the way they came',JSON.stringify(long.sort((a,b)=>b[0]-a[0]).slice(0,5)));ok('hardly any turn round by themselves',long.length<joined/50);
  // a road tapped between two that already join, but by a longer way, goes in between them
  let n=0,miss=[];for(const c of areas){const near=[...new Set(X.S.filter(s=>!s.gone&&s.r>=0&&s.c>=2&&X.roads[s.r]&&!X.roads[s.r][3]&&X.dist(s.p[0],c)<2500).map(s=>s.r))];
    const ends=new Map(near.map(r=>[r,new Set(X.byRoad[r].flatMap(i=>[X.S[i].u,X.S[i].v]))])),meet=(a,b)=>[...ends.get(a)].some(v=>ends.get(b).has(v));let seed=9;const rnd=k=>(seed=seed*16807%2147483647)%k,till=Date.now()+4000;
    while(Date.now()<till){const C=near[rnd(near.length)],o=near.filter(r=>r!==C&&meet(r,C));if(o.length<2)continue;const A=o[rnd(o.length)],B=o[rnd(o.length)];if(A===B)continue;
      const s=X.S[X.byRoad[A][0]].u,z=X.S[X.byRoad[B][0]].v,l=[{r:A},{r:B}],R=X.solve(l,s,z);if(!R.done)continue;const best=X.solve([{r:A},{r:C},{r:B}],s,z);if(!best.done||km(best)>=km(R))continue;n++;
      const p=X.place(l,{r:C},s,z),m=X.mend(p.list,s,z);if(!(m.length===3&&m[1].r===C))miss.push([X.label({r:A}),X.label({r:B}),'+',X.label({r:C}),'=>',...m.map(X.label)].join(' '))}}
  ok('a road that saves a detour goes in between',!miss.length,`${n} tried, ${miss.length} missed ${miss.slice(0,4).join('; ')}`);
  // 2. the lane to Llanthony
  load(X.cover([-3.01,51.92],9000));const on=[[-2.99622,51.88324],[-3.00242,51.89314],[-3.02808,51.90266],[-3.04067,51.94536]].map(q=>X.near(q,30,3).map(x=>x.r).filter(r=>r!==undefined)),one=on[0].find(r=>on.every(o=>o.includes(r)));
  const R1=one!==undefined&&X.solve([{r:one}],at([-2.98258,51.88218]),at([-3.04067,51.94536])),S1=R1?[...R1.notes.out.flatMap(o=>o.signs),...R1.notes.tail].filter(s=>!s.arrive&&!s.part):[];
  ok('the unnamed lane from Llanvihangel Crucorney to Llanthony is one road',one!==undefined);ok('and it gets one sign',R1&&R1.done&&S1.length<=1,JSON.stringify(R1&&text(R1)));
  // but where you turn off one unnamed lane onto another, there has to be a sign
  let turns=0,quiet=0;const L=[...new Set(X.S.filter(s=>!s.gone&&s.r>=0&&X.roads[s.r][3]).map(s=>s.r))];
  for(const a of L){const v=new Set(X.byRoad[a].flatMap(i=>[X.S[i].u,X.S[i].v]));for(const b of L)if(a<b&&X.byRoad[b].some(i=>v.has(X.S[i].u)||v.has(X.S[i].v))){const R=X.solve([{r:a},{r:b}],null,null);if(R.gaps.length>2)continue;turns++;if(!R.notes.out[1].signs.some(s=>['left','right','ahead','round'].includes(s.a)))quiet++}}
  ok('turning onto another unnamed lane has a sign',turns&&!quiet,`${turns} turns`);
  // a sharp bend, or a one-way system where one half of the road stops and the other half carries on, isn't turning round
  const bends=[['A4077',[-3.0760,51.8223],[-3.0937,51.8250]],['A456',[-1.9540,52.4729],[-2.0166,52.4623]],['A4',[-2.6024,51.4506],[-2.6915,51.5023]],['A1',[-6.0475,54.5082],[-5.9362,54.5881]]].filter(([n,s,e])=>!solve([road(n,s)],at(s),at(e)).done).map(b=>b[0]);
  ok('one road joins up along its whole length, round bends and one-way systems',!bends.length,bends.join());
  process.exitCode=bad?1:0;
}
