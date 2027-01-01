import manifest from "./interiorArtManifest.json";
import { INTERIOR_PPM, INTERIOR_PITCH, interiorWorld, interiorPoint, interiorTile } from "../../../shared/earthInterior";
const caches=new Map();
const SCALE=INTERIOR_PPM/manifest.pixelsPerMetre;
const C=Math.cos(INTERIOR_PITCH), S=Math.sin(INTERIOR_PITCH);
const directory="/earth/interiors/";
function canvas(w,h){const a=document.createElement("canvas");a.width=w;a.height=h;return a;}
async function image(path){const img=new Image();img.src=directory+path;await img.decode();return img;}
function read(img,w,h){
  if(img.width!==w||img.height!==h)throw Error("Interior art dimensions mismatch");
  const a=canvas(w,h),c=a.getContext("2d",{willReadFrequently:true});
  c.drawImage(img,0,0);return c.getImageData(0,0,w,h);
}
function depthSamples(img,w,h){
  const data=read(img,w,h).data,depth=new Uint16Array(w*h);
  for(let i=0;i<depth.length;i++)depth[i]=data[4*i]*256+data[4*i+1];
  return depth;
}
export function interiorKey(map){return map.terrain+":"+map.interior+":"+map.count;}
export function loadInteriorKit(map){
  const key=interiorKey(map),art=manifest.kits[map.terrain]?.[map.interior];
  if(!art)return Promise.reject(Error("Unknown interior"));
  if(!caches.has(key)){
    const {width:w,height:h,file,shift}=art;
    const filenames=[file+".webp",file+"-depth.png"];
    if(art.fitout&&map.count)filenames.push(file+"-fitout.webp",file+"-fitout-depth.png");
    const promise=Promise.all(filenames.map(image)).then(([color,depth,fit,fitDepth])=>{
      let base=color;const samples=depthSamples(depth,w,h);
      if(fit){
        const b=read(color,w,h),f=read(fit,w,h),d=depthSamples(fitDepth,w,h);
        const end=Math.round(w/2+(-16.5+5.5*map.count)*manifest.pixelsPerMetre);
        for(let y=0;y<h;y++)for(let x=0;x<Math.min(w,end);x++){
          const i=y*w+x,o=i*4;
          if(!d[i]||d[i]<samples[i]||!f.data[o+3])continue;
          const a=f.data[o+3]/255,back=b.data[o+3]/255*(1-a),alpha=a+back;
          for(let j=0;j<3;j++)b.data[o+j]=Math.round((f.data[o+j]*a+b.data[o+j]*back)/alpha);
          b.data[o+3]=Math.round(alpha*255);samples[i]=d[i];
        }
        base=canvas(w,h);base.getContext("2d").putImageData(b,0,0);
      }
      return {key,base,samples,width:w,height:h,scale:SCALE,left:-w*SCALE/2,top:-h*SCALE/2-shift*INTERIOR_PPM};
    }).catch(e=>{caches.delete(key);throw e;});
    caches.set(key,promise);
    // Retain at most two decoded rooms on older devices.
    if(caches.size>2)caches.delete(caches.keys().next().value);
  }
  return caches.get(key);
}
export function interiorTarget(map,items,u,v){
  let hit=null,best=Infinity;
  for(const o of items){
    if(!o.id)continue;
    const [x,y]=o.marker,[a,b]=interiorPoint(map,o.door.x,o.door.y);
    const d=Math.min(Math.hypot((u-x)*.8,v-y),Math.hypot(u-a,v-b));
    if(d<17&&d<best){hit=o;best=d;}
  }
  return hit?{item:hit,to:hit.door}:{to:interiorTile(map,u,v)};
}
function frontDepth(kit,x,y){
  const i=Math.floor((x-kit.left)/kit.scale),j=Math.floor((y-kit.top)/kit.scale);
  if(i<0||j<0||i>=kit.width||j>=kit.height)return -Infinity;
  const raw=kit.samples[j*kit.width+i];return raw?(raw-32768)/1536:-Infinity;
}
export function interiorOcclusion(kit,map,footX,footY,gx,gy,previous){
  const width=22,height=26,left=footX-11,top=footY-24;
  const [,worldY]=interiorWorld(map,gx,gy);
  const a=previous?.canvas||canvas(width,height);
  const c=a.getContext("2d"),pixels=c.createImageData(width,height);
  let hidden=0;
  for(let row=0;row<height;row++)for(let col=0;col<width;col++){
    const x=left+col+.5,y=top+row+.5;
    const z=Math.max(0,footY-y)/(INTERIOR_PPM*C);
    const covered=frontDepth(kit,x,y)>S*z-C*worldY+.045;
    const i=(row*width+col)*4;
    pixels.data[i]=pixels.data[i+1]=pixels.data[i+2]=255;pixels.data[i+3]=covered?0:255;
    if(covered)hidden++;
  }
  if(!hidden)return {canvas:a,mask:"",covered:false};
  c.putImageData(pixels,0,0);
  return {canvas:a,mask:"url("+a.toDataURL("image/png")+")",covered:hidden>width*height*.42};
}
