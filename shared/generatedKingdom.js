// Pure, stable layout generator shared by the client and the authoritative
// movement service. Only the server-assigned slot and version select a layout.
// Each terrain has a characteristic plan; the seed varies the blocks and trees.
const size = { stadium: [15, 9], hq: [13, 6], hall: [9, 6], training: [9, 6], lounge: [9, 5], arena: [7, 5] };
const plans = {
  river: ["stadium", "hall", "training", "hq", "lounge", "arena"],
  coast: ["hall", "stadium", "training", "hq", "arena", "lounge"],
  hills: ["training", "stadium", "hall", "arena", "hq", "lounge"],
  forest: ["lounge", "training", "stadium", "hq", "hall", "arena"],
  plains: ["stadium", "hq", "hall", "training", "arena", "lounge"],
};
function random(seed) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
}
export function generatedKingdomMap(zone, kingdom, facilities, page = 0) {
  const width = 55, height = 41;
  const spawn = {x: 26, y: 31};
  const terrain = kingdom.terrain;
  const rnd = random(kingdom.seed + page * 2143);
  const water = (x,y) => terrain === "river" ? y >= 36 : terrain === "coast" ? y >= 35 : false;
  const deck = (x,y) => water(x,y) && (terrain === "river" ? Math.abs(x-12) <= 1 || Math.abs(x-43) <= 1 : false);
  const rock = (x,y) => terrain === "hills" && (y<=3 || (x<4 && y<19) || (x>50 && y<18));
  const objects = [], tiles = new Uint8Array(width*height);
  const inside = (x,y) => x>=1&&y>=1&&x<width-1&&y<height-1;
  for (let y=1;y<height-1;y++) for(let x=1;x<width-1;x++) tiles[y*width+x]=(!water(x,y)||deck(x,y))&&!rock(x,y);
  function add(kind,x,y,w=1,d=1,label="",id="") {
    const door={x,y:y+1};
    for(let j=y-d+1;j<=y;j++) for(let i=x-(w-1)/2;i<=x+(w-1)/2;i++) {
      if(!inside(i,j)||!tiles[j*width+i]) return false;
      // Protect every existing doorway and the spawn from new decoration.
      if((i===spawn.x&&j===spawn.y)||objects.some(o=>o.door.x===i&&o.door.y===j)) return false;
    }
    if(!inside(door.x,door.y)||!tiles[door.y*width+door.x]) return false;
    objects.push({kind,x,y,w,d,label,id,door});
    for(let j=y-d+1;j<=y;j++)for(let i=x-(w-1)/2;i<=x+(w-1)/2;i++)tiles[j*width+i]=0;
    return true;
  }
  if(page===0) {
    const plan = plans[terrain] || plans.plains;
    // The arrangement is terrain-specific; every second seed mirrors the
    // street blocks without ever changing a resident kingdom's generation.
    const xs = kingdom.seed % 2 ? [45,26,9] : [9,26,45];
    plan.forEach((kind,i)=>{
      const [w,d]=size[kind];
      const y=i<3?12:23;
      add(kind, xs[i%3],y,w,d,facilities[kind],kind);
    });
    add("board", 34, 28, 3, 2, "Matchday Board", "board");
  } else {
    add("sign",26,12,5,1,"Return to city","world");
  }
  add("club",9,31,9,5,"Club plot","plot:"+page*2);
  add("club",45,31,9,5,"Club plot","plot:"+(page*2+1));
  add("fountain",26,28,5,3,"Plaza","plaza");
  add("sign",4,33,3,1,"Club district","streets");
  for (const [x,y] of [[17,28],[37,31],[17,17],[36,17]]) add("bench",x,y,3,1,"Sit","sit");
  for(const [x,y] of [[5,15],[14,15],[20,16],[32,16],[39,15],[49,15],[5,25],[14,25],[20,25],[32,25],[39,25],[49,25],[18,33],[34,33]]) add("lamp",x,y);
  // Vegetation occupies only safe spare tiles outside reserved paths.
  for(let i=0;i<(terrain==="forest"?90:terrain==="plains"?18:40);i++){
    const x=2+Math.floor(rnd()*51),y=4+Math.floor(rnd()*29);
    if(x>15&&x<39&&y>14&&y<33)continue;
    if(x%3===0||y%3===0)continue;
    add("tree",x,y);
  }
  const walkable=({x,y})=>Number.isInteger(x)&&Number.isInteger(y)&&inside(x,y)&&!!tiles[y*width+x];
  return {zone,width,height,spawn,objects,walkable,city:true,field:false,generated:true,terrain,seed:kingdom.seed+page*2143,
    surface:(x,y)=>deck(x,y)?"deck":water(x,y)?"water":rock(x,y)?"rock":
      (x>=15&&x<=39&&y>=14&&y<=34)||y===13||y===24||x===9||x===26||x===45?"paving":"grass"};
}
