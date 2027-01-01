"""Derive stable pre-release clearing anchors from actual natural terrain art.
Run after import-kingdom-art.py. Never regenerate after a world is released
without adding a separately versioned geography; real allocated sites must not move.
"""
import json, math
from pathlib import Path
import numpy as np
from PIL import Image
root=Path(__file__).resolve().parents[1]
sources={"crown":root/"public/earth/atlas/crown-bay.webp"}
sources.update({k:root/f"public/earth/kits/{k}-base.webp" for k in ["river","coast","hills","forest","plains"]})
def candidates(pic,kind):
    h,w=pic.shape[:2];r,g,b=pic[:,:,0].astype(int),pic[:,:,1].astype(int),pic[:,:,2].astype(int)
    water=(b>g*1.14)&(b>r*1.13)&(b>45)
    grass=(g>b*1.18)&(r>b*1.13)&(g>48)
    # All positions are chosen on actual green terrain with space for the
    # miniature's footprint. Shorelines are sampled, never guessed from a grid.
    points=[]
    for y in range(int(.22*h),int(.83*h),10):
        for x in range(int(.06*w),int(.94*w),10):
            patch=grass[y-13:y+14,x-36:x+37]
            if not grass[y,x] or patch.mean()<.79 or water[y-16:y+17,x-40:x+41].mean()>.035:continue
            points.append((x,y))
    if len(points)<64:raise ValueError(f"{kind}: not enough real land sites")
    return np.array(points,dtype=float),water,grass
def build(kind,path):
    pic=np.asarray(Image.open(path).convert("RGB"));h,w=pic.shape[:2]
    pts,water,grass=candidates(pic,kind)
    first=(.587*w,.693*h) if kind=="crown" else tuple(pts[np.argmin(np.sum((pts-np.array([w*.5,h*.6]))**2,axis=1))])
    chosen=[np.array(first)]; distances=((pts-chosen[0])**2).sum(axis=1)
    while len(chosen)<64:
        j=np.argmax(distances);chosen.append(pts[j]);distances=np.minimum(distances,((pts-pts[j])**2).sum(axis=1))
    out=[]
    for i,(x,y) in enumerate(chosen):
        # A coastal region also has inland clearings; an individual kingdom
        # uses the site's actual adjacent land/water/vegetation rather than
        # the region's label alone.
        xi,yi=round(x),round(y)
        nearby=water[max(0,yi-90):min(h,yi+91),max(0,xi-110):min(w,xi+111)]
        p=pic[max(0,yi-40):min(h,yi+41),max(0,xi-45):min(w,xi+46)]
        forest=((p[:,:,0]<85)&(p[:,:,1]<105)&(p[:,:,1]>p[:,:,2]*1.2)).mean()
        rocks=((p[:,:,0]>p[:,:,1]*1.07)&(p[:,:,2]>p[:,:,1]*.98)&(p[:,:,0]>75)).mean()
        if kind=="crown" and i==0:terrain="river"
        elif kind=="hills" or rocks>.28:terrain="hills"
        elif nearby.mean()>.045:terrain="coast" if kind=="coast" or (kind=="crown" and (xi>w*.76 or yi>h*.75)) else "river"
        elif kind=="forest" or forest>.28:terrain="forest"
        else:terrain="plains"
        out.append({"x":round(x/w*100,2),"y":round(y/h*100,2),"terrain":terrain})
    return out
data={k:build(k,path) for k,path in sources.items()}
(root/"shared/earthRegionSites.js").write_text("// Land-clearing anchors derived from imported natural artwork before release. Immutable after first claim.\nexport const earthRegionSites = "+json.dumps(data,separators=(",",":"))+";\n")
print({k:len(v) for k,v in data.items()})
