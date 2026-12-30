"""The index at the back of the atlas. data/w/: towns, roads and businesses, filed under the start of each word in their name. data/p/: postcodes, one file per district."""
import pyarrow.parquet as pq,shapely,numpy as np,collections,re,gzip,json,os,sys,shutil,unicodedata,time,zipfile,csv,io,pickle
from scipy.spatial import cKDTree
from pyproj import Transformer
OUT=sys.argv[1];t0=time.time();say=lambda *a:print(int(time.time()-t0),'s',*a,flush=True);FULL=4000     # entries to a file
flat=lambda s:re.sub(r'[^a-z0-9]+',' ',re.sub(r"[\u0300-\u036f'’.]",'',unicodedata.normalize('NFD',s.lower()))).strip()
tidy=lambda s:re.sub(r'\s+',' ',s).strip()
out=[];have=collections.defaultdict(list)       # (kind, name, where, x, y): 0 city, 1 town, 2 village or suburb, 3 hamlet, 4 road, 5 business
def put(k,n,w,x,y,m):
    f=flat(n)
    if not f or any(abs(a-x)*.6+abs(b-y)<m for a,b in have[f]): return
    have[f].append((x,y));out.append((k,tidy(n),tidy(w),x,y))
KIND=dict(city=0,town=1,village=2,hamlet=3);A=[];TW=[];P=[]
for r in pq.read_table('work/divisions.parquet').to_pylist():
    if r['country']!='GB' or r['subtype'] not in('locality','macrohood','neighborhood','microhood') or not r['names']: continue
    g=shapely.from_wkb(r['geometry']);h=r['hierarchies'][0] if r['hierarchies'] else [];up=[x['name'] for x in h if x['subtype'] in('county','locality')][::-1];n=r['names']['primary']
    k=KIND.get(r['class'],2 if r['subtype']!='locality' else 3);kind={0:'City',1:'Town',2:'Village' if r['class'] else 'Area',3:'Hamlet' if r['class'] else 'Parish'}[k]
    P.append((k,n,', '.join([kind]+[x for x in dict.fromkeys(up) if x!=n]),g.x,g.y,-(r['population'] or 0)))
for k,n,w,x,y,_ in sorted(P,key=lambda p:(p[0],p[5])): put(k,n,w,x,y,.04);k<3 and A.append((n,x,y));k<2 and TW.append((n,x,y))
say(len(out),'towns, villages and areas',[o for o in out if o[1]=='London'])
D=pickle.load(open('work/roads.pkl','rb'));r=D['r'];S=D['names'];o=D['off'];h=np.flatnonzero((r>=0)&(D['cls']>0));h=h[D['rn'][r[h]]>0];_,i=np.unique(r[h],return_index=True);h=h[i]
pt=D['C'][(o[h]+o[h+1])//2]/1e5;nr=cKDTree([(x*.6,y) for _,x,y in A]).query(pt*[.6,1])[1];nt=cKDTree([(x*.6,y) for _,x,y in TW]).query(pt*[.6,1])[1]
for i,(x,y),a,b in zip(h.tolist(),pt.tolist(),nr.tolist(),nt.tolist()):
    q=r[i];n=S[D['rn'][q]];f=S[D['rr'][q]];put(4,n,(f+', ' if f and f!=n else 'Road, ')+', '.join(dict.fromkeys((A[a][0],TW[b][0]))),x,y,.004)
say(len(out),'with roads')
t=pq.read_table('work/places.parquet');B=[]
for b in t.to_batches():
    for z in b.to_pylist():
        a=(z['addresses'] or [{}])[0] or {};n=(z['names'] or {}).get('primary')
        if not n or a.get('country')!='GB' or (z['confidence'] or 0)<.9 or z['operating_status'] in('permanently_closed','closed'): continue
        st=(a.get('freeform') or '').strip();w=', '.join(q for q in((st.title() if st.isupper() or st.islower() else st)[:40],(a.get('locality') or '').title() or a.get('postcode')) if q)
        if w: g=shapely.from_wkb(z['geometry']);B.append((-z['confidence'],n[:60],w,g.x,g.y))
B.sort(key=lambda b:b[0])
for c,n,w,x,y in B: put(5,n,w,x,y,.002)
say(len(out),'with businesses')
W=[list(dict.fromkeys(flat(e[1]).split())) for e in out];F=collections.Counter(w for l in W for w in l);common={w:c for w,c in F.items() if c>len(out)/400}      # words like "road" and "ltd" find nothing by themselves
by=collections.defaultdict(list)
for i,l in enumerate(W):
    for w in [w for w in l if w not in common] or [min(l,key=F.get)]: by[w].append(i)
shutil.rmtree(OUT+'/w',ignore_errors=True);os.makedirs(OUT+'/w');Z=[];files=[];ws=sorted(by);k=0      # words in alphabetical order, as many to a file as fit
while k<len(ws):
    I=set();j=k
    while j<len(ws) and (j==k or len(I)+len(by[ws[j]])<=FULL): I.update(by[ws[j]]);j+=1
    b=gzip.compress('\n'.join(f'{c}\t{n}\t{w}\t{round(x*1e5)}\t{round(y*1e5)}' for c,n,w,x,y in(out[i] for i in sorted(I))).encode(),9,mtime=0);open(f'{OUT}/w/{len(files)}.bin','wb').write(b);Z.append(len(b));files.append(ws[k]);k=j
say(len(files),'files',round(sum(Z)/1e6,1),'MB, biggest',max(Z)//1000,'KB',len(common),'common words')
T=Transformer.from_crs(27700,4326,always_xy=True);z=zipfile.ZipFile('work/postcodes.zip');R=[q for f in z.namelist() if f.startswith('Data/CSV/') and f.endswith('.csv') for q in csv.reader(io.TextIOWrapper(z.open(f))) if q[1]!='90']
x,y=T.transform(np.array([float(q[2]) for q in R]),np.array([float(q[3]) for q in R]));d=collections.defaultdict(list)
for q,a,b in zip(R,x,y): d[q[0][:-3].strip()].append(f'{q[0][-3:]}\t{round(a*1e5)}\t{round(b*1e5)}')
shutil.rmtree(OUT+'/p',ignore_errors=True);os.makedirs(OUT+'/p')
for k,v in d.items(): open(f'{OUT}/p/{k.lower()}.bin','wb').write(gzip.compress('\n'.join(sorted(v)).encode(),9,mtime=0))
I=json.load(open(OUT+'/index.json'));I['w']=files;I['common']=[w for w,_ in sorted(common.items(),key=lambda c:c[1])];I['p']=sorted(k.lower() for k in d);json.dump(I,open(OUT+'/index.json','w'),separators=(',',':'));say(len(R),'postcodes in',len(d),'districts')
