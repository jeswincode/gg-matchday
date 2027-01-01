import { memo, useLayoutEffect, useRef } from "react";
import BallersIcon from "../ballers/BallersIcon";

// The art is assembled from Blender geometry with an independent numeric
// depth surface. Labels reflect the current authorized roster and data.
export default memo(function InteriorStage({map,kit,items}){
  const ref=useRef(null);
  useLayoutEffect(()=>{
    const c=ref.current.getContext("2d");
    c.clearRect(0,0,kit.width,kit.height);c.drawImage(kit.base,0,0);
  },[kit]);
  return <>
    <canvas ref={ref} data-interior={map.interior} width={kit.width} height={kit.height}
      style={{width:kit.width*kit.scale,height:kit.height*kit.scale,left:kit.left,top:kit.top,imageRendering:"auto"}}/>
    {items.filter(o=>o.earned&&o.displayMount).map((o,i)=><div key={"award-"+i} className="be-interior-trophy" style={{left:o.displayMount[0],top:o.displayMount[1],width:o.displayMount[2],zIndex:900}} aria-hidden="true"><BallersIcon name="trophy"/></div>)}
    {items.filter(o=>o.id&&o.kind!=="exit").map((o,i)=><div key={o.anchor+":"+i} data-prop={o.kind}
      data-locked={!!o.locked} className={"be-interior-label "+(o.earned?"be-interior-earned":"")}
      style={{left:o.marker[0],top:o.marker[1],zIndex:1000}}>
      {o.label}{o.earned?" •":""}
    </div>)}
  </>;
});
