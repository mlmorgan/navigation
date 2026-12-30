"""Splits the roads into small gzipped files. data/s/: every street, in squares about 6 km across. data/m/: motorways, A roads and their junctions only,
simplified, in squares about 90 km across, for long trips and zoomed-out maps. Both use the same ids for junctions and roads."""
import numpy as np,pandas as pd,sqlite3,glob,re,pickle,json,gzip,os,sys,shutil,math,time,shapely,collections,pyarrow.parquet as pq
from concurrent.futures import ProcessPoolExecutor
from scipy.spatial import cKDTree
from pyproj import Transformer
OUT=sys.argv[1];t0=time.time();say=lambda *a:print(int(time.time()-t0),'s',*a,flush=True)
ONE,LINK,RB,ACC,REV=1,2,4,8,16
D=pickle.load(open('work/roads.pkl','rb'));globals().update({k:D[k] for k in('u','v','sid','cls','fl','L','off','C','r','sg','sb','names','rn','rr','num','rc','rg','gc','signs')});n=len(u);assert n<2**23;NN=len(D['nodes'])
g=np.where(r>=0,rg[r],-1)
mid=C[(off[:-1]+off[1:])//2]/1e5;X=((mid[:,0]+180)/360*4096).astype(int);Y=((1-np.arcsinh(np.tan(np.radians(mid[:,1])))/np.pi)/2*4096).astype(int);T=X*4096+Y
# ids: everything in one square is numbered together, so files can hold small numbers
o=np.lexsort((Y,X));back=np.empty(n,np.int64);back[o]=np.arange(n)
home=np.full(NN,1<<40);np.minimum.at(home,u,T);np.minimum.at(home,v,T);used=home<1<<40;no=np.argsort(home,kind='stable');nid=np.empty(NN,np.int64);nid[no]=np.arange(NN)
pos=np.zeros((NN,2));pos[u]=C[off[:-1]]/1e5;pos[v]=C[off[1:]-1]/1e5
say('ids')
# ---- junction numbers
J=pq.read_table('work/junctions.parquet').to_pylist();J=[(shapely.from_wkb(x['geometry']).centroid,dict(x['source_tags'] or {}).get('ref')) for x in J];J=[(p.x,p.y,x.replace(';','/')) for p,x in J if x]
mw=np.unique(np.concatenate([u[cls==7],v[cls==7]]));jn={}
for (x,y,ref),l in zip(J,cKDTree(pos[mw]*[.6,1]).query_ball_point([(x*.6,y) for x,y,_ in J],15/111270)):
    for k in l: jn[int(mw[k])]=ref
# exits the map doesn't number: the nearest junction Ordnance Survey numbers on that motorway
OS=[]
q=sqlite3.connect(next(iter(glob.glob('work/or/**/*.gpkg',recursive=True))));tf=Transformer.from_crs(27700,4326,always_xy=True)
for b,t in q.execute('select geometry,junction_number from motorway_junction'):
    p=shapely.from_wkb(bytes(b[8+[0,32,48,48,64][b[3]>>1&7]:]));m=re.match(r'(\S+(?: TOLL)?) J(\S+)$',t or '')
    if m: OS.append((*tf.transform(p.x,p.y),m[1].replace(' TOLL',' Toll').replace('(M)',''),m[2]))
road=lambda i:names[num[r[i]]].replace('(M)','') if r[i]>=0 else '';on={}
for i in np.flatnonzero((cls==7)&(fl&LINK==0)).tolist(): on[int(v[i])]=road(i)
ex=[x for x in np.unique(u[fl&LINK>0]).tolist() if x in on];miss=[x for x in ex if x not in jn];okt=cKDTree([(a*.6,b) for a,b,_,_ in OS])
for x in miss:
    p=pos[x]*[.6,1];l=[k for k in okt.query_ball_point(p,1200/111270) if OS[k][2]==on[x]]
    if l: jn[x]=OS[min(l,key=lambda k:math.hypot(OS[k][0]*.6-p[0],OS[k][1]-p[1]))][3]
say(len(ex),'motorway exits,',len(miss),'had no number,',sum(x not in jn for x in ex),'still have none')
# ---- banned turns. Going along piece i as stored is 2i, the other way 2i+1
at=collections.defaultdict(list);need={b[0] for b in D['bans']+D['long']}|{s for b in D['bans']+D['long'] for s in b[2]}
for i in np.flatnonzero(np.isin(sid,np.fromiter(need,np.int64))).tolist(): at[int(sid[i])].append(i)
nodeid={int(x):k for k,x in enumerate(D['nodes'].tolist())}
def dirs(s,node,h,leaving):      # ways along road s that arrive at (or leave) this junction, heading h
    for i in at.get(s,()):
        for d in((0,) if fl[i]&ONE else (0,1)):
            if h in(-1,d^int(fl[i]&REV>0)) and (u if leaving^d else v)[i]==node: yield i*2+d
ban=set();long=[];way={}
for a,h,z,c,f in D['bans']:
    c=nodeid.get(c)
    if c is not None: ban|={(e,x) for e in dirs(a,c,h,0) for x in dirs(z[0],c,f,1)}
gid={}
for a,h,z,c,f in D['long']:
    c=nodeid.get(c)
    if c is None or a not in at or any(s not in at for s in z): continue
    for x in dirs(z[-1],c,f,1): long.append([x,gid.setdefault(a,len(gid)+1),h]+[gid.setdefault(s,len(gid)+1) for s in z[:-1]])
for s,k in gid.items():
    for i in at[s]: way[i]=(k,int(fl[i]&REV>0))
hours={}
for i in np.flatnonzero(np.isin(sid,np.fromiter(D['hours'],np.int64))&(r>=0)).tolist(): hours[int(r[i])]=D['hours'][int(sid[i])]
say(len(jn),'junction numbers',len(ban),'banned turns',len(long),'longer ones',len(hours),'streets with hours')
# ---- which roads are main roads: any part is a motorway or A road
big=gc>=5
for q in np.flatnonzero(num>0): 
    if names[num[q]][0] in 'AM': big[rg[q]]=True
isbig=(g>=0)&big[g]
mn=np.zeros(NN,bool);mn[u[isbig]]=mn[v[isbig]]=True
core=isbig|(fl&(LINK|RB)>0)&(cls>=4)|(r<0)&(cls>=5);mn[u[core]]=mn[v[core]]=True
core|=mn[u]&mn[v]&(cls>0)
c=np.flatnonzero(core);say(len(c),'main road pieces')
# join main road pieces where only small streets meet them, within one square, keeping every place where a rule applies
keep=np.zeros(NN,bool);deg=np.bincount(u[c],minlength=NN)+np.bincount(v[c],minlength=NN);keep[deg!=2]=True
lo=np.full(NN,1<<40);hi=np.full(NN,-1)
for z in(u,v): np.minimum.at(lo,z,T);np.maximum.at(hi,z,T)
keep|=lo!=hi
for x in jn: keep[x]=True
for e,f in ban: keep[(u if f&1^1 else v)[f>>1]]=True
for l in long: keep[(v if l[0]&1 else u)[l[0]>>1]]=True
for i in way: keep[u[i]]=keep[v[i]]=True
inc=collections.defaultdict(list)
for i in c.tolist():
    for z in(int(u[i]),int(v[i])):
        if not keep[z]: inc[z].append(i)
same=lambda a,b:r[a]==r[b] and cls[a]==cls[b] and fl[a]&15==fl[b]&15 and sg[a]==sg[b] and sb[a]==sb[b]==0 and (sg[a]==0 or fl[a]&ONE)
done=set();CO=[];cof={}
pts=lambda i,d:C[off[i]:off[i+1]][::-1] if d else C[off[i]:off[i+1]]
for i in c.tolist():
    if i in done: continue
    done.add(i);ch=[(i,0)]
    for fw in(1,0):
        while True:
            e,d=ch[-1] if fw else ch[0];z=int((v if fw^d else u)[e])
            if keep[z] or len(inc[z])!=2: break
            j=[x for x in inc[z] if x!=e]
            if len(j)!=1 or j[0] in done or not same(e,j[0]): break
            j=j[0];dj=int((u if fw else v)[j]!=z)
            if fl[j]&ONE and dj!=d: break
            done.add(j);ch.append((j,dj)) if fw else ch.insert(0,(j,dj))
    k=len(CO)
    for x,d in ch: cof[x]=(k,d)
    a,b=ch[0],ch[-1];P=np.concatenate([pts(*a)]+[pts(*x)[1:] for x in ch[1:]])
    CO.append((i,int((v if a[1] else u)[a[0]]),int((u if b[1] else v)[b[0]]),P))
def slim(P):
    if len(P)<3: return P
    return np.round(shapely.get_coordinates(shapely.LineString(P*[.6,1.11]).simplify(5))/[.6,1.11]).astype(int)
cT=np.array([T[x[0]] for x in CO]);co=np.lexsort((cT,(cT//4096//16)*256+(cT%4096)//16));cb=np.empty(len(CO),np.int64);cb[co]=np.arange(len(CO))
say(len(CO),'after joining')
# ---- which files each road is in
s8=lambda t:(t//4096//16)*256+(t%4096)//16
def lists(gs,ts):
    d=pd.DataFrame(dict(g=gs,t=ts)).drop_duplicates().sort_values(['g','t']);return d.groupby('g').t.agg(list).to_dict()
cg=np.array([g[x[0]] for x in CO]);h=(cg>=0)&big[cg];WM=lists(cg[h],s8(cT[h]));h=(g>=0)&~isbig;q=lists(g[h],T[h]);WS={k:x for k,x in q.items() if len(x)>1};del q
glab={}
for q in range(len(rg)-1,-1,-1): glab[int(rg[q])]=q
delta=lambda P,x,y:[int(P[0][0]-x),int(P[0][1]-y)]+np.diff(P,axis=0).ravel().tolist()
# a small street that crosses into another square is in that square's file too
CX=((C[:,0]/1e5+180)/360*4096).astype(int)*4096+((1-np.arcsinh(np.tan(np.radians(C[:,1]/1e5)))/np.pi)/2*4096).astype(int);pi=np.repeat(np.arange(n),np.diff(off));h=(CX!=T[pi])&~core[pi]
EX=pd.DataFrame(dict(t=CX[h],i=pi[h])).drop_duplicates().groupby('t').i.agg(list).to_dict();say(sum(map(len,EX.values())),'crossings');del CX,pi
BYE=collections.defaultdict(list)
for e,f in ban: BYE[e>>1].append((e,f))
BL=collections.defaultdict(list)
for l in long: BL[l[0]>>1].append(l)
def pack(I,coarse,more=()):      # one file. I: pieces, in id order
    R={};G={};S={};roads=[];groups=[];sl=[];seg=[];bans=[];lg=[];wy=[];bk={};jj={};hr={};ts={};tl=[]
    first=[CO[i] if coarse else (i,int(u[i]),int(v[i]),C[off[i]:off[i+1]]) for i in I];base=int((cb if coarse else back)[I[0]]);x0,y0=(int(z) for z in first[0][3][0]);nb=int(nid[first[0][1]])
    did=(lambda e:(int(cb[cof[e>>1][0]])*2+((e&1)^cof[e>>1][1])) if e>>1 in cof else None) if coarse else (lambda e:int(back[e>>1])*2+(e&1))
    for q,(k,a,b,P) in zip(I+list(more),first+[(i,int(u[i]),int(v[i]),C[off[i]:off[i+1]]) for i in more]):
        t=int(r[k])
        if t>=0 and t not in R:
            m=int(rg[t])
            if m not in G:
                G[m]=len(groups);w=glab[m];groups.append([m,names[num[w]] or names[rn[w]],names[num[w]],int(gc[m]),int(big[m])]+([WM[m]] if big[m] and m in WM else [WS[m]] if m in WS else []))
            R[t]=len(roads);roads.append([t,names[rn[t]],names[rr[t]],int(rc[t]),G[m]])
            if t in hours: hr[R[t]]=hours[t]
        for s in(int(sg[k]),int(sb[k])):
            if s and s not in S: S[s]=len(sl);sl.append(signs[s])
        s=int(sg[k])
        if sb[k]: bk[len(seg)]=S[int(sb[k])]
        seg.append([int(nid[a])-nb,int(nid[b])-nb,R.get(t,-1),int(cls[k]),int(fl[k]&15),S.get(s,-1)]+delta(slim(P) if coarse else P,x0,y0))
        for z in(a,b):
            if z in jn: jj[int(nid[z])-nb]=jn[z]
        if coarse: tl.append(ts.setdefault(int(T[k]),len(ts)))
    for q,(k,*_) in zip(I,first):
        for k in(chain[q] if coarse else(k,)):
            for e,f in BYE.get(k,()):
                e,f=did(e),did(f)
                if e is not None and f is not None: bans+=[e-2*base,f-2*base]
            for l in BL.get(k,()): lg.append([did(l[0])-2*base]+l[1:])
            if k in way: wy+=[int((cb if coarse else back)[q])-base,way[k][0],way[k][1]^(cof[k][1] if coarse else 0)]
    d=dict(n=nb,b=base,o=[x0,y0],roads=roads,groups=groups,signs=sl,seg=seg)
    for k,x in dict(bans=bans,long=lg,way=wy,jn=jj,back=bk,hours=hr).items():
        if x: d[k]=x
    if more: d|=dict(x=[int(back[i])-base for i in more],xt=[int(T[i]) for i in more])
    if coarse: d|=dict(ts=list(ts),t=tl)
    return gzip.compress(json.dumps(d,separators=(',',':'),ensure_ascii=False).encode(),9,mtime=0)
chain=collections.defaultdict(list)
for x,(k,d) in cof.items(): chain[k].append(x)
def cuts(key): b=np.flatnonzero(np.diff(key))+1;return zip([0,*b.tolist()],[*b.tolist(),len(key)])
def job(a):
    kind,key,s,e=a;b=pack((co if kind=='m' else o)[s:e].tolist(),kind=='m',EX.get(key,()) if kind=='s' else ());open(f'{OUT}/{kind}/{key}.bin','wb').write(b);return kind,key,len(b)
if __name__=='__main__':
    for k in 'sm': shutil.rmtree(f'{OUT}/{k}',ignore_errors=True);os.makedirs(f'{OUT}/{k}')
    k1=T[o];k2=s8(cT[co]);jobs=[('m',int(k2[s]),s,e) for s,e in cuts(k2)]+[('s',int(k1[s]),s,e) for s,e in cuts(k1)];say(len(jobs),'files')
    import multiprocessing as mp
    with ProcessPoolExecutor(3,mp_context=mp.get_context('fork')) as x: Z=list(x.map(job,jobs,chunksize=8))
    I=json.load(open(f'{OUT}/index.json')) if os.path.exists(f'{OUT}/index.json') else {}
    json.dump(I|dict(v=int(time.time()),s=[z[1] for z in Z if z[0]=='s'],m=[z[1] for z in Z if z[0]=='m']),open(f'{OUT}/index.json','w'),separators=(',',':'))
    for k in 'ms': z=sorted(x[2] for x in Z if x[0]==k);say(k,len(z),'files',round(sum(z)/1e6,1),'MB, middle',z[len(z)//2]//1000,'KB, biggest',z[-1]//1000,'KB')
