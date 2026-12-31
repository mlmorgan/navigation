// Lets the tests use the engine the way the page does, reading files from data/ instead of fetching them.
const fs=require('fs'),z=require('zlib'),path=require('path'),dir=process.env.DATA||path.join(__dirname,'..','data');
const X=require(process.env.ENGINE?path.resolve(process.env.ENGINE):'../engine.js')(),read=f=>z.gunzipSync(fs.readFileSync(path.join(dir,f))).toString(),IX=JSON.parse(fs.readFileSync(path.join(dir,'index.json')));
if(!X.mend)X.mend=l=>l;      // the trial engine never moves what you've already tapped
const has={s:new Set(IX.s),m:new Set(IX.m)};let files=0,bytes=0;
const load=l=>{let n=0;for(const [k,t] of l)if(has[k].has(t)&&!X.have[k].has(t)){const f=`${k}/${t}.bin`;files++;bytes+=fs.statSync(path.join(dir,f)).size;X.add(k,t,JSON.parse(read(f)));n++}return n};
const at=(q,m=300)=>{load(X.cover(q,m));return X.snap(q)?.node};
const road=(name,q)=>{load(X.cover(q,3000));const b=X.find(name,q);if(!b)throw Error('no '+name);load(X.whole(b.r));return{r:b.r,q}};
const solve=(l,s,e)=>{let R;do R=X.solve(l,s,e);while(load(X.wants(R)));return R};
const build=(L,s,e)=>{let l=[];for(const [n,q] of L){const r=X.place(l,road(n,q),s,e);if(!r.list){console.log('  refused',n,r.why);continue}l=X.mend(r.list,s,e);solve(l,s,e)}return l};
const text=R=>[...R.notes.out.flatMap(o=>o.signs),...R.notes.tail].map(s=>[s.a+(s.end?' (end)':''),s.n&&'exit '+s.n,s.j&&'J'+s.j,s.part?'(part)':'',s.ref,[s.name,...(s.more||[]).map(m=>m.name)].filter(Boolean).join(', '),s.sign&&`[${s.sign}]`,s.arrive&&'arrive',!s.part&&s.far!=null&&`{${(s.far/1609.34).toFixed(1)} mi}`].filter(Boolean).join(' '));
module.exports={X,load,at,road,solve,build,text,stats:()=>({files,MB:+(bytes/1e6).toFixed(1)})};
