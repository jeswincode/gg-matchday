"""Compose supplied modular Blender sprites into fixed-camera color/depth layers.
Source archive is kept outside the public repository. Depth is numerical;
room layouts and all interactive data are separate from artwork.
Usage: python scripts/import-kingdom-interiors.py ../kingdom-interior-import/Colour-and-Depth.zip
"""
from pathlib import Path
import io, json, math, zipfile, sys, hashlib
from functools import lru_cache
import numpy as np
from PIL import Image
ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'public/earth/interiors'
OUT.mkdir(parents=True,exist_ok=True)
Z=zipfile.ZipFile(sys.argv[1])
raw=Z.read('manifest.json')
M=json.loads(raw)
assert M['version']==1 and M['pxPerMetre']==80 and M['cameraDegrees']==25
assert M['depth']=={'offset':32768,'scale':1536,'clear':0}
PPM=40
S,C=math.sin(math.radians(25)),math.cos(math.radians(25))
ALIASES={'valley':'river','coast':'coast','highland':'hills','woodland':'forest','metro':'plains'}
@lru_cache(maxsize=32)
def sprite(name):
    m=M['masters'][name]
    c=Image.open(io.BytesIO(Z.read(m['color']))).convert('RGBA')
    d=Image.open(io.BytesIO(Z.read(m['depth'])))
    assert c.size==d.size==(m['width'],m['height']),name
    a=np.array(c);v=np.asarray(d,dtype=np.uint16)
    assert np.array_equal(a[:,:,3]>0,v>0),name
    size=(round(c.width*PPM/80),round(c.height*PPM/80))
    c=np.asarray(c.resize(size,Image.Resampling.LANCZOS)).copy()
    d=np.asarray(d.resize(size,Image.Resampling.NEAREST),dtype=np.uint16)
    c[d==0,3]=0
    return c,d,m['origin']
def place(out,depth,floorFlag,placement,shift):
    name,x,y,z,yaw,scale=placement
    assert yaw==0 and scale==1
    a,d,origin=sprite(name)
    h,w=depth.shape
    ox=round(w/2+PPM*x-origin[0]*PPM/80)
    oy=round(h/2+PPM*(shift-S*y-C*z)-origin[1]*PPM/80)
    l,t=max(0,ox),max(0,oy);r,b=min(w,ox+a.shape[1]),min(h,oy+a.shape[0])
    if l>=r or t>=b:return
    src=a[t-oy:b-oy,l-ox:r-ox]
    raw=d[t-oy:b-oy,l-ox:r-ox]
    eye=raw.astype(np.int32)+round((S*z-C*y)*1536)
    dst=out[t:b,l:r];old=depth[t:b,l:r]
    oldFloor=floorFlag[t:b,l:r]
    role=M['masters'][name]['role']
    # Subpixel registration of near-coplanar floor decals can change the
    # nearest source sample by roughly 0.06m at 40px/m. Prefer inlays over
    # the underlying slab in that tolerance, without falsifying stored depth.
    wins=(eye>=old)|((role=='floor-inlay')&oldFloor&(eye>=old-180))
    hit=(raw>0)&wins&(src[:,:,3]>0)
    if not hit.any():return
    # Source depth stores closest covered subsample; blend straight alpha
    # against the existing farther surface, without color-transforming depth.
    assert eye[hit].min()>0 and eye[hit].max()<65536,name
    f=src[hit].astype(np.float32)/255
    v=dst[hit].astype(np.float32)/255
    alpha=f[:,3:4]+v[:,3:4]*(1-f[:,3:4])
    rgb=(f[:,:3]*f[:,3:4]+v[:,:3]*v[:,3:4]*(1-f[:,3:4]))/np.maximum(alpha,1e-8)
    dst[hit]=np.rint(np.hstack([rgb,alpha])*255).astype(np.uint8)
    old[hit]=eye[hit].astype(np.uint16)
    oldFloor[hit]=role in ("floor","floor-inlay","garden")
def save(name,items,w,h,shift):
    out=np.zeros((h,w,4),np.uint8);depth=np.zeros((h,w),np.uint16)
    floorFlag=np.zeros((h,w),bool)
    for item in items:place(out,depth,floorFlag,item,shift)
    Image.fromarray(out).save(OUT/(name+'.webp'),quality=90,method=4,exact=True)
    rgb=np.zeros((h,w,3),np.uint8);rgb[:,:,0]=depth>>8;rgb[:,:,1]=depth&255
    Image.fromarray(rgb).save(OUT/(name+'-depth.png'),optimize=True)
