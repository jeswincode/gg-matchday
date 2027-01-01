import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync,statSync} from "node:fs";
import {mapFor,routeTo,facilities} from "../shared/earthMap.js";
import {interiorPoint,interiorTile,interiorWorld} from "../shared/earthInterior.js";
import {earthInteriorLayout} from "../shared/earthInteriorLayout.js";
import {foundingKingdom} from "../shared/earthTerritories.js";

test("All forty Blender interior layouts have reachable approach points, matching projections and real walkable geometry",()=>{
  for(const terrain of Object.keys(earthInteriorLayout)){
    for(const zone of [...Object.keys(facilities),"club:team","room:private"]){
      const map=mapFor(zone,6,{terrain});
      assert(map.interior);
      assert(map.walkable(map.spawn));
      for(const [name,p] of Object.entries(map.approaches)){
        assert(map.walkable(p),terrain+"/"+zone+"/"+name);
        assert(routeTo(map,map.spawn,p),terrain+"/"+zone+"/"+name);
        assert.deepEqual(interiorTile(map,...interiorPoint(map,p.x,p.y)),p);
      }
      for(const o of map.objects)assert(routeTo(map,map.spawn,o.door),o.id);
      assert(!map.walkable({x:0,y:0}));
      const {floor,blockers}=earthInteriorLayout[terrain][map.interior];
      for(let y=0;y<map.height;y++)for(let x=0;x<map.width;x++){
        if(!map.walkable({x,y}))continue;
        const [wx,wy]=interiorWorld(map,x,y);
        assert(wx>=Math.min(...floor.map(p=>p[0]))&&wx<=Math.max(...floor.map(p=>p[0])));
        assert(wy>=Math.min(...floor.map(p=>p[1]))&&wy<=Math.max(...floor.map(p=>p[1])));
        assert(!blockers.some(b=>wx>=b[0]&&wx<=b[2]&&wy>=b[1]&&wy<=b[3]));
      }
    }
  }
});
test("Clubhouse slots track the real linked roster through six members; all physical thresholds remain private",()=>{
  for(const terrain of Object.keys(earthInteriorLayout))for(let count=0;count<=6;count++){
    const m=mapFor("club:test",count,{terrain});
    const doors=m.objects.filter(o=>o.kind==="door");
    assert.equal(doors.length,count);
    assert.equal(new Set(doors.map(o=>o.door.x+":"+o.door.y)).size,count);
    for(const p of doors){assert(routeTo(m,m.spawn,p.door));assert.equal(m.walkable({x:p.door.x,y:0}),false);}
    for(let y=0;y<m.height;y++)for(let x=0;x<m.width;x++){
      if(m.walkable({x,y}))assert(interiorWorld(m,x,y)[1]<=7.617-.22);
    }
  }
  assert(mapFor("world",0,foundingKingdom).riverfront);
  assert.equal(mapFor("hq",0,foundingKingdom).interior,"hq");
});
test("Every room has matching bounded exported color/depth files; clubhouse fitouts are separate",()=>{
  const manifest=JSON.parse(readFileSync(new URL("../src/features/earth/interiorArtManifest.json",import.meta.url)));
  let count=0;
  for(const [terrain,rooms] of Object.entries(manifest.kits))for(const [key,r] of Object.entries(rooms)){
    assert(r.width<=2048&&r.height<=2048);
    assert(earthInteriorLayout[terrain][key]);count++;
    for(const suffix of [".webp","-depth.png",...(r.fitout?["-fitout.webp","-fitout-depth.png"]:[])]){
      assert(statSync(new URL("../public/earth/interiors/"+r.file+suffix,import.meta.url)).size>0);
    }
  }
  assert.equal(count,40);
});
