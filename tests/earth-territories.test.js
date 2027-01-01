import { test } from "node:test";
import assert from "node:assert/strict";
import { earthSlot, allEarthRegions, regionSlots, EARTH_CAPACITY, FOUNDING_SLOT, foundingKingdom } from "../shared/earthTerritories.js";
import { mapFor, facilities, routeTo } from "../shared/earthMap.js";

test("4096 distinct addresses are stable and bijective by region", () => {
  assert.equal(EARTH_CAPACITY,4096);assert.equal(allEarthRegions.length,64);
  const all=allEarthRegions.flatMap(r=>regionSlots(r.index));
  assert.equal(all.length,4096);assert.equal(new Set(all.map(x=>x.slot)).size,4096);
  assert.equal(new Set(all.map(x=>x.seed)).size,4096);
  for(const t of all){assert.deepEqual(earthSlot(t.slot),t);assert(t.x>0&&t.x<100);assert(t.y>0&&t.y<100);}
  assert.equal(earthSlot(-1),null);assert.equal(earthSlot(4096),null);assert.equal(earthSlot("1"),null);
  assert.equal(foundingKingdom.slot,FOUNDING_SLOT);
});

test("All 4095 generated kingdoms have reachable facilities, distinct stable plans and no blocked doorway",()=>{
  const terrains=new Set();const distinct=new Set();
  for(let slot=1;slot<4096;slot++){
    const site=earthSlot(slot);terrains.add(site.terrain);
    const map=mapFor("world",0,site);
    assert(map.generated);assert(map.walkable(map.spawn));
    assert.deepEqual(map.objects,mapFor("world",0,site).objects);
    const items=map.objects.filter(o=>o.id);
    for(const id of [...Object.keys(facilities),"plaza","board","streets","plot:0","plot:1"])assert(items.find(o=>o.id===id),"missing "+site.slot+" "+id);
    for(const o of items){assert(!map.walkable(o),o.kind);assert(routeTo(map,map.spawn,o.door),site.slot+" "+o.id);
      if(o.art&&o.origin&&o.id!=="plaza"){assert(Number.isFinite(o.origin.x)&&Number.isFinite(o.origin.y));}}
    if(site.terrain==="river"){assert(routeTo(map,map.spawn,{x:63,y:36}));assert(!map.walkable({x:56,y:33}));assert(map.elevation(56,36)>0.5);}
    distinct.add(JSON.stringify(map.objects));
    const expanded=mapFor("district:2",0,site);
    for(const o of expanded.objects.filter(o=>o.id))assert(routeTo(expanded,expanded.spawn,o.door));
  }
  assert.equal(terrains.size,5);assert(distinct.size>4000);
  assert(mapFor("world",0,foundingKingdom).riverfront,"founding Riverfront is untouched");
});

test("Every generated Blender prop refers to an exported sprite or an explicit UI-only prop", async()=>{
  const {readFileSync,statSync}=await import("node:fs");
  const {kingdomGeometry}=await import("../shared/kingdomGeometry.js");
  const manifest=JSON.parse(readFileSync(new URL("../src/features/earth/kingdomArtManifest.json",import.meta.url)));
  for(const [terrain,kit] of Object.entries(manifest.kits)){
    assert(kit.width<=2048&&kit.height<=2048);
    for(const [name,asset] of Object.entries(kit.assets)){
      const [x,y,w,h]=asset.rect;
      assert(x>=0&&y>=0&&x+w<=kit.width&&y+h<=kit.height);
      assert(kingdomGeometry[terrain][name],terrain+" "+name);
      assert(asset.origin.every(Number.isFinite));
    }
    for(const suffix of [".webp","-depth.png","-base.webp","-cover.webp"]){
      assert(statSync(new URL("../public/earth/kits/"+terrain+suffix,import.meta.url)).size>0);
    }
    const site=Array.from({length:4096},(_,i)=>earthSlot(i)).find(s=>s.slot!==0&&s.terrain===terrain);
    for(const prop of mapFor("world",0,site).objects){
      assert(kit.assets[prop.art]||["board","sign"].includes(prop.kind),terrain+" "+prop.art);
    }
  }
});