def shifted(item,dx):return [item[0],item[1]+dx,*item[2:]]
def expand_clubhouse(r):
    """Six stable linked-room doors (current club capacity); repeat real bay
    module, floor and rear wall. The playable public corridor never crosses
    private thresholds. Keep central shared furniture in original locations."""
    items=r['items'];groups=r['groups']
    assert len(items)==103,len(items)
    bays=set().union(*(groups['bay'+str(i)] for i in range(4)))
    fit=[];base=[]
    for i,item in enumerate(items):
        if i in bays:continue
        if i in groups['removeToOpen']:continue
        if i in [1,2]: # extend shared slab and rear wall
            base.extend([shifted(item,-5.5),shifted(item,5.5)])
        elif i in [3,9,8,14,80,81,82,88,89,90]: # exterior side structures
            base.append(shifted(item,-5.5 if item[1]<0 else 5.5))
        elif i in [4,10]: # extend near walls while preserving centred portal
            base.extend([item,shifted(item,-5.5 if item[1]<0 else 5.5)])
        elif i in [5,6,7,11,12,13]:
            base.extend([item,shifted(item,-5.5 if item[1]<0 else 5.5)])
        else:base.append(item)
    approach={k:v for k,v in r['approach'].items() if not k.startswith('bay')}
    mounts=[m for m in r['mounts'] if m['binding']!='linked-room']
    for n in range(6):
        source=0 if n==0 else 1
        x=-13.75+n*5.5
        dx=x-(-8.25 if source==0 else -2.75)
        members=groups['bay'+str(source)]
        decorative=groups['bay'+str(source)+'Fitout']
        base.extend(shifted(items[i],dx) for i in members if i not in decorative)
        fit.extend(shifted(items[i],dx) for i in members if i in decorative)
        approach['bay'+str(n)]=[x,r['approach']['bay1'][1]]
        mount=next(m for m in r['mounts'] if m['binding']=='linked-room')
        mounts.append({**mount,'xyz':[x,*mount['xyz'][1:]]})
    floor=[[-16.136,-13.336],[16.136,-13.336],[16.136,7.617],[-16.136,7.617]]
    # Private bay partitions are outside public polygon. Shared interior
    # furniture stays in place; only side table/window-wall blockers translate.
    blockers=[]
    for b in r['blockers']:
        if b[1]>7:continue
        dx=0
        if b[1]<-4 and b[0]<-9.6 and b[2]<-9.4:dx=-5.5
        if b[1]<-4 and b[0]>9.4:dx=5.5
        blockers.append([b[0]+dx,b[1],b[2]+dx,b[3]])
    return base,fit,floor,blockers,approach,mounts

layouts={};art={}
for source,terrain in ALIASES.items():
    layouts[terrain]={};art[terrain]={}
    for room,r in M['terrains'][source].items():
        width,height,ppm,shift,_=r['camera']
        w,h=round(width*PPM/ppm),round(height*PPM/ppm)
        if room=='clubhouse':
            base,fit,floor,blockers,approach,mounts=expand_clubhouse(r);w+=round(11*PPM)
        else:
            base=[a for i,a in enumerate(r['items']) if i not in r['groups']['removeToOpen']]
            fit=[];floor=r['floorXY'];blockers=r['blockers'];approach=r['approach'];mounts=r['mounts']
        key=terrain+'-'+room
        save(key,base,w,h,shift)
        if fit:save(key+'-fitout',fit,w,h,shift)
        layouts[terrain][room]={'floor':floor,'blockers':blockers,'approach':approach,'spawn':r['spawn'][:2],'mounts':mounts}
        art[terrain][room]={'width':w,'height':h,'shift':shift,'file':key,'fitout':bool(fit)}
        print(key,w,h,flush=True)
def rounded(v):
    if isinstance(v,float):return round(v,6)
    if isinstance(v,list):return [rounded(x) for x in v]
    if isinstance(v,dict):return {k:rounded(x) for k,x in v.items()}
    return v
(ROOT/'shared/earthInteriorLayout.js').write_text('// Generated from the supplied Blender room manifests. Metres; Y away.\nexport const earthInteriorLayout = '+json.dumps(rounded(layouts),separators=(',',':'))+';\n')
(ROOT/'src/features/earth/interiorArtManifest.json').write_text(json.dumps({'version':1,'pixelsPerMetre':PPM,'kits':art},separators=(',',':'))+'\n')
print('Source manifest SHA256:',hashlib.sha256(raw).hexdigest())
