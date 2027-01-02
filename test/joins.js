// How roads get joined: your route is the roads you tapped, whatever order you tapped them in,
// an unnamed lane is one road for as long as it simply carries on, and a numbered road gets one sign however many roundabouts it has.
const {X,load,at,road,solve,build,text}=require('./load.js');
const km=R=>+(R.items.reduce((s,x)=>s+x.s.L,0)/1000).toFixed(1),signs=R=>R.notes.out.flatMap(o=>o.signs).filter(s=>!s.part);
let bad=0;const ok=(n,c,m)=>{if(!c)bad++;console.log(c?'ok  ':'FAIL',n,m??'')};
  // Lancaster to Keswick, tapped in driving order, and then the big roads first
  const drive=[["St Mary's Parade", [-2.804407, 54.050057]], ["Castle Hill", [-2.80418, 54.049089]], ["Market Street", [-2.803602, 54.048639]], ["A6", [-2.799162, 54.051149]], ["A589", [-2.794023, 54.054686]], ["A683", [-2.785242, 54.066339]], ["M6", [-2.738522, 54.15719]], ["A590", [-2.740841, 54.254761]], ["A591", [-2.76438, 54.277358]], ["A6", [-2.765443, 54.291295]], ["A591", [-2.842825, 54.380433]], ["A593", [-2.96493, 54.430415]], ["A591", [-3.045649, 54.513657]], ["A5271", [-3.125765, 54.603626]]];
  {const s=at([-2.8049,54.05038]),e=at([-3.1346,54.60119]),run=L=>{const l=build(L,s,e),R=solve(l,s,e);return{done:R.done,km:km(R),names:l.map(X.label).join()}},A=run(drive),B=run([6,10,12,4,8,0,13,2,5,7,9,1,11,3].map(k=>drive[k]));
  ok('tapping roads in driving order makes the route',A.done,JSON.stringify(A));ok('and so does tapping the big roads first',B.done&&B.names===A.names&&B.km===A.km,JSON.stringify(B))}
  // where on a road you tap it doesn't matter, even miles past the junction you'd use, unless you tap it twice to go through that spot
  {const s=at([-2.8049,54.05038]),e=at([-3.1346,54.60119]),km0=km(solve(build(drive,s,e),s,e)),l=build(drive.filter(d=>d[0]!=='M6'),s,e);
  const m=road('M6',[-2.7137,54.66]),L=[...l.slice(0,6),m,...l.slice(6)],R=solve(L,s,e);ok('tapping the M6 at Penrith still leaves it at the junction for the A590',R.done&&km(R)===km0,km(R)+' km');
  const two=[...L.slice(0,7),{...m,pin:1},...L.slice(7)],R2=solve(two,s,e);ok('tapping it there twice goes through Penrith',!R2.done||km(R2)>km0+50,km(R2)+' km, gaps '+R2.gaps)}
  // Ross to Abergavenny on the A40
  {const l=build([["A449", [-2.57181, 51.92712]], ["A40", [-2.68835, 51.83473]], ["A465", [-3.016, 51.81115]]],null,null),R=solve(l,null,null),S=signs(R).filter(s=>s.ref==='A40'),m=S[0]&&S[0].stay?.reduce((d,o)=>d+o.leg,S[0].rest);
  ok('the A40 gets one sign, with its roundabouts inside',S.length===1&&S[0].stay?.length===4&&m<=S[0].far&&S[0].far-m<1000,JSON.stringify([text(R),S[0]?.stay?.map(o=>[o.a,o.n,Math.round(o.leg)]),S[0]?.rest]))}
  // and still one where you go round the last roundabout and 150 yards along the other side of it to reach the A465 to Hereford
  {const l=build([['A449',[-2.5596,51.9352]],['A40',[-2.75,51.8]],['A465',[-2.9984,51.8435]]],null,null),S=signs(solve(l,null,null)).filter(s=>s.ref==='A40');
  ok('the A40 is still one sign on the way to the A465 north',S.length===1&&S[0].stay.length===5,JSON.stringify(S.map(s=>s.stay?.map(o=>[o.a,o.n,Math.round(o.leg)]))))}
  // the lane to Llanthony
  load(X.cover([-3.01,51.92],9000));const on=[[-2.99622,51.88324],[-3.00242,51.89314],[-3.02808,51.90266],[-3.04067,51.94536]].map(q=>X.near(q,30,3).map(x=>x.r).filter(r=>r!==undefined)),one=on[0].find(r=>on.every(o=>o.includes(r)));
  const R1=one!==undefined&&X.solve([{r:one,q:[-3.02808,51.90266]}],at([-2.98258,51.88218]),at([-3.04067,51.94536])),S1=R1?[...signs(R1),...R1.notes.tail.filter(s=>!s.arrive&&!s.part)]:[];
  ok('the unnamed lane from Llanvihangel Crucorney to Llanthony is one road',one!==undefined);ok('and it gets one sign',R1&&R1.done&&S1.length<=1,JSON.stringify(R1&&text(R1)));
  // but where you turn off one unnamed lane onto another, there has to be a sign
  const mid=r=>{const s=X.S[X.byRoad[r][X.byRoad[r].length>>1]].p,k=s.length>>1;return[(s[k-1][0]+s[k][0])/2,(s[k-1][1]+s[k][1])/2]};
  let turns=0,quiet=0;const L=[...new Set(X.S.filter(s=>!s.gone&&s.r>=0&&X.roads[s.r][3]).map(s=>s.r))];
  for(const a of L){const v=new Set(X.byRoad[a].flatMap(i=>[X.S[i].u,X.S[i].v]));for(const b of L)if(a<b&&X.byRoad[b].some(i=>v.has(X.S[i].u)||v.has(X.S[i].v))){const R=X.solve([{r:a,q:mid(a)},{r:b,q:mid(b)}],null,null);if(R.gaps.length>2)continue;turns++;if(!R.notes.out[1].signs.some(s=>['left','right','ahead','round'].includes(s.a)))quiet++}}
  ok('turning onto another unnamed lane has a sign',turns&&!quiet,`${turns} turns`);
  // a sharp bend, or a one-way system where one half of the road stops and the other half carries on, isn't turning round
  const bends=[['A4077',[-3.0760,51.8223],[-3.0937,51.8250]],['A456',[-1.9540,52.4729],[-2.0166,52.4623]],['A4',[-2.6024,51.4506],[-2.6915,51.5023]],['A1',[-6.0475,54.5082],[-5.9362,54.5881]]].filter(([n,s,e])=>!solve([road(n,s)],at(s),at(e)).done).map(b=>b[0]);
  ok('one road joins up along its whole length, round bends and one-way systems',!bends.length,bends.join());
  process.exitCode=bad?1:0;
