import { regionAnchors } from "./earthGeography.js";
import { earthRegionSites } from "./earthRegionSites.js";

export const EARTH_REGIONS = 64;
export const TERRITORIES_PER_REGION = 64;
export const EARTH_CAPACITY = EARTH_REGIONS * TERRITORIES_PER_REGION;
export const FOUNDING_SLOT = 0;
export const EARTH_MIN_MEMBERS = 2;
export const EARTH_GENERATION_VERSION = 1;

const terrainNames = {
  river: "Riverfront", coast: "Coastal", hills: "Highlands", forest: "Woodland", plains: "Metropolitan",
};
const prefixes = ["Crown", "Silver", "North", "Sunset", "Willow", "East", "Golden", "West"];
const suffixes = ["Bay", "Vale", "Reach", "Harbour", "Ridge", "Grove", "March", "Fields"];
export function earthRegion(index) {
  if (!Number.isInteger(index) || index < 0 || index >= EARTH_REGIONS) return null;
  return {
    index, ...regionAnchors[index],
    name: index === 0 ? "Crown Bay" : prefixes[index % 8] + " " + suffixes[Math.floor(index / 8)],
  };
}
export function earthSlot(slot) {
  if (!Number.isInteger(slot) || slot < 0 || slot >= EARTH_CAPACITY) return null;
  const region = Math.floor(slot / TERRITORIES_PER_REGION);
  const local = slot % TERRITORIES_PER_REGION;
  const artTerrain = region === 0 ? "crown" : regionAnchors[region].terrain;
  const anchor = earthRegionSites[artTerrain][local];
  const biome = anchor.terrain;
  return {
    slot, region, local, x: region>0&&region%2===1?100-anchor.x:anchor.x, y: anchor.y, terrain: biome,
    terrainName: terrainNames[biome],
    // No user identifier enters the seed. Stable addresses produce stable scenery.
    seed: Math.imul(slot + 1, 2654435761) >>> 0,
    version: EARTH_GENERATION_VERSION,
  };
}
export const foundingKingdom = Object.freeze({ ...earthSlot(FOUNDING_SLOT), founding: true });
export const allEarthRegions = Object.freeze(Array.from({length: EARTH_REGIONS}, (_, i) => earthRegion(i)));
export function regionSlots(region) {
  if (!earthRegion(region)) return [];
  return Array.from({length:TERRITORIES_PER_REGION}, (_, i) => earthSlot(region * TERRITORIES_PER_REGION + i));
}
