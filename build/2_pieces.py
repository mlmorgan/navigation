"""Cuts every UK road into pieces, junction to junction, with what a driver may do on each. One output file per download."""
import pyarrow.parquet as pq,shapely,shapely.ops,numpy as np,math,os,glob,pickle,re,collections
from concurrent.futures import ProcessPoolExecutor
RK=dict(motorway=7,trunk=6,primary=5,secondary=4,tertiary=3,unclassified=2,residential=1,living_street=1,pedestrian=1)
REF=re.compile(r'[ABM]\d+(\(M\))?$');CARS={'vehicle','motor_vehicle','car'}
wk=lambda w:{k:v for k,v in (w or {}).items() if v}
ident=lambda s:int(s.replace('-','')[:15],16)
def access(s,mid):
    """May a car go forwards / backwards along here, and is it for access only?"""
    f=b=s['class']!='pedestrian';acc=False
    for r in s['access_restrictions'] or []:
        w=wk(r['when'])
        if r['between'] and not r['between'][0]<=mid<=r['between'][1]: continue
        if w.get('vehicle') or w.get('during'): continue          # lorries, or certain hours only
        m=w.get('mode')
        if m and not set(m)&CARS: continue
        h=w.get('heading');v=r['access_type']!='denied'
        if w.get('using') or w.get('recognized'):
            if not v: continue
            acc=True
        elif v and not m and s['class']=='pedestrian': continue   # "allowed" on a pedestrian street means people
        if h!='backward': f=v
        if h!='forward': b=v
    return f,b,acc
def setup():
    global UK,TOWN
    UK=shapely.union_all(shapely.from_wkb(pq.read_table('work/uk.parquet')['geometry'].to_numpy(zero_copy_only=False))).buffer(.002);shapely.prepare(UK)
    TOWN=collections.defaultdict(list)
    for r in pq.read_table('work/divisions.parquet',columns=['geometry','subtype','names']).to_pylist():
        if r['subtype'] in('locality','county','localadmin','borough','macrohood','region'): g=shapely.from_wkb(r['geometry']);TOWN[(r['names'] or {}).get('primary')].append((g.x,g.y))
def sign(L,x,y):          # the nearest town on the sign, and the road number
    ref=[l['value'] for l in L if l['type']=='route_ref' and '(' not in l['value']][:1]
    pl=[(min(math.hypot((a-x)*.6,b-y) for a,b in TOWN[l['value']]),l['value']) for l in L if l['value'] in TOWN]
    return ' '.join(([min(pl)[1]] if pl else [])+ref) or L[0]['value']
def one(p):
    o='work/pieces/'+os.path.basename(p)[:-8]+'.pkl'
    if os.path.exists(o): return 0
    t=pq.read_table(p);I=[];C=[];T=[];signs={};bans=[];long=[];hours={}
    if t.num_rows:
        G=shapely.from_wkb(t['geometry'].to_numpy(zero_copy_only=False));ok=shapely.intersects(UK,shapely.get_point(G,0))
        for s,g,k in zip(t.drop_columns(['geometry','bbox']).to_pylist(),G,ok):
            nm=(s['names'] or {}).get('primary') or ''
            if not k or s['subclass']=='driveway' and not nm: continue
            c=shapely.get_coordinates(g);kx=111320*math.cos(math.radians(c[0][1]));ky=111270;sid=ident(s['id']);mw=s['class']=='motorway';motor=s['class']
            M=shapely.LineString(c*[kx,ky]);L=M.length;cn=sorted((q['at'],q['connector_id']) for q in s['connectors'] or []);any_=False
            for (a,u),(b,v) in zip(cn,cn[1:]):
                m=(a+b)/2;f,bk,acc=access(s,m)
                if not f and not bk or (b-a)*L<.01: continue
                if any('is_under_construction' in (z['values'] or []) and (not z['between'] or z['between'][0]<=m<=z['between'][1]) for z in s['road_flags'] or []): continue
                any_=True
                ref=next((r['ref'] for r in s['routes'] or [] if r.get('ref') and REF.match(r['ref']) and (not r['between'] or r['between'][0]<=m<=r['between'][1])),'')
                q=shapely.get_coordinates(shapely.ops.substring(M,a*L,b*L).simplify(1.5))/[kx,ky]
                if not f: q=q[::-1];u,v=v,u
                C.append(np.round(q*1e5).astype(np.int32))
                I.append((sid,ident(u),ident(v),RK.get(s['class'],0),(1 if f!=bk else 0)|(2 if s['subclass']=='link' else 0)|(8 if acc else 0)|(16 if not f else 0),(b-a)*L));T.append((nm,ref))
            for d in s['destinations'] or []:
                if d['labels'] and d['to_segment_id']: signs[ident(d['to_segment_id']),d['final_heading']]=sign(d['labels'],*c[-1])
            if not any_: continue
            for r in s['prohibited_transitions'] or []:
                w=wk(r['when'])
                if w.get('mode') and not set(w['mode'])&CARS or w.get('vehicle') or w.get('during'): continue
                z=r['sequence'];h={'forward':0,'backward':1}
                (bans if len(z)==1 else long).append((sid,h.get(w.get('heading'),-1),[ident(x['segment_id']) for x in z],ident(z[-1]['connector_id']),h.get(r['final_heading'],-1)))
            for r in s['access_restrictions'] or []:
                w=wk(r['when'])
                if w.get('during') and not w.get('vehicle') and r['access_type']=='denied' and (not w.get('mode') or set(w['mode'])&CARS): hours[sid]=w['during']
    a=np.array([i[:5] for i in I],np.int64).reshape(-1,5)
    pickle.dump(dict(a=a,L=np.array([i[5] for i in I],np.float32),n=np.array([len(c) for c in C],np.int32),c=np.concatenate(C) if C else np.zeros((0,2),np.int32),t=T,signs=signs,bans=bans,long=long,hours=hours),open(o+'.t','wb'));os.rename(o+'.t',o);return len(I)
if __name__=='__main__':
    os.makedirs('work/pieces',exist_ok=True);F=sorted(glob.glob('work/rg/*.parquet'),key=os.path.getsize,reverse=True)
    with ProcessPoolExecutor(os.cpu_count(),initializer=setup) as e: print(sum(e.map(one,F)),'pieces')
