"""Compile atlas-scale icons from the actual imported Blender sprites.
These are reusable terrain archetype icons, not painted communities or IDs.
Only successful database allocations cause an icon to be drawn by the atlas.
"""
from PIL import Image,ImageDraw,ImageFilter
import json,random,math
from pathlib import Path
root=Path(__file__).resolve().parents[1]
manifest=json.loads((root/"src/features/earth/kingdomArtManifest.json").read_text())
W,H=240,143
out=Image.new("RGBA",(W*2,H*5))
rects={}
for index,terrain in enumerate(["river","coast","hills","forest","plains"]):
 for parity in [0,1]:
  kit=manifest["kits"][terrain]["assets"]
  atlas=Image.open(root/"public/earth/kits"/(terrain+".webp")).convert("RGBA")
  im=Image.new("RGBA",(W,H))
  draw=ImageDraw.Draw(im)
  draw.ellipse((6,65,W-5,H-3),fill=(39,34,33,130))
  draw.ellipse((8,62,W-8,H-8),fill=(111,102,77,255))
  draw.ellipse((9,57,W-9,H-14),fill=(123,133,76,255))
  # Terrain textures are supplied by the same Blender kit as the city.
  meadow=kit["meadow"];x,y,w,h=meadow["rect"];ox,oy=meadow["origin"]
  tex=atlas.crop((round(x+ox-78),round(y+oy-33),round(x+ox+78),round(y+oy+33))).resize((52,22),Image.Resampling.LANCZOS)
  turf=Image.new("RGBA",(W,H))
  for yy in range(0,H,22):
   for xx in range(0,W,52):turf.alpha_composite(tex,(xx,yy))
  m=Image.new("L",(W,H));ImageDraw.Draw(m).ellipse((13,58,W-13,H-15),fill=255)
  im.paste(turf,(0,0),m)
  draw=ImageDraw.Draw(im);draw.rounded_rectangle((44,71,W-43,H-25),radius=18,fill=(146,122,111,210))
  def place(name,u,v,width):
   a=kit.get(name)
   if not a:return
   xx,yy,ww,hh=a["rect"];ox,oy=a["origin"]
   sprite=atlas.crop((xx,yy,xx+ww,yy+hh))
   scale=width/ww
   sprite=sprite.resize((round(width),max(1,round(hh*scale))),Image.Resampling.LANCZOS)
   im.alpha_composite(sprite,(round(u-ox*scale),round(v-oy*scale)))
  flip=lambda x: W-x if parity else x
  # Different geography has its own compact arrangement: not a recolour.
  config={
   "river":[("stadium",120,76,116),("hall",43,83,50),("training",190,81,45),("hq",106,108,76),("lounge",180,110,56),("arcade",50,109,48)],
   "coast":[("stadium",155,75,110),("hall",63,81,54),("training",201,88,43),("hq",93,108,75),("lounge",171,108,56),("arcade",33,106,47)],
   "hills":[("stadium",104,70,104),("hall",184,82,54),("training",34,86,43),("hq",124,109,74),("lounge",50,108,53),("arcade",199,106,46)],
   "forest":[("stadium",153,77,109),("hall",41,83,49),("training",83,77,45),("hq",119,109,74),("lounge",184,108,52),("arcade",46,108,49)],
   "plains":[("stadium",117,76,114),("hall",42,83,54),("training",192,81,45),("hq",118,108,75),("lounge",181,107,55),("arcade",49,108,49)]
  }[terrain]
  veg="palm" if terrain=="coast" else "fir" if terrain in ["forest","hills"] else "broadleaf"
  layers=config+[(veg,21,88,21),(veg,219,88,22),("bloom",76,120,20),("bloom",164,121,19),(veg,21,115,24),(veg,218,115,25),("fountain",120,126,34),("rowhouse",22,68,31),("rowhouse",217,71,30)]
  if terrain in ["river","coast"]:layers.append(("bridge",189,125,49))
  if terrain=="forest":layers.extend([(veg,54,70,23),(veg,191,71,23),(veg,92,119,22)])
  for name,u,v,wid in sorted(layers,key=lambda a:a[2]):place(name,flip(u),v,wid)
  out.alpha_composite(im,(parity*W,index*H));rects[terrain+":"+str(parity)]=[parity*W,index*H,W,H]
out.save(root/"public/earth/kits/settlements.webp",quality=94,method=6,exact=True)
(root/"src/features/earth/kingdomSettlementManifest.json").write_text(json.dumps(rects,separators=(",",":"))+"\n")
