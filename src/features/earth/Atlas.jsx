import { useLayoutEffect, useRef, useState, useEffect, useMemo } from "react";
import { foundingCommunityId } from "../../../shared/foundingCommunity";
import { allEarthRegions, earthRegion, regionSlots, FOUNDING_SLOT } from "../../../shared/earthTerritories";
import { matchdayApiBase } from "../../lib/api";
import BallersIcon from "../ballers/BallersIcon";
import { loadKit, sprite } from "./sprites";
import { tree, lamppost } from "./scenery";
import { worldRequest } from "./worldTransport";

const motifs = {
  river: ["stadium","hq","lounge","hall","north","south"],
  coast: ["stadium","lounge","north","hq","arena","south"],
  hills: ["hall","stadium","hq","south","north","training"],
  forest: ["hq","stadium","north","training","lounge","south"],
  plains: ["stadium","hall","arena","hq","north","south"],
};
function settlement(c, kit, x, y, terrain, size, gold, seed=0) {
  c.save();
  c.translate(x,y);
  c.scale(size,size);
  const variant=motifs[terrain]||motifs.plains;
  c.fillStyle="#1a1b2e44";
  c.beginPath();c.ellipse(0,5,98,32,0,0,Math.PI*2);c.fill();
  c.fillStyle=terrain==="hills"?"#867d6b":terrain==="coast"?"#b39b76":"#7b8050";
  c.beginPath();c.ellipse(0,0,93,30,0,0,Math.PI*2);c.fill();
  const shift=seed%2?1:-1;
  for(let i=0;i<10;i++){
    const a=i/10*Math.PI*2;
    tree(c,Math.cos(a)*83,Math.sin(a)*23-4,11+(i%3)*4,i%5);
  }
  // Back row first, and distinct motifs/layouts by terrain.
  const points=[[-42,-11,95],[34,-10,68],[-63,8,55],[4,12,62],[59,11,55],[28,26,48]];
  points.forEach(([u,v,w],i)=>sprite(c,kit,variant[i],u*shift,v,"",w,gold));
  sprite(c,kit,"fountain",0,31,"",24,gold);
  lamppost(c,-33,30,.5,gold,true);
  if(terrain==="river"||terrain==="coast")sprite(c,kit,"bridge",48*shift,30,"",61);
  c.restore();
}
function Land({ regional, markers, gold, preview, newSlot }) {
  const ref=useRef();
  useLayoutEffect(()=>{
    const canvas=ref.current;
    const c=canvas.getContext("2d");
    let active=true, frame;
    c.clearRect(0,0,canvas.width,canvas.height);
    loadKit(gold).then(kit=>{
      if(!active)return;
      const animate=regional&&newSlot!==null&&markers.some(t=>t.slot===newSlot)&&!matchMedia("(prefers-reduced-motion: reduce)").matches;
      const start=performance.now();
      function paint(now){
        if(!active)return;
        c.clearRect(0,0,canvas.width,canvas.height);
        const progress=animate?Math.min(1,(now-start)/650):1;
        for(const t of markers){
          const size=regional?(markers.length===1?.95:.56):(markers.length===1?1.05:.64);
          const scale=t.slot===newSlot?size*(.08+.92*(1-(1-progress)**3)):size;
          settlement(c,kit,t.x*canvas.width/100,t.y*canvas.height/100,t.terrain,scale,gold,t.seed||t.slot||t.index);
        }
        if(preview){
          c.globalAlpha=.58;
          settlement(c,kit,preview.x*canvas.width/100,preview.y*canvas.height/100,preview.terrain,.75,gold,preview.seed);
          c.globalAlpha=1;
        }
        if(progress<1)frame=requestAnimationFrame(paint);
      }
      paint(start);
    });
    return()=>{active=false;cancelAnimationFrame(frame);};
  },[regional,markers,gold,preview,newSlot]);
  return <canvas ref={ref} width={1672} height={941} aria-hidden="true"/>;
}
function nearest(list,x,y,maxDistance=9) {
  return list.map(t=>({...t,dist:Math.hypot((t.x-x)*1.77,t.y-y)}))
    .filter(t=>t.dist<=maxDistance).sort((a,b)=>a.dist-b.dist)[0]||null;
}
const currentCommunity=brand=>brand.founding?foundingCommunityId:new URLSearchParams(location.search).get("community");
export default function Atlas({brand,gold,regional,setRegional,enter}){
  const current=currentCommunity(brand);
  const [data,setData]=useState(null);
  const [status,setStatus]=useState("");
  const [region,setRegion]=useState(null);
  const [pending,setPending]=useState(false);
  const [founding,setFounding]=useState(false);
  const [selected,setSelected]=useState(null);
  const [reload,setReload]=useState(0);
  const [zoom,setZoom]=useState(null);
  const [newSlot,setNewSlot]=useState(null);
  const [pan,setPan]=useState({x:0,y:0});
  const pointer=useRef(null);
  const didDrag=useRef(false);
  const timer=useRef();
  const home=data?.home;
  const effectiveRegion=region??home?.region??0;
  const activeRegion=earthRegion(effectiveRegion);
  const base=matchdayApiBase();
  useEffect(()=>{
    const controller=new AbortController();
    const path="atlas"+(regional?"?region="+effectiveRegion:"");
    worldRequest(base,path,{signal:controller.signal}).then(payload=>{
      if(controller.signal.aborted)return;
      setData({...payload,loadedRegion:regional?effectiveRegion:null});
      setStatus("");
    }).catch(error=>{
      if(!controller.signal.aborted){setStatus(error.message||"Atlas unavailable");}
    });
    return()=>controller.abort();
  },[base,regional,effectiveRegion,reload]);
  useEffect(()=>()=>clearTimeout(timer.current),[]);
  const markers=useMemo(()=>{
    if(!data)return [];
    if(regional){
      if(data.loadedRegion!==effectiveRegion)return [];
      return data.kingdoms;
    }
    return data.regions.map(r=>({...r,name:r.index===home?.region&&r.count===1?home.name:r.name,region:r.index}));
  },[data,regional,effectiveRegion,home]);
  const occupied=useMemo(()=>new Set([...markers.map(t=>t.slot),...(data?.reservedSlots||[])]),[markers,data?.reservedSlots]);
  const vacant=useMemo(()=>regional&&data?.loadedRegion===effectiveRegion?regionSlots(effectiveRegion).filter(t=>t.slot!==FOUNDING_SLOT&&!occupied.has(t.slot)):[],[regional,data?.loadedRegion,effectiveRegion,occupied]);
  const focus=selected||markers.find(t=>t.id===current)||markers[0]||{x:50,y:50};
  function pointerDown(e){
    if(!regional||e.button!==0||e.target.closest("button"))return;
    const box=e.currentTarget.getBoundingClientRect();
    didDrag.current=false;pointer.current={id:e.pointerId,x:e.clientX,y:e.clientY,pan,minX:Math.min(0,innerWidth-box.right),maxX:Math.max(0,-box.left),minY:Math.min(0,innerHeight-box.bottom),maxY:Math.max(0,-box.top)};
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function pointerMove(e){
    const drag=pointer.current;if(!drag||drag.id!==e.pointerId)return;
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
    if(Math.hypot(dx,dy)>7)didDrag.current=true;
    if(didDrag.current)setPan({x:drag.pan.x+Math.max(drag.minX,Math.min(dx,drag.maxX)),y:drag.pan.y+Math.max(drag.minY,Math.min(dy,drag.maxY))});
  }
  function pointerEnd(){pointer.current=null;}
  function chooseSite(site){setSelected(site);setPan({x:0,y:0});}
  function select(t){
    if(zoom||pending)return;
    if(!regional){
      setZoom(t);
      timer.current=setTimeout(()=>{
        setZoom(null);chooseSite(null);setRegion(t.region??t.index);setRegional(true);
      },matchMedia("(prefers-reduced-motion: reduce)").matches?0:400);
    }else if(t.accessible){
      if(t.id===current){enter();return;}
      const url=new URL(location.href);
      const params=new URLSearchParams({community:t.id,tab:"home",earth:"1"});
      for(const [k,v]of url.searchParams)if(k.startsWith("e2e"))params.set(k,v);
      url.search=params;url.hash="";location.assign(url);
    }else setStatus("Private kingdom · Community membership required");
  }
  function chooseMap(e){
    if(didDrag.current){didDrag.current=false;return;}
    if(!founding||!data?.canFound||e.target.closest("button"))return;
    const box=e.currentTarget.getBoundingClientRect();
    const x=(e.clientX-box.left)/box.width*100,y=(e.clientY-box.top)/box.height*100;
    if(regional){
      const site=nearest(vacant,x,y,8);
      if(site){chooseSite(site);setStatus("");}
      else setStatus("Choose an unoccupied land clearing.");
    }else{
      const site=nearest(allEarthRegions,x,y,9);
      if(site)select(site);
      else setStatus("Choose a region on land.");
    }
  }
  async function claim(){
    if(!selected||pending||!data?.canFound)return;
    setPending(true);setStatus("");
    try{
      const placed=await worldRequest(base,"kingdom",{method:"POST",body:{slot:selected.slot}});
      setNewSlot(placed.slot);
      chooseSite(null);setFounding(false);
      setReload(n=>n+1);
    }catch(error){setStatus(error.message);chooseSite(null);setReload(n=>n+1);}
    finally{setPending(false);}
  }
  const beginning=founding&&data?.canFound;
  return <div className="be-atlas be-atlas-v2" data-regional={regional} data-founding={beginning}>
    <div className="be-globe" key={String(regional)} data-zoom={!!zoom}
      style={{"--focus-x":focus.x+"%","--focus-y":focus.y+"%","--pan-x":pan.x+"px","--pan-y":pan.y+"px",transformOrigin:(zoom||focus).x+"% "+(zoom||focus).y+"%"}}
      onClick={chooseMap} onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={pointerEnd} onPointerCancel={pointerEnd}>
      <img src={regional?"/earth/atlas/crown-bay.webp":"/earth/atlas/nature.webp"} alt={regional?activeRegion.name+" natural landscape":"Ballers Earth planet"}/>
      <Land regional={regional} markers={markers} gold={gold} newSlot={newSlot} preview={beginning&&regional?selected:null}/>
      {markers.filter(t=>!regional||t.accessible).map(t=><button key={t.slot??t.region} className="be-kingdom-marker"
        style={{left:t.x+"%",top:t.y+"%"}} onClick={()=>select(t)}>
        <span><BallersIcon name="football"/>{t.name}{!regional&&t.count>1?" · "+t.count:""}<BallersIcon name="right"/></span>
      </button>)}
      {beginning&&regional&&selected&&<i className="be-claim-ring" style={{left:selected.x+"%",top:selected.y+"%"}} aria-hidden="true"/>}
    </div>
    <header>{regional?<><small>BALLERS EARTH</small><h1>{activeRegion.name}</h1></>:<><BallersIcon name="football"/><h1>Ballers<br/><strong>Earth</strong></h1></>}</header>
    <footer className="be-atlas-controls">
      {status&&<small role="status">{status}</small>}
      {!data&&!status&&<small role="status">Loading Earth…</small>}
      {!data&&status&&<button onClick={()=>setReload(n=>n+1)}>Retry</button>}
      {home&&!regional&&<button onClick={enter}><BallersIcon name="home"/>{brand.name}<BallersIcon name="right"/></button>}
      {data&&!home&&!data.eligible&&<p className="be-atlas-note">Invite at least {data.minimumMembers} community members to found your kingdom.</p>}
      {data&&!home&&data.eligible&&!data.canFound&&<p className="be-atlas-note">Your community owner or admin can found your kingdom.</p>}
      {data?.canFound&&!beginning&&<button className="be-primary" onClick={()=>{setFounding(true);chooseSite(null);}}>Found your kingdom</button>}
      {beginning&&!regional&&<p className="be-atlas-note">Choose a region on Earth.</p>}
      {beginning&&regional&&<p className="be-atlas-note">Tap a natural clearing to preview your kingdom.</p>}
      {!regional&&(beginning||markers.length>1)&&<select aria-label="Choose region" value="" onChange={e=>select(earthRegion(Number(e.target.value)))}>
        <option value="" disabled>Choose region</option>
        {(beginning?allEarthRegions:markers).map(t=><option key={t.index} value={t.index}>{t.name}</option>)}
      </select>}
      {regional&&beginning&&<select aria-label="Choose available territory" value={selected?.slot??""} onChange={e=>chooseSite(vacant.find(t=>t.slot===Number(e.target.value))||null)}>
        <option value="" disabled>{vacant.length?"Choose available land":"No land available"}</option>
        {vacant.map(t=><option key={t.slot} value={t.slot}>{t.terrainName} · {String(t.local+1).padStart(2,"0")}</option>)}
      </select>}
      {selected&&beginning&&regional&&<button className="be-primary" disabled={pending} onClick={claim}>{pending?"Founding…":"Found "+selected.terrainName+" kingdom"}</button>}
      {beginning&&<button disabled={pending} onClick={()=>{setFounding(false);chooseSite(null);}}>Cancel</button>}
      {regional&&!beginning&&markers.filter(t=>t.accessible).length>1&&<select aria-label="Choose territory" value="" onChange={e=>select(markers.find(t=>t.slot===Number(e.target.value)))}>
        <option value="" disabled>Your kingdoms</option>
        {markers.filter(t=>t.accessible).map(t=><option key={t.slot} value={t.slot}>{t.name}</option>)}
      </select>}
      {regional&&!beginning&&home&&home.region===effectiveRegion&&<button onClick={enter}><BallersIcon name="home"/>{brand.name}<BallersIcon name="right"/></button>}
    </footer>
  </div>;
}
