"""Build bounded web runtime atlases from Astra's supplied, validated export archive.
No source scene, review screenshot, reference, or executable from the archive is published.
Run: python scripts/import-kingdom-art.py ../kingdom-art-import/Sprites-and-Regions.zip
"""
import io, json, math, sys, zipfile, hashlib
from pathlib import Path
import numpy as np
from PIL import Image

root=Path(__file__).resolve().parents[1]
output=root/"public/earth/kits"
output.mkdir(parents=True,exist_ok=True)
z=zipfile.ZipFile(sys.argv[1])
manifest=json.loads(z.read("manifest.json"))
if manifest["revision"]!=1 or manifest["coordinates"]["spritePixelsPerMetre"]!=80:
    raise ValueError("Unexpected source manifest version/projection")
aliases={"valley":"river","coast":"coast","highland":"hills","woodland":"forest","metro":"plains"}
result={"version":1,"pixelsPerMetre":40,"pitchDegrees":25,"kits":{}}
geometry={}
def geometry_precision(value):
    if isinstance(value,float):return round(value,6)
    if isinstance(value,list):return [geometry_precision(v) for v in value]
    if isinstance(value,dict):return {k:geometry_precision(v) for k,v in value.items()}
    return value
for source,terrain in aliases.items():
    kit=manifest["kits"][source]
    assets={}
    entries=[]
    for name,asset in kit["assets"].items():
        for view in asset["views"]:
            yaw=view["yawDegrees"]
            if yaw!=0 and name!="rowhouse":continue
            variant=name if yaw==0 else name+("-east" if yaw>0 else "-west")
            c=Image.open(io.BytesIO(z.read(view["png"]))).convert("RGBA")
            d=Image.open(io.BytesIO(z.read(view["depth"])))
            if list(c.size)!=view["size"] or d.size!=c.size:raise ValueError("Mismatch: "+view["png"])
            raw=np.asarray(d,dtype=np.uint16)
            if np.any((raw!=0)!=(np.asarray(c)[:,:,3]!=0)):raise ValueError("Depth coverage mismatch: "+view["png"])
            w,h=math.ceil(c.width/2),math.ceil(c.height/2)
            color=c.resize((w,h),Image.Resampling.LANCZOS)
            depth=np.asarray(d.resize((w,h),Image.Resampling.NEAREST),dtype=np.uint16)
            a=np.asarray(color).copy()
            a[depth==0,3]=0
            color=Image.fromarray(a,"RGBA")
            # Store exact 16-bit numeric samples in two opaque 8-bit channels;
            # browser canvas must not color convert a 16-bit grayscale depth PNG.
            packed=np.zeros((h,w,3),dtype=np.uint8)
            packed[:,:,0]=(depth>>8).astype(np.uint8)
            packed[:,:,1]=(depth&255).astype(np.uint8)
            entries.append((variant,asset,view,color,Image.fromarray(packed,"RGB"),w,h))
    # Shelf pack, bounded to 2048 px in width; no atlas texel interpolation at runtime.
    entries.sort(key=lambda a:(-a[-1],a[0]))
    W=2048;x=y=2;row=0;placed=[]
    for e in entries:
        *_,w,h=e
        if x+w+2>W:x=2;y+=row+4;row=0
        placed.append((x,y,e));x+=w+4;row=max(row,h)
    H=y+row+2
    if H>2048:raise ValueError(f"{terrain}: atlas not bounded {W}x{H}")
    cAtlas=Image.new("RGBA",(W,H))
    dAtlas=Image.new("RGB",(W,H))
    geo={}
    for x,y,(name,asset,view,color,depth,w,h) in placed:
        cAtlas.paste(color,(x,y));dAtlas.paste(depth,(x,y))
        def scaled(pt):return [round(p/2,3) for p in pt] if pt else None
        assets[name]={"rect":[x,y,w,h],"origin":scaled(view["origin"]),"entrance":scaled(view["entrancePixel"]),"sign":scaled(view["signPixel"])}
        angle=math.radians(view["yawDegrees"])
        def rotated(p):
            if p is None:return None
            return [round(p[0]*math.cos(angle)-p[1]*math.sin(angle),4),round(p[0]*math.sin(angle)+p[1]*math.cos(angle),4),*p[2:]]
        geo[name]={"footprint":[rotated(p) for p in asset["footprintXY"]],
                   "entrance":rotated(asset["entranceXYZ"]),"bounds":asset["boundsXYZ"],"connectors":asset["connectorsXYZ"]}
    colorFile=output/f"{terrain}.webp";depthFile=output/f"{terrain}-depth.png"
    cAtlas.save(colorFile,"WEBP",quality=90,method=6,exact=True)
    dAtlas.save(depthFile,"PNG",optimize=True)
    # Preserve image-plane registration; both natural layers share normalized coordinates.
    landscape=kit["landscape"]
    for kind in ("base","cover"):
        im=Image.open(io.BytesIO(z.read(landscape[kind]))).convert("RGBA" if kind=="cover" else "RGB")
        assert im.size==(landscape["width"],landscape["height"])
        # Uniform dimensions are shared by atlas rendering and anchor data.
        im=im.resize((1672,941),Image.Resampling.LANCZOS)
        im.save(output/f"{terrain}-{kind}.webp","WEBP",quality=90,method=6,exact=True)
    result["kits"][terrain]={"width":W,"height":H,"assets":assets}
    geometry[terrain]=geo
    print(terrain, W,H,'colorKiB',round(colorFile.stat().st_size/1024),'depthKiB',round(depthFile.stat().st_size/1024))
(root/"src/features/earth/kingdomArtManifest.json").write_text(json.dumps(result,separators=(",",":"))+"\n")
(root/"shared/kingdomGeometry.js").write_text("// Generated from the supplied Blender footprint and entrance manifest. Metres, Y away.\nexport const kingdomGeometry = "+json.dumps(geometry_precision(geometry),separators=(",",":"))+";\n")
print("Verified source manifest SHA256:",hashlib.sha256(z.read("manifest.json")).hexdigest())
