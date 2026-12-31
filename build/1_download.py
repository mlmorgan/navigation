"""Downloads the open data everything is made from, into work/. Roads, signs, junctions, places: Overture Maps. Road numbers, roundabouts, postcodes: Ordnance Survey."""
import pyarrow.fs as fs,pyarrow.parquet as pq,pyarrow.compute as pc,pyarrow as pa,os,json,shapely,sys,urllib.request
from concurrent.futures import ThreadPoolExecutor,ProcessPoolExecutor
X=(-8.65,1.8,49.85,60.9)          # west, east, south, north
CAR=['motorway','trunk','primary','secondary','tertiary','unclassified','residential','living_street','service','unknown','pedestrian']
s3=lambda:fs.S3FileSystem(anonymous=True,region='us-west-2',proxy_options=os.environ.get('HTTPS_PROXY'))
def latest():
    f='work/release.txt'          # one release for the whole build
    if not os.path.exists(f): os.makedirs('work',exist_ok=True);r=max(x.base_name for x in s3().get_file_info(fs.FileSelector('overturemaps-us-west-2/release')) if x.type==fs.FileType.Directory);open(f,'w').write(r)
    return f'overturemaps-us-west-2/release/{open(f).read()}/'
def groups(theme):
    B=latest()
    s=s3();F=[f for f in s.get_file_info(fs.FileSelector(B+theme)) if f.size]
    def g(f):
        m=pq.ParquetFile(f.path,filesystem=s).metadata;n=[m.schema.column(i).path for i in range(m.num_columns)];ix={k:n.index('bbox.'+k) for k in('xmin','xmax','ymin','ymax')};o=[]
        for r in range(m.num_row_groups):
            st={k:m.row_group(r).column(i).statistics for k,i in ix.items()}
            if st['xmin'].min<X[1] and st['xmax'].max>X[0] and st['ymin'].min<X[3] and st['ymax'].max>X[2]: o.append((f.path,r))
        return o
    with ThreadPoolExecutor(16) as e: return [x for l in e.map(g,F) for x in l]
def rows(a,cols,flt):
    p=pq.ParquetFile(a[0],filesystem=s3());t=p.read_row_group(a[1],columns=[c for c in cols if c in p.schema_arrow.names]+['bbox']);b=t['bbox'].combine_chunks()
    m=pc.and_(pc.and_(pc.greater(b.field('xmax'),X[0]),pc.less(b.field('xmin'),X[1])),pc.and_(pc.greater(b.field('ymax'),X[2]),pc.less(b.field('ymin'),X[3])))
    for k,v in flt.items(): m=pc.and_(m,pc.is_in(t[k],pa.array(v)))
    return t.filter(m)
def road(a):
    out=f"work/rg/{a[0].split('/')[-1][:10]}_{a[1]}.parquet"
    if os.path.exists(out): return
    t=rows(a,['id','geometry','class','subclass','subtype','names','routes','road_flags','connectors','access_restrictions','prohibited_transitions','destinations'],dict(**{'class':CAR},subtype=['road']))
    pq.write_table(t,out+'.tmp');os.rename(out+'.tmp',out)
def grab(theme,cols,flt,out):
    if os.path.exists(out): return
    with ThreadPoolExecutor(8) as e: T=pa.concat_tables(list(e.map(lambda a:rows(a,cols,flt),groups(theme))),promote_options='default')
    pq.write_table(T,out);print(out,T.num_rows,flush=True)
def ordnance(product,fmt,out):
    if os.path.exists(out): return
    L=json.load(urllib.request.urlopen(f'https://api.os.uk/downloads/v1/products/{product}/downloads'))
    urllib.request.urlretrieve(next(x['url'] for x in L if x['format']==fmt and x['area']=='GB'),out+'.tmp');os.rename(out+'.tmp',out)
def northern_ireland(out):       # Ordnance Survey stops at Great Britain, so road numbers here are read off the map itself
    if os.path.exists(out): return
    import mapbox_vector_tile as mvt,gzip,math,pickle
    get=lambda u:urllib.request.urlopen(urllib.request.Request(u,headers={'User-Agent':'Mozilla/5.0'}),timeout=30).read();url=json.loads(get('https://tiles.openfreemap.org/planet'))['tiles'][0];N=4096
    X=lambda lo:int((lo+180)/360*N);Y=lambda la:int((1-math.asinh(math.tan(math.radians(la)))/math.pi)/2*N)
    def f(t):
        b=get(url.format(z=12,x=t[0],y=t[1]));b=gzip.decompress(b) if b[:2]==b'\x1f\x8b' else b;o=[]
        for q in mvt.decode(b,default_options={'y_coord_down':True}).get('transportation_name',{}).get('features',[]):
            g=q['geometry'];r=q['properties'].get('ref','')
            if r[:1] in('A','B','M') and 'Line' in g['type']:
                for l in(g['coordinates'] if g['type'][0]=='M' else [g['coordinates']]): o.append((r.split(';')[0],[((t[0]+x/4096)/N*360-180,math.degrees(math.atan(math.sinh(math.pi*(1-2*(t[1]+y/4096)/N))))) for x,y in l]))
        return o
    with ThreadPoolExecutor(4) as e: L=[q for l in e.map(f,[(x,y) for x in range(X(-8.2),X(-5.4)+1) for y in range(Y(55.35),Y(54)+1)]) for q in l]
    pickle.dump(L,open(out,'wb'));print(out,len(L),flush=True)
if __name__=='__main__':
    os.makedirs('work/rg',exist_ok=True);print(latest())
    with ProcessPoolExecutor(8) as e: list(e.map(road,groups('theme=transportation/type=segment')))
    grab('theme=base/type=infrastructure',['geometry','class','source_tags'],{'class':['motorway_junction']},'work/junctions.parquet')
    grab('theme=divisions/type=division',['geometry','subtype','class','names','country','population','hierarchies'],{},'work/divisions.parquet')
    grab('theme=places/type=place',['geometry','confidence','addresses','names','operating_status'],{},'work/places.parquet')
    grab('theme=divisions/type=division_area',['geometry','class','subtype','country'],dict(country=['GB'],subtype=['country'],**{'class':['land']}),'work/uk.parquet')
    ordnance('OpenRoads','GeoPackage','work/openroads.zip');ordnance('CodePointOpen','CSV','work/postcodes.zip');northern_ireland('work/ni.pkl')
