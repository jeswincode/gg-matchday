import { KINGDOM_PPM, KINGDOM_TILE_Y, kingdomPoint } from "../../../shared/generatedKingdom";
import { paintAsset, ART_SCALE } from "./kingdomArt";
import { boat } from "./scenery";

// Reuse the original Blender materials, projected at their authored scale.
// This floor and every prop use the same orthographic coordinates as movement.
function pattern(c,kit,name){
  const asset=kit.assets[name];const [sx,sy]=asset.rect,[ox,oy]=asset.origin;
  const sourceWidth=Math.round(manifestMetres()*4);
  const sourceHeight=Math.round(manifestMetres()*4*Math.sin(25*Math.PI/180));
  const tile=document.createElement("canvas");tile.width=Math.round(4*KINGDOM_PPM);tile.height=Math.round(4*KINGDOM_TILE_Y);
  const t=tile.getContext("2d");
  // The exported road/meadow/water top surfaces are exactly four metres.
  // Crop the planar top only (do not tile the vertical cut edges).
  t.drawImage(kit.color,Math.round(sx+ox-sourceWidth/2),Math.round(sy+oy-sourceHeight/2),sourceWidth,sourceHeight,0,0,tile.width,tile.height);
  return c.createPattern(tile,"repeat");
}
const manifestMetres=()=>KINGDOM_PPM/ART_SCALE;
export function kingdomGround(c,map,kit){
  const meadow=pattern(c,kit,"meadow"),road=pattern(c,kit,"road"),water=pattern(c,kit,"water");
  const width=map.width*KINGDOM_PPM,height=map.height*KINGDOM_TILE_Y;
  // A natural backdrop from the matching terrain pack, never a painted city.
  c.fillStyle="#25392f";c.fillRect(-250,-340,width+500,height+650);
  const skyCrop=410;
  c.drawImage(kit.base,0,0,kit.base.width,skyCrop,-250,-280,width+500,330);
  c.drawImage(kit.cover,0,0,kit.cover.width,skyCrop,-250,-280,width+500,330);
  c.fillStyle=meadow;c.fillRect(-250,0,width+500,height+400);
  for(let y=0;y<map.height;y++)for(let x=0;x<map.width;x++){
    const surface=map.surface(x,y), [u,v]=kingdomPoint(x-.5,y-.5);
    c.fillStyle=surface==="water"||surface==="deck"?water:surface==="paving"?road:surface==="rock"?"#827484":meadow;
    c.fillRect(u,v,KINGDOM_PPM+.3,KINGDOM_TILE_Y+.3);
    if(surface==="paving"){
      c.fillStyle="#d0b59a77";
      if(x>0&&map.surface(x-1,y)==="grass")c.fillRect(u,v,1.4,KINGDOM_TILE_Y);
      if(y>0&&map.surface(x,y-1)==="grass")c.fillRect(u,v,KINGDOM_PPM,1.4);
    }
    if(surface==="rock"){
      c.fillStyle="#a0949c55";c.fillRect(u+2,v+1,KINGDOM_PPM-4,1.5);
    }
  }
  // The urban area ends at the real shoreline. Quay modules shade the edge
  // while the server's water tiles remain impassable.
  if(map.terrain==="river"||map.terrain==="coast"){
    c.fillStyle=water;
    c.fillRect(-250,45*KINGDOM_TILE_Y,width+500,350);
    c.fillRect(-250,map.shoreLine(0)*KINGDOM_TILE_Y,250,60);
    c.fillRect(width,map.shoreLine(map.width-1)*KINGDOM_TILE_Y,250,60);
    boat(c,width*.38,44*KINGDOM_TILE_Y+38,.75);
    boat(c,width*.71,44*KINGDOM_TILE_Y+65,.66);
    for(let x=2;x<map.width-1;x+=4){
      const [u,v]=kingdomPoint(x,map.shoreLine(x)-.5);paintAsset(c,kit,"quay",u,v,ART_SCALE);
      // A restrained reflection from the lit streets on the actual water.
      const light=c.createLinearGradient(0,v+10,0,v+65);
      light.addColorStop(0,"#f7b56c44");light.addColorStop(1,"#f7b56c00");
      c.fillStyle=light;
      for(let j=0;j<8;j++)c.fillRect(u+Math.sin(j*2.6+x)*7,v+12+j*6,2+(j%3)*4,1.5);
    }
  }
  // Contact shadows and local warm light bind the independently exported
  // meshes to the ground; never change the authoritative walking grid.
  for(const o of map.objects){
    if(o.kind==="bridge"||o.kind==="club"||!o.origin)continue;
    const [u,v]=kingdomPoint(o.origin.x,o.origin.y);
    const rx=Math.max(6,o.w*KINGDOM_PPM*.43),ry=Math.max(3,o.d*KINGDOM_TILE_Y*.38);
    c.save();c.translate(u,v);c.scale(1,ry/rx);
    c.fillStyle="#251b2930";c.beginPath();c.ellipse(3,3,rx,rx,0,0,Math.PI*2);c.fill();c.restore();
    if(o.kind==="lamp"){
      const glow=c.createRadialGradient(u,v,1,u,v,30);glow.addColorStop(0,"#ffcc8055");glow.addColorStop(1,"#ffcc8000");
      c.save();c.translate(u,v);c.scale(1,.5);c.translate(-u,-v);c.fillStyle=glow;c.fillRect(u-30,v-30,60,60);c.restore();
    }
  }
  const fountain=map.objects.find(o=>o.kind==="fountain");
  if(fountain){
    const [u,v]=kingdomPoint(fountain.origin.x,fountain.origin.y);
    for(let i=0;i<4;i++){
      c.strokeStyle=i%2?"#c3ae92":"#786a62";c.lineWidth=1.6;
      c.beginPath();c.ellipse(u,v,55+i*5,25+i*2.5,0,0,Math.PI*2);c.stroke();
    }
  }
  // Real background assets extend the town beyond the first walkable block.
  // These instances are outside the navigable map; they are not phantom doors.
  const vegetation=map.terrain==="coast"?"palm":map.terrain==="forest"||map.terrain==="hills"?"fir":"broadleaf";
  const backdrop=[];
  for(let i=0;i<26;i++){
    const x=-4+i*3.0+Math.sin(i*7+map.seed%17)*1.4;
    const y=-6+Math.sin(i*2.03)*3;
    backdrop.push({x,y,name:i%4===0?vegetation:"rowhouse",scale:ART_SCALE*(.65+(i%5)*.035)});
  }
  for(let i=0;i<15;i++){
    const x=-3+i*5+Math.sin(i*1.8)*1.5,y=-.8+Math.sin(i*2.7)*1.7;
    backdrop.push({x,y,name:i%3===0?vegetation:"rowhouse-"+(i%2?"east":"west"),scale:ART_SCALE*(.85+(i%3)*.05)});
  }
  for(const item of backdrop.sort((a,b)=>a.y-b.y)){
    const [u,v]=kingdomPoint(item.x,item.y);
    paintAsset(c,kit,item.name,u,v,item.scale);
  }
  for(let j=0;j<9;j++){
    for(const side of [-1,1]){
      const y=j*6+4;if((map.terrain==="river"||map.terrain==="coast")&&y>=map.shoreLine(side<0?0:map.width-1))continue;
      const [u,v]=kingdomPoint((side<0?-2:map.width+2)+Math.sin(j*1.9)*2.1,y);
      paintAsset(c,kit,map.terrain==="coast"?"palm":map.terrain==="forest"||map.terrain==="hills"?"fir":"broadleaf",u,v,ART_SCALE*1.1);
    }
  }
  // Natural land beyond navigable bounds frames inland districts without
  // creating inaccessible fake doors. Keep the actual walkable field intact.
  if(map.terrain!=="river"&&map.terrain!=="coast"){
    for(let i=0;i<29;i++){
      const x=-5+i*2.8+Math.sin(i*1.6),y=map.height+1+i%4;
      const [u,v]=kingdomPoint(x,y);
      paintAsset(c,kit,i%6===0?"bloom":vegetation,u,v,ART_SCALE*(.8+(i%3)*.12));
    }
  }
}
