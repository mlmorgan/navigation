"""Puts the pieces together: road numbers, roundabouts, signs, and which pieces make up one road. Writes work/roads.pkl."""
import numpy as np,pandas as pd,shapely,pickle,glob,zipfile,sqlite3,os,math,time,re,pyarrow.parquet as pq
from concurrent.futures import ThreadPoolExecutor
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from pyproj import Transformer
t0=time.time();say=lambda *a:print(int(time.time()-t0),'s',*a,flush=True)
ONE,LINK,RB,ACC,REV=1,2,4,8,16
def union(n,a,b): return connected_components(coo_matrix((np.ones(len(a),bool),(a,b)),(n,n)),directed=False)[1].astype(np.int64)
def tie(keys,n):          # everything that shares a key belongs together
    k=pd.factorize(keys)[0];first=np.full(k.max()+1,-1);first[k[::-1]]=np.arange(len(k))[::-1];return np.arange(len(k)),first[k]

# ---- load
V={'':0};A=[];Ls=[];N=[];C=[];NM=[];RF=[];signs={};bans=[];long=[];hours={}
for p in sorted(glob.glob('work/pieces/*.pkl')):
    d=pickle.load(open(p,'rb'));signs|=d['signs'];hours|=d['hours'];bans+=d['bans'];long+=d['long']
    if not len(d['a']): continue
    A.append(d['a']);Ls.append(d['L']);N.append(d['n']);C.append(d['c']);NM+=[V.setdefault(t[0],len(V)) for t in d['t']];RF+=[V.setdefault(t[1],len(V)) for t in d['t']]
A=np.concatenate(A);L=np.concatenate(Ls);cnt=np.concatenate(N);C=np.concatenate(C);nm=np.array(NM,np.int32);rf=np.array(RF,np.int32);del NM,RF,Ls,N
sid,cls,fl=A[:,0].copy(),A[:,3].astype(np.int8),A[:,4].astype(np.int16)
nodes,uv=np.unique(np.concatenate([A[:,1],A[:,2]]),return_inverse=True);n=len(A);u,v=uv[:n].astype(np.int64),uv[n:].astype(np.int64);del A,uv
off=np.concatenate([[0],np.cumsum(cnt)]);say(n,'pieces',len(nodes),'junctions',len(V),'names')

# ---- a junction with only a footpath or nothing else at it isn't a junction for a driver: join the two pieces of the same way
deg=np.bincount(u,minlength=len(nodes))+np.bincount(v,minlength=len(nodes))
nxt=np.zeros(n,bool);i=np.arange(n-1)      # pieces of one way are stored in order
fwd=(v[:-1]==u[1:])&(fl[:-1]&REV==0);bwd=(u[:-1]==v[1:])&(fl[:-1]&REV!=0);at=np.where(fwd,v[:-1],u[:-1])
nxt[1:]=(sid[:-1]==sid[1:])&(fl[:-1]==fl[1:])&(nm[:-1]==nm[1:])&(rf[:-1]==rf[1:])&(fwd|bwd)&(deg[at]==2)&(u[1:]!=v[1:])&(u[:-1]!=v[:-1])
g=np.cumsum(~nxt)-1;starts=np.flatnonzero(~nxt);ends=np.append(starts[1:],n)-1;rev=fl[starts]&REV!=0
xy=[]
for s,e,r in zip(starts.tolist(),ends.tolist(),rev.tolist()):
    if s==e: xy.append(C[off[s]:off[s+1]])
    else:
        P=[C[off[k]:off[k+1]] for k in(range(e,s-1,-1) if r else range(s,e+1))];xy.append(np.concatenate([P[0]]+[q[1:] for q in P[1:]]))
L=np.bincount(g,L).astype(np.float32);nu=np.where(rev,u[ends],u[starts]);nv=np.where(rev,v[starts],v[ends]);u,v=nu,nv
sid,cls,fl,nm,rf=(a[starts] for a in(sid,cls,fl,nm,rf));n=len(starts);cnt=np.array([len(c) for c in xy]);C=np.concatenate(xy);del xy;off=np.concatenate([[0],np.cumsum(cnt)]);say(n,'after joining')

