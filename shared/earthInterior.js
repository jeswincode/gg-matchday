import { earthInteriorLayout } from "./earthInteriorLayout.js";

// The Blender coordinate system uses positive Y toward the rear.
export const INTERIOR_CELL = 0.2;
export const INTERIOR_PPM = 32;
export const INTERIOR_PITCH = 25*Math.PI/180;
const C = Math.cos(INTERIOR_PITCH), S = Math.sin(INTERIOR_PITCH);
const clearance = 0.23;
const roomNames={arena:"arcade",hq:"hq",hall:"hall",lounge:"lounge",stadium:"stadium",training:"training"};
const actions={
  hq:[["reception","reception","Reception","reception"],["notices","news","Notices","board"],["board","board","Fixtures","tactics"]],
  hall:[["annual","annual","Annual honours","case"],["case-1.0","monthly","Monthly honours","case"],["case1.0","records","Career records","case"],["case-1.1","motm","Match awards","case"],["case1.1","archive","Hall of Fame","case"]],
  arcade:[["cabinet-1.0","flick","Flick Football","machine"],["cabinet1.0","inferno","Inferno","machine"],["featured","games","Arcade rules","board"]],
  lounge:[["bar","social","Meet up","cafe"],["booth","sit","Sit","bench"]],
  stadium:[["results","board","Matchday Board","board"],["stands","sit","Sit","bench"]],
  training:[["goal","practice","Ball control","board"],["gear","practice","Practice kit","board"]],
  clubhouse:[["tactics","roster","Squad board","tactics"],["squad","roster","Kit lockers","lockers"],["case","trophies","Trophies","case"],["seating","sit","Sit","bench"]],
  private:[["desk","personal","My honours","desk"],["shelf","personal","My shelf","case"],["locker","kit","My kit","lockers"],["bed","sit","Sit","bench"]],
};
export const interiorType=zone=>roomNames[zone]||(zone.startsWith("club:")?"clubhouse":zone.startsWith("room:")?"private":null);
const sq=x=>x*x;
function segmentDistance(x,y,a,b){
  const dx=b[0]-a[0],dy=b[1]-a[1],t=Math.max(0,Math.min(1,((x-a[0])*dx+(y-a[1])*dy)/(dx*dx+dy*dy)));
  return Math.hypot(x-a[0]-t*dx,y-a[1]-t*dy);
}
function floorContains(x,y,poly){
  let inside=false;
  for(let i=0,j=poly.length-1;i<poly.length;j=i++){
    const a=poly[i],b=poly[j];
    if(segmentDistance(x,y,a,b)<clearance-1e-6)return false;
    if((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])inside=!inside;
  }
  return inside;
}
function blocked(x,y,rect){
  return sq(Math.max(rect[0]-x,0,x-rect[2]))+sq(Math.max(rect[1]-y,0,y-rect[3]))<sq(clearance-1e-6);
}
export function interiorWorld(map,x,y){
  return [map.originX+x*INTERIOR_CELL,map.originY-y*INTERIOR_CELL];
}
export function interiorPoint(map,x,y,z=0){
  const [wx,wy]=interiorWorld(map,x,y);
  return [wx*INTERIOR_PPM,(-S*wy-C*z)*INTERIOR_PPM];
}
export function interiorTile(map,u,v){
  return {x:Math.round((u/INTERIOR_PPM-map.originX)/INTERIOR_CELL),y:Math.round((map.originY+v/(INTERIOR_PPM*S))/INTERIOR_CELL)};
}
const cache=new Map();
export function interiorMap(zone,rooms,terrain){
  const type=interiorType(zone), kit=earthInteriorLayout[terrain]||earthInteriorLayout.river;
  const layout=kit[type];if(!layout)return null;
  const count=type==="clubhouse"?Math.max(0,Math.min(6,Math.floor(Number(rooms)||0))):0;
  const key=terrain+":"+type+":"+count;
  const saved=cache.get(key);
  if(saved)return {...saved,zone};
  const originX=Math.floor(Math.min(...layout.floor.map(p=>p[0])))-1;
  const originY=Math.ceil(Math.max(...layout.floor.map(p=>p[1])))+1;
  const width=Math.ceil((Math.max(...layout.floor.map(p=>p[0]))-originX)/INTERIOR_CELL)+2;
  const height=Math.ceil((originY-Math.min(...layout.floor.map(p=>p[1])))/INTERIOR_CELL)+2;
  const map={zone,width,height,originX,originY,interior:type,terrain,city:false,field:type==="training"||type==="stadium",count,mounts:layout.mounts};
  const tiles=new Uint8Array(width*height);
  for(let y=1;y<height-1;y++)for(let x=1;x<width-1;x++){
    const [wx,wy]=interiorWorld(map,x,y);
    tiles[y*width+x]=floorContains(wx,wy,layout.floor)&&!layout.blockers.some(b=>blocked(wx,wy,b))?1:0;
  }
  const point=(x,y)=>({x,y});
  function closest(w,d,claimed=new Set()){
    const center=point(Math.round((w-originX)/INTERIOR_CELL),Math.round((originY-d)/INTERIOR_CELL));
    let best=null,bestDistance=Infinity;
    for(let y=Math.max(1,center.y-4);y<=Math.min(height-2,center.y+4);y++)for(let x=Math.max(1,center.x-4);x<=Math.min(width-2,center.x+4);x++){
      const i=y*width+x;
      if(!tiles[i]||claimed.has(i))continue;
      const [wx,wy]=interiorWorld(map,x,y),dist=sq(wx-w)+sq(wy-d);
      if(dist<bestDistance){best=point(x,y);bestDistance=dist;}
    }
    if(!best||bestDistance>0.65**2)throw Error("Unreachable interior anchor "+terrain+"/"+type+" "+w+","+d);
    return best;
  }
  const spawn=closest(layout.spawn[0],layout.spawn[1]+2.6);
  // Exclude any isolated walkable slivers that cannot be reached by the player.
  const reachable=new Uint8Array(tiles.length),queue=[spawn.y*width+spawn.x];reachable[queue[0]]=1;
  for(let i=0;i<queue.length;i++)for(const n of [queue[i]-1,queue[i]+1,queue[i]-width,queue[i]+width]){
    if(tiles[n]&&!reachable[n]){reachable[n]=1;queue.push(n);}
  }
  tiles.set(reachable);
  const used=new Set(), objects=[];
  function add(anchor,id,label,kind){
    const desired=layout.approach[anchor]||(type==="private"&&anchor==="locker"?[2.8,3.4]:null);if(!desired)throw Error("Missing interior anchor: "+anchor);
    const door=closest(...desired,used);used.add(door.y*width+door.x);
    const marker=type==="clubhouse"&&anchor.startsWith("bay")?[desired[0],7.761,1.558]:[desired[0],desired[1]+.55,0.9];
    const binding=type==="hall"?(anchor==="annual"?"annual":kind==="case"?"honour":null):type==="private"&&anchor==="shelf"?"earned-shelf":null;
    const mount=binding?layout.mounts.filter(m=>m.binding===binding).sort((a,b)=>Math.hypot(a.xyz[0]-desired[0],a.xyz[1]-desired[1])-Math.hypot(b.xyz[0]-desired[0],b.xyz[1]-desired[1]))[0]:null;
    const displayMount=mount?[mount.xyz[0]*INTERIOR_PPM,(-S*mount.xyz[1]-C*mount.xyz[2])*INTERIOR_PPM,Math.min(22,mount.size[0]*INTERIOR_PPM)]:null;
    const [mx,my,mz]=marker;
    objects.push({kind,id,label,door,x:door.x,y:door.y,w:1,d:1,marker:[mx*INTERIOR_PPM,(-S*my-C*mz)*INTERIOR_PPM],anchor,displayMount});
  }
  for(const [anchor,id,label,kind] of actions[type])add(anchor,id,label,kind);
  if(type==="clubhouse")for(let i=0;i<count;i++)add("bay"+i,"room:"+i,"Private","door");
  add("exit","exit","Exit","exit");
  const walkable=({x,y})=>Number.isInteger(x)&&Number.isInteger(y)&&x>=0&&x<width&&y>=0&&y<height&&!!tiles[y*width+x];
  const approaches=Object.fromEntries(Object.entries(layout.approach).map(([name,pos])=>[name,closest(...pos)]));
  const result={...map,spawn,objects,walkable,approaches};
  cache.set(key,result);
  return result;
}
