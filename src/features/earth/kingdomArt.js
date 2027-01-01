import manifest from "./kingdomArtManifest.json";
import { KINGDOM_PPM, KINGDOM_PITCH, kingdomPoint, kingdomTile } from "../../../shared/generatedKingdom";

export const ART_SCALE=KINGDOM_PPM/manifest.pixelsPerMetre;
const caches=new Map();
const directory="/earth/kits/";
async function image(path){
  const bitmap=new Image();bitmap.src=directory+path;await bitmap.decode();return bitmap;
}
export function loadKingdomKit(terrain) {
  if(!caches.has(terrain)){
    const data=manifest.kits[terrain];
    if(!data)return Promise.reject(new Error("Unknown kingdom terrain"));
    const promise=Promise.all([image(terrain+".webp"),image(terrain+"-depth.png"),image(terrain+"-base.webp"),image(terrain+"-cover.webp")])
      .then(([color,depth,base,cover])=>{
        if(color.width!==data.width||color.height!==data.height||depth.width!==data.width||depth.height!==data.height)throw new Error("Kingdom art manifest mismatch");
        const scratch=document.createElement("canvas");scratch.width=data.width;scratch.height=data.height;
        const c=scratch.getContext("2d",{willReadFrequently:true});c.drawImage(depth,0,0);
        const rgba=c.getImageData(0,0,data.width,data.height).data;
        const samples=new Uint16Array(data.width*data.height);
        for(let i=0;i<samples.length;i++)samples[i]=(rgba[i*4]<<8)|rgba[i*4+1];
        scratch.width=scratch.height=1;
        return { ...data,color,depth:samples,base,cover,terrain };
      }).catch(error=>{caches.delete(terrain);throw error;});
    caches.set(terrain,promise);
    // Only one neighbouring terrain is retained; atlas thumbnails never
    // require the full decoded scene sprites or depth atlas.
    if(caches.size>2)caches.delete(caches.keys().next().value);
  }
  return caches.get(terrain);
}
export function sourceAsset(kit,item){
  if(item.kind==="club"&&!item.club)return null;
  return kit.assets[item.art]||null;
}
export function artPlacement(kit,item){
  const asset=sourceAsset(kit,item);
  if(!asset||!item.origin)return null;
  const [u,v]=kingdomPoint(item.origin.x,item.origin.y);
  const [ox,oy]=asset.origin;
  const [sx,sy,w,h]=asset.rect;
  return {item,asset,sx,sy,sw:w,sh:h,anchorX:u,anchorY:v,x:u-ox*ART_SCALE,y:v-oy*ART_SCALE,w:w*ART_SCALE,h:h*ART_SCALE,
    worldDepth:Math.cos(KINGDOM_PITCH)*item.origin.y};
}
export function paintAsset(context,kit,name,x,y,scale=ART_SCALE){
  const asset=kit.assets[name];if(!asset)return false;
  const [sx,sy,w,h]=asset.rect,[ox,oy]=asset.origin;
  context.imageSmoothingEnabled=true;
  context.drawImage(kit.color,sx,sy,w,h,x-ox*scale,y-oy*scale,w*scale,h*scale);
  return true;
}
function frontDepth(kit,placement,x,y){
  if(x<placement.x||x>=placement.x+placement.w||y<placement.y||y>=placement.y+placement.h)return -Infinity;
  const i=Math.floor((x-placement.x)/ART_SCALE),j=Math.floor((y-placement.y)/ART_SCALE);
  if(i<0||j<0||i>=placement.sw||j>=placement.sh)return -Infinity;
  const raw=kit.depth[(placement.sy+j)*kit.width+placement.sx+i];
  return raw ? (raw-32768)/1536 + placement.worldDepth:-Infinity;
}
export function makeDepthIndex(kit,items){
  return items.map(item=>artPlacement(kit,item)).filter(Boolean);
}
// Exact projected per-pixel hit testing. The game grid stays authoritative;
// the renderer cannot create a walkable tile outside that grid.
export function generatedTarget(kit,index,map,u,v,items){
  const close=items.find(item=>{
    if(!item.id)return false;
    const [x,y]=kingdomPoint(item.door.x,item.door.y,map.elevation(item.door.x,item.door.y));
    return Math.abs(u-x)<12&&v<=y+7&&v>y-15;
  });
  if(close)return {item:close,to:close.door};
  const tile=kingdomTile(u,v);
  // Elevated bridge deck tiles project above their ground position.
  if((map.terrain==="river"||map.terrain==="forest")&&u>50* KINGDOM_PPM){
    let best=null;
    for(let x=51;x<=62;x++)for(let y=35;y<=37;y++){
      if(!map.walkable({x,y}))continue;
      const [a,b]=kingdomPoint(x,y,map.elevation(x,y));const d=Math.hypot(a-u,b-v);
      if(d<11&&(!best||d<best.d))best={x,y,d};
    }
    if(best)return {to:{x:best.x,y:best.y}};
  }
  let hit=null,depth=-Infinity;
  for(const p of index){
    if(!p.item.id)continue;
    const d=frontDepth(kit,p,u,v);if(d>depth){hit=p.item;depth=d;}
  }
  return hit?{item:hit,to:hit.door}:{to:tile};
}

// Render avatar occlusion with the original numeric Blender depth samples.
// We mask only the avatar silhouette, not a rectangular building footprint;
// a covered walkway really allows the avatar to pass behind its roof/rails.
export function avatarOcclusion(kit,index,footX,footY,worldY,elevation,previous){
  const width=22,height=26,left=footX-11,top=footY-24;
  const candidates=index.filter(p=>p.x<left+width&&p.x+p.w>left&&p.y<top+height&&p.y+p.h>top);
  if(!candidates.length)return {key:"clear",covered:false,mask:""};
  const canvas=previous?.canvas||document.createElement("canvas");canvas.width=width;canvas.height=height;
  const c=canvas.getContext("2d"), pixels=c.createImageData(width,height);
  let hidden=0;
  for(let row=0;row<height;row++)for(let col=0;col<width;col++){
    const x=left+col+.5,y=top+row+.5;
    const z=elevation+Math.max(0,footY-y)/(KINGDOM_PPM*Math.cos(KINGDOM_PITCH));
    const subjectDepth=Math.cos(KINGDOM_PITCH)*worldY+Math.sin(KINGDOM_PITCH)*z;
    const covered=candidates.some(p=>frontDepth(kit,p,x,y)>subjectDepth+.035);
    const i=(row*width+col)*4;
    pixels.data[i]=pixels.data[i+1]=pixels.data[i+2]=255;pixels.data[i+3]=covered?0:255;
    if(covered)hidden++;
  }
  if(!hidden)return {key:"clear",covered:false,mask:"",canvas};
  c.putImageData(pixels,0,0);const mask="url("+canvas.toDataURL("image/png")+")";
  return {key:Math.round(footX)+":"+Math.round(footY),covered:hidden>width*height*.42,mask,canvas};
}