# ---- geometry in metres
E_,N_=Transformer.from_crs(4326,27700,always_xy=True).transform(C[:,0]/1e5,C[:,1]/1e5);idx=np.repeat(np.arange(n),cnt);M=shapely.linestrings(np.column_stack([E_,N_]),indices=idx)
mids=np.column_stack([shapely.get_coordinates(shapely.line_interpolate_point(M,f,normalized=True)) for f in(.25,.5,.75)]).reshape(n,3,2)

# ---- numbers and roundabouts from Ordnance Survey
if not os.path.exists('work/openroads.pkl'):
    z=zipfile.ZipFile('work/openroads.zip');f=next(x for x in z.namelist() if x.endswith('.gpkg'));z.extract(f,'work/or')
    q=sqlite3.connect('work/or/'+f);T=[r[0] for r in q.execute("select table_name from gpkg_contents")];tb=next(t for t in T if 'link' in t)
    R=q.execute(f"select geometry,road_classification_number,form_of_way from {tb} where road_classification_number is not null or form_of_way like '%oundabout%'").fetchall()
    env=[0,32,48,48,64];pickle.dump(([bytes(r[0][8+env[r[0][3]>>1&7]:]) for r in R],[r[1] or '' for r in R],['oundabout' in r[2] for r in R]),open('work/openroads.pkl','wb'))
W,OR,OB=pickle.load(open('work/openroads.pkl','rb'));NI=[q for q in pickle.load(open('work/ni.pkl','rb')) if len(q[1])>1];tf=Transformer.from_crs(4326,27700,always_xy=True)
OG=np.concatenate([shapely.force_2d(shapely.from_wkb(np.array(W,object))),np.array([shapely.LineString(np.column_stack(tf.transform(*np.array(l).T))) for _,l in NI],object)]);OR=OR+[r for r,_ in NI];OB=np.array(OB+[False]*len(NI));say(len(OG),'Ordnance Survey links')
main=np.flatnonzero((cls>=4)&(fl&LINK==0)&((rf==0)|(cls==7)));      # motorways always, because signs say A74(M) where the map data may say M74
has=np.flatnonzero(np.array([bool(x) for x in OR]));tr=shapely.STRtree(OG[has]);votes=np.zeros((len(main),3),np.int32)
for k in range(3):
    a,b=tr.query_nearest(shapely.points(mids[main,k]),max_distance=25,all_matches=False);votes[a,k]=[V.setdefault(OR[has[j]].replace(' TOLL',' Toll'),len(V)) for j in b]
win=np.where((votes[:,0]==votes[:,1])|(votes[:,0]==votes[:,2]),votes[:,0],np.where(votes[:,1]==votes[:,2],votes[:,1],0));mway=np.zeros(len(V),bool)
for x,k in V.items(): mway[k]=bool(re.match(r'M\d|.*\(M\)',x))
rf[main]=np.where((win>0)&((cls[main]<7)|mway[win]),win,rf[main]);say('numbers added to',int((rf[main]>0).sum()),'of',len(main))
S=[None]*len(V)
for k,x in V.items(): S[x]=k

# ---- roundabouts. The map data doesn't mark them, and stores some as two-way, which would let you drive round the wrong way.
# A one-way piece is on a roundabout if Ordnance Survey or its name says so. Any piece is if it's part of a clockwise loop that is round, or that they say is one.
call=np.fromiter((x.endswith('oundabout') for x in V),bool,len(V))[nm];tr=shapely.STRtree(OG[OB]);free=(fl&LINK==0)&(cls>0);q=np.flatnonzero(free);near=np.ones(len(q),bool)
for k in range(3):
    h=np.zeros(len(q),bool);h[tr.query(shapely.points(mids[q,k]),predicate='dwithin',distance=8)[0]]=True;near&=h
told=call&free;told[q[near]]=True;fl[told&(fl&ONE>0)]|=RB
cand=np.flatnonzero((fl&LINK==0)&((fl&ONE>0)|(free&(told|(cls>=4))&(L<600))));out={}
for i in cand.tolist(): out.setdefault(int(u[i]),[]).append(i)
def ends_(i):
    p=np.column_stack([E_[off[i]:off[i+1]],N_[off[i]:off[i+1]]]);return math.atan2(p[1][0]-p[0][0],p[1][1]-p[0][1]),math.atan2(p[-1][0]-p[-2][0],p[-1][1]-p[-2][1])
