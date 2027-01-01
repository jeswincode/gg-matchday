# Ballers Earth — kingdom generation review

This is the engineering and atlas-art review slice on top of Astra's approved Riverfront scene. **Not a public release.** Keep BALLERS_EARTH and BALLERS_EARTH_REVIEWERS unset in production until the full art and gameplay review is approved.

## Membership and territory

- Only authenticated members of an existing non-retiring community can access its atlas. The server distinguishes actual approved membership from pending requests.
- New singleton communities receive no territory, and existing 24-hour solo-community retention is unchanged. After a second approved member joins, an owner/admin can open World, choose a region and an unoccupied site, preview a kingdom, and confirm founding. Ordinary members cannot claim land. There is no automatic claim on signup or on GET.
- The initial planet has 64 regions × 64 stable sites = 4096 addresses, including GG Matchday's exceptional permanent reserved address 0. The **reference-matched natural planet and Crown Bay region artwork contain no baked settlements**, so empty land stays green and a real allocated community appears dynamically.
- An atomic unique partial index on `communities.earthKingdom.slot` prevents overlap. Membership/active community checks and claiming occur within the same transaction; duplicate/double requests return the original kingdom or 409, never relocate a kingdom. The existing retirement transaction hides a retiring kingdom, keeps its address reserved while cleanup runs and releases it when the actual community is deleted. No fake account, test city or speculative settlement is created.
- Global atlas shows occupied regions; regional map shows occupied kingdoms. Community IDs/names are returned only for workspaces where the caller is an admitted member. Outsiders can see an occupied settlement, not enter or learn a private community's name or ID. World room APIs enforce both membership and actual kingdom allocation.
- Each address has a persistent, versioned deterministic seed. Terrain determines the base city arrangement (river, coast, hill, forest, plain); the generation seed mirrors blocks and varies natural placements. Every map is generated on client and server from the same inputs; no per-community map assets or AI calls are needed on signup. Terrain-specific paths, water, rock, building footprints and reachable doors share the same collision model. Club plots keep existing address allocation and expansion workflow. Founding terrain and fixed camera Riverfront remain unchanged.
- Expansion: append new region anchors and maintain 64 slots per region, never reorder existing records or repurpose their version. Infrastructure concurrency is independent of the 4096-address capacity. The room's existing per-community seat cap is 64.

## Art workflow and outstanding items

The Earth and Crown Bay region natural layers are derived from the approved reference images by removing all pictured settlements, routes and labels. Runtime markers use the existing modular sprite kit. All other regional backgrounds currently reuse the Crown Bay environment; that is a **review placeholder**, not a geography-complete release. Terrain-specific unique exterior kits, distinct regional art and interior art at the locked reference quality are being produced separately. Integrate them using the same shared terrain layouts, individual ground/door anchors, transparent modular sprites/depth layers, and collision maps. Do not replace functioning world maps with static paintings.

The first review tests 4095 generated (non-founding) layouts and their facility/club district doors. Local full Mongo integration is blocked by execution host CPU-topology/process restrictions, so GitHub CI is required for authoritative transaction/revocation and full browser checks. The gift and Wrapped remain untouched.

## Art kit handoff

Deliver separate source/editable Blender scenes and optimized, transparent exports. For every module, provide terrain, kind, width/depth in world grid units, ground origin, door anchor, camera angle, scale, foreground occlusion data, alpha-safe sprite bounds; use consistent actual architectural materials, not palette swaps. Distinct regional terrain illustrations need stable normalized land anchor coordinates and terrain classification in `shared/earthGeography.js` before a new geography version ships. Keep all existing claimed coordinates immutable.
