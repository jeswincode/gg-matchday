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
    c.fillStyle=water;c.fillRect(-250,43*KINGDOM_TILE_Y,width+500,350);
    boat(c,width*.38,44*KINGDOM_TILE_Y+38,.75);
    boat(c,width*.71,44*KINGDOM_TILE_Y+65,.66);
    for(let x=2;x<map.width-1;x+=4){
      const [u,v]=kingdomPoint(x,42.5);paintAsset(c,kit,"quay",u,v,ART_SCALE);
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
  for(let x=-5;x<map.width+6;x+=5){
    const [u,v]=kingdomPoint(x,.4);
    if((x+5)%10===0)paintAsset(c,kit,map.terrain==="coast"?"palm":map.terrain==="forest"||map.terrain==="hills"?"fir":"broadleaf",u,v,ART_SCALE);
    else paintAsset(c,kit,kit.assets["rowhouse-east"]?"rowhouse-"+(x%2?"east":"west"):"rowhouse",u,v,ART_SCALE*.95);
  }
  for(let j=0;j<9;j++){
    for(const side of [-1,1]){
      const [u,v]=kingdomPoint(side<0?-2:map.width+2,j*6+4);
      paintAsset(c,kit,map.terrain==="coast"?"palm":map.terrain==="forest"||map.terrain==="hills"?"fir":"broadleaf",u,v,ART_SCALE*1.1);
    }
  }
}