B={}
def turn(a,b):
    for x in(a,b):
        if x not in B: B[x]=ends_(x)
    return (math.degrees(B[b][0]-B[a][1])+540)%360-180
shape=fixed=0;tried=set()
for i in cand.tolist():
    if i in tried or fl[i]&RB and fl[i]&ONE: continue
    l=[i];per=float(L[i]);x=i
    while True:
        c=[j for j in out.get(int(v[x]),[]) if j!=x and turn(x,j)>-20 and v[j]!=u[x]] if u[x]!=v[x] else [i]
        if i in out.get(int(v[x]),[]) and len(l)>1 and turn(x,i)>-20: c=[i]
        if not c: l=None;break
        t=[j for j in c if sid[j]==sid[x] or told[j]]
        x=max(t or c,key=lambda j:turn(x,j)) if len(c)>1 else c[0]
        if x==i: break
        if x in l or len(l)>80 or per>1500: l=None;break
        l.append(x);per+=float(L[x])
    if not l or per<25: continue
    p=np.concatenate([np.column_stack([E_[off[j]:off[j+1]-1],N_[off[j]:off[j+1]-1]]) for j in l])
    if len(p)<4: continue
    p=p-p[0];a=np.sum(p[:,0]*np.roll(p[:,1],-1)-np.roll(p[:,0],-1)*p[:,1])/2
    if a<0 and (told[l].mean()>.5 or len(p)>5 and -4*math.pi*a/per**2>.8):
        shape+=1;tried|=set(l);fixed+=int((fl[l]&ONE==0).sum());fl[l]|=RB|ONE
say(int(((fl&RB>0)).sum()),'roundabout pieces;',shape,'found by following the loop,',fixed,'pieces were wrongly two-way;',int((told&(fl&RB==0)).sum()),'two-way pieces near one left alone')

# ---- what the sign onto each road says, in the direction it's stored (sg) and the other way (sb)
sg=np.zeros(n,np.int32);sb=np.zeros(n,np.int32);SG={'':0}
for i in np.flatnonzero(np.isin(sid,np.fromiter({k[0] for k in signs},np.int64))).tolist():
    for a,h in((sg,fl[i]&REV==0),(sb,fl[i]&REV>0)):
        x=signs.get((int(sid[i]),'forward' if h else 'backward'))
        if x and not(a is sb and fl[i]&ONE): a[i]=SG.setdefault(x,len(SG))

