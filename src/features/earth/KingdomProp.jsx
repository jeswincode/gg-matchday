import { memo, useLayoutEffect, useRef } from "react";
import { KINGDOM_PPM, kingdomPoint } from "../../../shared/generatedKingdom";
import { ART_SCALE, artPlacement, paintAsset } from "./kingdomArt";

export default memo(function KingdomProp({item,kit,gold}){
  const ref=useRef();
  const p=artPlacement(kit,item);
  const [x,y]=p?[p.anchorX,p.anchorY]:kingdomPoint(item.x,item.y);
  const width=p?Math.ceil(p.w):Math.max(72,item.w*KINGDOM_PPM+12);
  const height=p?Math.ceil(p.h):62;
  const left=p?-(p.asset.origin[0]*ART_SCALE):-width/2;
  const top=p?-(p.asset.origin[1]*ART_SCALE):-height+12;
  useLayoutEffect(()=>{
    const canvas=ref.current,c=canvas.getContext("2d");
    c.setTransform(1.5,0,0,1.5,0,0);c.clearRect(0,0,width,height);
    if(p){
      c.imageSmoothingEnabled=true;
      c.drawImage(kit.color,p.sx,p.sy,p.sw,p.sh,0,0,p.w,p.h);
      if(p.asset.sign&&item.label){
        const [sx,sy]=p.asset.sign;
        const label=item.label.toUpperCase();
        c.fillStyle="#fff5d9";c.textBaseline="middle";c.textAlign="center";
        c.font='800 '+(item.kind==="club"?6:7)+'px "Ballers Display",sans-serif';
        c.shadowColor="#221329";c.shadowBlur=1;
        c.fillText(label.length>22?label.slice(0,21)+"…":label,sx*ART_SCALE,sy*ART_SCALE,Math.max(30,p.w*.55));c.shadowBlur=0;
      }
    }else if(item.kind==="club"){
      // An empty plot is a bounded garden, never a fictitious clubhouse.
      c.fillStyle="#6a714b";c.fillRect(7,23,width-14,height-27);
      c.strokeStyle="#a28b6b";c.lineWidth=2;c.strokeRect(7,23,width-14,height-27);
      for(let i=18;i<width-12;i+=20)paintAsset(c,kit,"planter",i,27,.32);
    }else if(item.kind==="board"||item.kind==="sign"){
      c.fillStyle="#5c4b4b";c.fillRect(width/2-24,21,3,36);c.fillRect(width/2+21,21,3,36);
      c.fillStyle="#312734";c.fillRect(width/2-27,17,54,27);c.strokeStyle="#bd996d";c.strokeRect(width/2-27,17,54,27);
      c.fillStyle="#fcdfaa";c.font='800 7px "Ballers Display",sans-serif';c.textAlign="center";c.textBaseline="middle";
      c.fillText(item.kind==="board"?"MATCHDAY":item.id==="world"?"CITY":"CLUBS",width/2,25);
      for(let i=0;i<3;i++)c.fillRect(width/2-16,31+4*i,21-i*3,1);
    }
  // Prop data only changes when the room/map/actual club roster changes.
  },[item,kit,gold,width,height,p]);
  return <div data-prop={item.kind} data-depth={item.y} data-art={item.art} style={{left:x,top:y,zIndex:Math.round(item.y*100)}}>
    <canvas ref={ref} width={Math.ceil(width*1.5)} height={Math.ceil(height*1.5)} style={{left,top,width,height}}/>
    {item.crest&&<img className="be-crest" src={item.crest} alt="" onError={e=>{e.currentTarget.hidden=true}}/>}
  </div>;
});
