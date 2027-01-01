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
    for(const id of Object.keys(facilities))assert(items.find(o=>o.id===id),"missing "+id);
    for(const o of items){assert(!map.walkable(o),o.kind);assert(routeTo(map,map.spawn,o.door),site.slot+" "+o.id);}
    distinct.add(JSON.stringify(map.objects));
    const expanded=mapFor("district:2",0,site);
    for(const o of expanded.objects.filter(o=>o.id))assert(routeTo(expanded,expanded.spawn,o.door));
  }
  assert.equal(terrains.size,5);assert(distinct.size>4000);
  assert(mapFor("world",0,foundingKingdom).riverfront,"founding Riverfront is untouched");
});