# ---- roads. First: pieces of the same name that touch or run side by side
name=np.where(fl&LINK>0,0,np.where((cls==7)&(rf>0),rf,np.where(nm>0,nm,rf)));k=np.flatnonzero(name>0);K=name[k]
tr=shapely.STRtree(M[k]);say('named',len(k))
def pairs(s): a,b=tr.query(M[k[s:s+20000]],predicate='dwithin',distance=60);a=a+s;h=(a<b)&(K[a]==K[b]);return a[h],b[h]
with ThreadPoolExecutor(4) as e: X=list(e.map(pairs,range(0,len(k),20000)))
r=np.full(n,-1);r[k]=union(len(k),np.concatenate([x[0] for x in X]),np.concatenate([x[1] for x in X]));del X;R=r.max()+1;say(R,'named roads')
rn=np.zeros(R,np.int64);rn[r[k]]=K
# a road has a number only if most of its length does
d=pd.DataFrame(dict(r=r[k],f=np.where((rf[k]!=K)&(cls[k]>=1),rf[k],0),L=L[k])).groupby(['r','f']).L.sum().reset_index().sort_values('L').groupby('r').f.last();rr=np.zeros(R,np.int64);rr[d.index]=d.values
rc=np.zeros(R,np.int8);np.maximum.at(rc,r[k],cls[k])
isnum=np.array([bool(re.fullmatch(r'[ABM]\d+(\(M\))?( Toll)?',x)) for x in S]);num=np.where(rr>0,rr,np.where(isnum[rn],rn,0))
# Then: one road is everything with the same number that joins up, whatever its names, across junctions and roundabouts
J=(fl&(LINK|RB)>0)|(r<0)&(cls>0)&(fl&ONE>0);comp=union(len(nodes),u[J],v[J])
q=np.flatnonzero((r>=0)&(fl&LINK==0));q=q[num[r[q]]>0];qn=num[r[q]];Q=np.concatenate([q,q]);nd=np.concatenate([u[q],v[q]]);nn=np.concatenate([qn,qn]);W=len(S)
i1,j1=tie(nd*W+nn,0);i2,j2=tie(comp[nd]*W+nn,0);rid=r[Q]
F=pd.DataFrame(dict(nd=nd,nn=nn,r=rid)).drop_duplicates(['nd','nn']);G=pd.DataFrame(dict(i=np.arange(n),u=u,v=v))
x=G.merge(F,left_on='u',right_on='nd')[['v','nn','r']].merge(F,left_on=['v','nn'],right_on=['nd','nn'],suffixes=('','2'))
rg=union(R,np.concatenate([rid[i1],rid[i2],x.r.values]),np.concatenate([rid[j1],rid[j2],x.r2.values]));say(rg.max()+1,'roads once numbers are joined')
assert (pd.DataFrame(dict(g=rg,n=num)).groupby('g').n.nunique()==1).all(),'two numbers on one road'
# Last: a lane with no name is a road too, and one road for as long as it simply carries on: at each junction, two pieces belong together
# if each is the other's straightest way on (or the only one). Any other lane there is a different road, that you'd turn onto. You tap it like any other.
q=np.flatnonzero((r<0)&(cls>0)&(fl&(LINK|RB|ONE)==0)&(u!=v));lane=np.zeros(n,bool);lane[q]=True
hot=np.zeros(len(nodes),bool);hot[u[q]]=hot[v[q]]=True;w=np.flatnonzero((cls>0)&(hot[u]|hot[v]));ends=[]      # farm tracks and driveways don't count
for z,k in((u,0),(v,1)):
    far=shapely.get_coordinates(shapely.line_interpolate_point(M[w],np.minimum(30,L[w])*(1-2*k)));own=shapely.get_coordinates(shapely.get_point(M[w],-k));ends.append(np.degrees(np.arctan2(far[:,0]-own[:,0],far[:,1]-own[:,1])))
arms={}
for i,a,b,x,y in zip(w.tolist(),u[w].tolist(),v[w].tolist(),*[e.tolist() for e in ends]):
    if hot[a]: arms.setdefault(a,[]).append((i,x))
    if hot[b]: arms.setdefault(b,[]).append((i,y))
pa,pb=[],[];bend=lambda x,y:180-abs((x-y+540)%360-180)
for A in arms.values():
    if len(A)<2: continue
    best=[min((bend(x,y),j) for j,(_,y) in enumerate(A) if j!=k)[1] for k,(_,x) in enumerate(A)]
    for k,j in enumerate(best):
        if k<j and best[j]==k and lane[A[k][0]] and lane[A[j][0]] and A[k][0]!=A[j][0]: pa.append(A[k][0]);pb.append(A[j][0])
pos=np.full(n,-1);pos[q]=np.arange(len(q));c=union(len(q),pos[pa],pos[pb]);m=c.max()+1
r[q]=R+c;rn=np.append(rn,np.zeros(m,int));rr=np.append(rr,np.zeros(m,int));num=np.append(num,np.zeros(m,int));x=np.zeros(m,np.int8);np.maximum.at(x,c,cls[q]);rc=np.append(rc,x);rg=np.append(rg,rg.max()+1+np.arange(m));say(m,'unnamed lanes')
gc=np.zeros(rg.max()+1,np.int8);np.maximum.at(gc,rg,rc)
pickle.dump(dict(u=u,v=v,sid=sid,cls=cls,fl=fl,L=L,off=off,C=C,r=r,sg=sg,sb=sb,signs=list(SG),names=S,rn=rn,rr=rr,num=num,rc=rc,rg=rg,gc=gc,nodes=nodes,bans=bans,long=long,hours=hours),open('work/roads.pkl','wb'),protocol=5);say('done')
