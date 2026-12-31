// Every check that doesn't need a browser. With a folder of older data, also stops if a lot of it has gone missing.
const {execFile}=require('child_process'),fs=require('fs'),path=require('path'),dir=process.env.DATA||path.join(__dirname,'../data'),old=process.argv[2];let bad=0;
const jobs=[['joins.js'],['trips.js'],...['manchester','london','cumbria','belfast','highlands','cornwall'].map(p=>['legal.js',p]),['legal.js','manchester','try'],['legal.js','cornwall','try']];
const next=async()=>{for(let a;a=jobs.shift();)await new Promise(go=>execFile('node',[path.join(__dirname,a[0]),...a.slice(1).filter(x=>x!=='try')],{maxBuffer:1e8,env:{...process.env,...(a.includes('try')?{ENGINE:path.join(__dirname,'../try/engine.js')}:{})}},(e,o,x)=>{console.log(a.join(' '),e?'FAILED':'ok');if(e){bad++;console.log(o,x)}go()}))};
(async()=>{
await Promise.all([1,2,3].map(next));
const size=(d,k)=>fs.readdirSync(path.join(d,k)).reduce((s,f)=>s+fs.statSync(path.join(d,k,f)).size,0);
if(old&&fs.existsSync(old))for(const k of'smwp'){const a=size(old,k),b=size(dir,k);console.log(k,(a/1e6).toFixed(1),'MB, now',(b/1e6).toFixed(1));if(b<a*.9){bad++;console.log('FAILED: too much is missing')}}
process.exit(bad?1:0);
})();
