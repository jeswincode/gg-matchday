// Authoritative deterministic layouts, aligned to the supplied Blender footprint
// manifest. Grid units are metres; X east, positive game Y toward the camera.
import { kingdomGeometry } from "./kingdomGeometry.js";

const plans = {
  river: ["stadium", "hall", "training", "hq", "lounge", "arena"],
  coast: ["hall", "stadium", "training", "hq", "arena", "lounge"],
  hills: ["training", "stadium", "hall", "arena", "hq", "lounge"],
  forest: ["lounge", "training", "stadium", "hq", "hall", "arena"],
  plains: ["stadium", "hq", "hall", "training", "arena", "lounge"],
};
export const KINGDOM_PPM = 18;
export const KINGDOM_PITCH = 25 * Math.PI / 180;
export const KINGDOM_TILE_Y = KINGDOM_PPM * Math.sin(KINGDOM_PITCH);
export const kingdomPoint = (x, y, z = 0) => [x * KINGDOM_PPM, y * KINGDOM_TILE_Y - z * KINGDOM_PPM * Math.cos(KINGDOM_PITCH)];
export const kingdomTile = (u, v) => ({ x: Math.round(u / KINGDOM_PPM), y: Math.round(v / KINGDOM_TILE_Y) });

function random(seed) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
}
export function generatedKingdomMap(zone, kingdom, facilities, page = 0) {
  const width = 66, height = 49;
  const spawn = { x: 26, y: 31 };
  const terrain = kingdom.terrain;
  const kit = kingdomGeometry[terrain] || kingdomGeometry.plains;
  const rnd = random(kingdom.seed + page * 2143);
  const shore = terrain === "river" || terrain === "coast";
  const bridgeTerrain=terrain==="river"||terrain==="forest";
  // The river version includes an actual east channel and a crossable
  // horizontal bridge. Coastal, hillside, forest and metro have distinct land.
  const shoreLine = x => 43 + Math.round(Math.sin((x+kingdom.seed%13)*.2)*1.2);
  const channelLeft = y => Math.abs(y-36)<4?53:53+Math.round(Math.sin(y*.17)*1.8);
  const channelRight = y => Math.abs(y-36)<4?60:60+Math.round(Math.sin(y*.12+1)*1.4);
  const water = (x, y) => (shore && y >= shoreLine(x)) ||
    (bridgeTerrain && x >= channelLeft(y) && x <= channelRight(y)) ||
    (terrain==="hills" && (x-59)**2/42+(y-40)**2/32<1);
  const deck = (x, y) => bridgeTerrain && x >= 52 && x <= 61 && y >= 35 && y <= 37;
  const rock = (x, y) => terrain === "hills" && (y <= 2 || (x < 4 && y < 19) || (x > 60 && y < 22));
  const objects = [], tiles = new Uint8Array(width * height);
  const inside = (x, y) => x >= 1 && y >= 1 && x < width - 1 && y < height - 1;
  for (let y = 1; y < height - 1; y++) for (let x = 1; x < width - 1; x++) {
    tiles[y * width + x] = ((!water(x, y) || deck(x, y)) && !rock(x, y));
  }
  function add(kind, x, y, label = "", id = "", variant) {
    const art = variant || ({ arena: "arcade", tree: "broadleaf", club: "club-a" }[kind] || kind);
    const spec = kit[art];
    const outline = spec?.footprint || [[-1.5,-.6],[1.5,-.6],[1.5,.6],[-1.5,.6]];
    const minX = Math.min(...outline.map(p => p[0]));
    const maxX = Math.max(...outline.map(p => p[0]));
    const minY = Math.min(...outline.map(p => p[1]));
    const maxY = Math.max(...outline.map(p => p[1]));
    const door = {x, y:y+1};
    // The rendered entrance approaches the exact server tile. A conservative
    // floor rectangle is used for solids; exposed steps are not shortcuts.
    const origin = {x: x - (spec?.entrance?.[0] || 0), y: spec?.entrance ? door.y + spec.entrance[1] : y + minY};
    const left = Math.ceil(origin.x + minX - .05), right = Math.floor(origin.x + maxX + .05);
    const top = Math.ceil(origin.y - maxY - .05), bottom = id ? y : Math.floor(origin.y - minY + .05);
    if (!inside(x, y) || !inside(door.x, door.y) || !tiles[door.y*width+door.x]) return false;
    for(let j=top;j<=bottom;j++)for(let i=left;i<=right;i++){
      if(!inside(i,j)||!tiles[j*width+i])return false;
      if((i===spawn.x&&j===spawn.y)||objects.some(o=>o.id&&o.door.x===i&&o.door.y===j))return false;
    }
    const item={kind,x,y,w:Math.max(1,right-left+1),d:Math.max(1,bottom-top+1),label,id,door,art,origin};
    objects.push(item);
    for(let j=top;j<=bottom;j++)for(let i=left;i<=right;i++)tiles[j*width+i]=0;
    return true;
  }
  const mirror=kingdom.seed%2!==0;
  const xs=mirror?[45,26,9]:[9,26,45];
  if(page===0) {
    const plan=plans[terrain]||plans.plains;
    const stadiumX=xs[plan.indexOf("stadium")];
    // Stagger the second row around the stadium sightline; a tall HQ or
    // arcade cannot visually swallow the entrance even though its tile is reachable.
    const second=stadiumX<15?[19,32,46]:stadiumX>38?[9,22,34]:[8,18,44];
    if(mirror)second.reverse();
    plan.forEach((kind,i)=>{
      const x=i<3?xs[i]:second[i-3];
      const y=i<3?15:24;
      if(!add(kind,x,y,facilities[kind],kind))throw Error("Invalid "+terrain+" facility "+kind);
    });
    add("board",39,28,"Matchday Board","board");
  } else {
    add("sign",26,15,"Return to city","world");
  }
  function house(x,y) {
    const yaw=((x+y+kingdom.seed)%2)?"east":"west";
    return (kit["rowhouse-"+yaw]&&add("rowhouse",x,y,"","","rowhouse-"+yaw))||add("rowhouse",x,y);
  }
  // Stable, reserved landscaped club plots; actual buildings only appear for
  // approved clubs. Both visually different clubhouse assets share the grid.
  add("club",9,39,"Club plot","plot:"+(page*2),"club-a");
  add("club",45,39,"Club plot","plot:"+(page*2+1),"club-b");
  add("fountain",32,32,"Plaza","plaza");
  add("sign",4,35,"Club district","streets");
  for(const [x,y] of [[17,28],[37,32],[17,17],[36,17]])add("bench",x,y,"Sit","sit");
  for(const [x,y] of [[5,18],[14,18],[20,18],[32,18],[39,18],[49,18],[5,27],[14,27],[20,27],[32,27],[39,27],[49,27],[18,33],[34,33]])add("lamp",x,y);
  // Cluster supporting architecture at the sides and rear. These are real
  // closed structures, with no invented facilities or club names.
  for(const yy of [7,12]){
    for(const xx of [5,15,22,35,40,49,58]){
      if((xx+yy+kingdom.seed)%4!==0)house(xx+(kingdom.seed%3)-1,yy);
    }
  }
  for(const yy of [20,30,41]){
    for(const xx of [3,50])house(xx,yy);
  }
  if(!bridgeTerrain)for(const yy of [12,23,34])house(58,yy);
  if(terrain==="plains")for(const [xx,yy]of [[13,28],[21,40],[37,40],[55,17],[58,42]])house(xx,yy);
  // Modular secondary architecture and gardens. Future generated city seeds
  // vary trees and rowhouses while facility anchors and approaches stay valid.
  for(let i=0;i<35;i++){
    const x=3+Math.floor(rnd()*47),y=4+Math.floor(rnd()*36);
    if(x>14&&x<39&&y>17&&y<33)continue;
    if(x%5!==0||y%4!==0)continue;
    house(x,y);
  }
  for(let i=0;i<(terrain==="forest"?120:terrain==="plains"?50:85);i++){
    const x=2+Math.floor(rnd()*60),y=4+Math.floor(rnd()*38);
    if(x>15&&x<39&&y>14&&y<34)continue;
    if(x%3===0||y%3===0)continue;
    const vegetation=terrain==="coast"?(i%4===0?"bloom":"palm"):terrain==="hills"||terrain==="forest"?(i%5===0?"bloom":"fir"):(i%4===0?"bloom":"broadleaf");
    add("tree",x,y,"","",vegetation);
  }
  // Additional planted street edges and small parks, rather than a bare
  // grass grid. Match the terrain kit and keep entrances and spawn clear.
  for(const [x,y] of [[7,25],[14,31],[18,37],[23,42],[36,37],[40,30],[48,32],[49,40],[7,34],[13,20],[40,19],[33,10],[20,10]]){
    const veg=terrain==="coast"?"palm":terrain==="forest"||terrain==="hills"?"fir":"broadleaf";
    add("tree",x,y,"","",(x+y+kingdom.seed)%3===0?"bloom":veg);
  }
  if(!shore){
    for(const y of [43,46])for(const x of [5,13,21,34,42,49,57]){
      if(bridgeTerrain&&x>=49)continue;
      const veg=terrain==="forest"||terrain==="hills"?"fir":"broadleaf";
      add("tree",x+(y%2),y,"","",x%3===0?"bloom":veg);
    }
  }
  if(bridgeTerrain){
    // The source bridge is 10.21m across, with endpoints ±5.1 m. Keep
    // its deck separate from the non-walkable water and foreground rails.
    objects.push({kind:"bridge",x:56,y:37,w:11,d:4,label:"",id:"",door:{x:56,y:36},art:"bridge",origin:{x:56.5,y:36}});
  }
  const deckHeight=(x,y)=>{
    if(!bridgeTerrain||x<51.4||x>61.6||y<34.5||y>37.5)return 0;
    const dist=Math.min(5,Math.abs(x-56.5));
    const heights=[.59,.57,.51,.41,.26,.10];
    const j=Math.floor(dist);
    return heights[j]+(heights[Math.min(5,j+1)]-heights[j])*(dist-j);
  };
  const walkable=({x,y})=>Number.isInteger(x)&&Number.isInteger(y)&&inside(x,y)&&!!tiles[y*width+x];
  // The paving follows actual reachable approaches, not painted paths that
  // end inside collision walls. Merge shortest paths from the civic plaza
  // into coherent walkable streets while retaining natural garden clearings.
  const paved=new Set();
  const cell=(x,y)=>y*width+x;
  const parent=new Int32Array(width*height).fill(-1),start=cell(spawn.x,spawn.y),queue=[start];
  parent[start]=start;
  for(let i=0;i<queue.length;i++){
    const n=queue[i],x=n%width,y=Math.floor(n/width);
    for(const [nx,ny]of [[x,y-1],[x+1,y],[x-1,y],[x,y+1]]){
      const k=cell(nx,ny);
      if(parent[k]!==-1||!walkable({x:nx,y:ny}))continue;
      parent[k]=n;queue.push(k);
    }
  }
  for(const o of objects.filter(o=>o.id&&o.kind!=="lamp"&&o.kind!=="bench")){
    let n=cell(o.door.x,o.door.y);
    if(parent[n]<0)continue;
    for(;;){
      const x=n%width,y=Math.floor(n/width);
      for(const [xx,yy]of [[x,y],[x-1,y],[x+1,y],[x,y-1],[x,y+1]])if(inside(xx,yy)&&!water(xx,yy)&&!rock(xx,yy))paved.add(cell(xx,yy));
      if(n===start)break;n=parent[n];
    }
  }
  return {zone,width,height,spawn,objects,walkable,city:true,field:false,generated:true,terrain,shoreLine,seed:kingdom.seed+page*2143,elevation:deckHeight,
    surface:(x,y)=>deck(x,y)?"deck":water(x,y)?"water":rock(x,y)?"rock":
      ((x>=15&&x<=39&&y>=16&&y<=34)||(y===16&&x>=5&&x<=49)||(y===25&&x>=5&&x<=49)||(y===40&&x>=5&&x<=49)||((x===9||x===26||x===45)&&y>=12&&y<=40)||deck(x-1,y)||deck(x+1,y)||paved.has(cell(x,y)))?"paving":"grass"};
}
