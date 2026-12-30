// A first-time user's trip on a phone-sized screen, by finger, against the real files. Start a server first: python3 -m http.server 8765
const {chromium}=require('playwright'),OUT=process.argv[2]||'/tmp',URL=process.argv[3]||'http://localhost:8765/';
(async()=>{
  const b=await chromium.launch({args:['--use-gl=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']}),c=await b.newContext({viewport:{width:390,height:760},deviceScaleFactor:2,hasTouch:true,isMobile:true,ignoreHTTPSErrors:false,proxy:process.env.HTTPS_PROXY?{server:process.env.HTTPS_PROXY,bypass:'localhost'}:undefined}),g=await c.newPage(),bad=[];let kb=0,nf=0,n=0;
  g.on('pageerror',e=>bad.push(String(e).slice(0,300)));g.on('console',m=>m.type()==='error'&&bad.push(m.text().slice(0,200)));g.on('requestfailed',r=>bad.push('failed '+r.url().slice(0,90)+' '+r.failure()?.errorText));
  g.on('response',r=>{if(r.url().includes('/data/')){kb+=+(r.headers()['content-length']||0)/1000;nf++}});g.setDefaultTimeout(12000);
  const up=()=>g.waitForFunction(()=>window.map&&map.isStyleLoaded()&&document.querySelectorAll('#list li').length>1,null,{timeout:40000}),idle=async()=>{await g.waitForTimeout(250);await g.evaluate(async()=>{for(let i=0;i<4;i++)await window.settled()})};
  const shot=async s=>{await g.waitForTimeout(1200);await g.screenshot({path:`${OUT}/${n++}-${s}.png`})};
  const notes=()=>g.evaluate(()=>[document.getElementById('state').textContent+' ~ '+(document.getElementById('say').hidden?'':document.getElementById('say').textContent),...[...document.querySelectorAll('#list li')].map(l=>[...l.querySelectorAll('[aria-label]')].map(x=>x.ariaLabel).join(' + ')||l.innerText.replace(/\n+/g,' | '))]);
  const search=async(end,text,pick)=>{const B=g.locator('#list li button');await (end?B.last():B.first()).tap();await g.locator('#q').fill(text);const h=g.locator('#hits button',{hasText:pick}).first();await h.waitFor();console.log('search',text,'->',(await g.locator('#hits button').allInnerTexts()).slice(0,3));await h.tap();await idle()};
  const tap=async(name,near,z,ask)=>{
    const q=await g.evaluate(async([name,q])=>{await window.loadAt(q);const f=X.find(name,q),p=X.S[f.i].p,k=p.length>>1;return[(p[k][0]+p[k-1][0])/2,(p[k][1]+p[k-1][1])/2]},[name,near]);
    const [x,y]=await g.evaluate(([q,z])=>{map.jumpTo({center:q,zoom:z});map.panBy([0,120],{animate:false});const p=map.project(q);return[p.x,p.y]},[q,z]);await g.waitForTimeout(300);const t=Date.now();await g.touchscreen.tap(x,y);await idle();
    if(await g.locator('#ask').isVisible()){console.log('   asked',(await g.locator('#ask').innerText()).split('\n').join(' / '));await g.locator('#ask button',{hasText:ask||name}).first().tap();await idle()}
    console.log(name,'->',(await notes())[0],Date.now()-t,'ms')};
  try{
    await g.goto(URL);await up();await shot('open');console.log(await notes());
    await search(false,'lancaster castle','Lancaster Castle');await shot('start');await search(true,'keswick','Keswick');await shot('end');
    await tap('M6',[-2.68,54.2],8);await shot('m6');await tap('A66',[-3.0,54.65],10);await tap('A683',[-2.78,54.066],13);
    console.log((await notes()).join('\n'));await shot('built');await g.locator('#open').tap();await shot('notes');await g.locator('#open').tap();
    console.log('downloaded',Math.round(kb),'KB in',nf,'files; memory',await g.evaluate(()=>performance.memory.usedJSHeapSize/1e6|0),'MB');
    const a=JSON.stringify((await notes()).slice(1));await g.reload();await up();await g.waitForTimeout(1500);await idle();console.log('same after reopening:',JSON.stringify((await notes()).slice(1))===a);
    for(const t of['ls1 4dy','sw1a 1aa','mill road cambridge','tesco','newport','high street','zzqx']){await g.locator('#list li button').first().tap();await g.locator('#q').fill(t);await g.waitForTimeout(700);console.log('search',t,'->',(await g.locator('#hits button').allInnerTexts()).slice(0,4).map(x=>x.replace('\n',' | ')),await g.locator('#hint').innerText());await g.locator('#quit').tap();await g.waitForTimeout(150)}
  }catch(e){console.log('STOPPED',String(e).slice(0,500));await shot('stopped')}
  console.log('ERRORS',bad.slice(0,8));await b.close()})();
