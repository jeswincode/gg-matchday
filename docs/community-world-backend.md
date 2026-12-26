# Community World room backend

The APIs use the existing authenticated Matchday base (`/api` for admitted founding users, `/api/workspaces/:workspaceId` for admitted custom-community members). All room and clubhouse endpoints enforce the shared January 1 release timestamp and communities feature flag on the server. The appearance API is unchanged. No permanent World history, chat, score or profile data is collected.

## Client contract

All paths below are relative to the authenticated Matchday base, and require the usual authorization header (including the stream). Responses containing a snapshot use:

```
{ self: Player, selfId: string, players: Player[], serverNow: number }
Player = { id, name, look, x, y, facing, zone, action, target, event, revision, updatedAt }
event = null | { id, revision, type, target, at }
```

`players` includes self, contains only the current room, and excludes raw user/profile IDs and private identifiers. `id` is an ephemeral random session UUID, not an account identifier. Coordinates are normalized to the map, `look` is the account's actual saved Companion appearance. All times are epoch milliseconds. A movement increments revision, while a gesture has an independent unique event ID and remains visible for 3.5 seconds.

- `POST /world/room` — join or resume a single avatar for the authorized account, snapshot (201).
- `GET /world/room/:id` — read owned snapshot (200), or join again if 404.
- `GET /world/room/:id/stream` — authenticated SSE with initial and changed `event: snapshot` frames; comments keep sockets alive. Fetch-based SSE reader can supply authorization, unlike native EventSource. Reopen on close; rejoin on 404. Stop stream on route exit/suspension.
- `POST /world/room/:id/action` — body `{ action:'move', x, y, facing? }`, `{ action:'wave', target?:sessionId }`, `{ action:'celebrate'|'kick'|'sit'|'stand' }`, `{ action:'enterDistrict', page?:number }`, `{ action:'leaveDistrict' }`, `{ action:'enterClubhouse', clubId }`, `{ action:'leaveClubhouse' }`. Snapshot response. A wave target must be present in the same authorized zone. Use 300–500 ms movement cadence, at most one in-flight request, no client-side teleport, retry/coalesce latest destination after 409/429. Movement rate and normalized displacement bounds are server enforced; visual navigation paths and obstacle routing are client-presentational.
- `DELETE /world/room/:id` — explicit leave (204).
- `GET /world/clubhouses` — `{ clubs:[{id,name,logoUrl,canEnter}] }`, real approved same-community Clubs sorted by name then ID. Four lots per district block; `district` is page zero, `district:N` subsequent pages. Only current linked Club roster members can enter `club:<clubId>`; no administrator or manager bypass. Private zone presence is limited to members. Leaving returns to the previous public district block (or current clubhouse's block if entered from main world). A removed or archived Club or revoked member is moved out on the next snapshot. Links should be rendered through the existing logo display policy.

## Operation and verification

Mongo room documents use the existing physical workspace namespace so data cleanup respects community retention. They expire after 40 seconds without activity or authorized stream renewal, plus retention fallback. Unique owner and seat indexes cap a community at 64 simultaneous avatars consistently across API instances. SSE rechecks community admission every five seconds, renews a live session every 12 seconds, and uses a shared 450 ms polling hub per community (not per avatar, and no persistent history). Same-process actions wake the hub immediately. Changes propagate across API instances via shared Mongo, not process-local state alone. Streams have a 45 minute maximum lifetime and a process-level cap. A transport read failure closes the connection; clients reconnect rather than showing stale fabricated presence.

`tests/community-world-rooms.test.js` covers movement bounds, event identity, serialized privacy, zone isolation and district pagination. `tests/community-world-api.test.js` covers the real Express/Mongo gate, founding and custom authorization, concurrent session dedup, cross-community isolation, SSE movement/wave, real rosters, private room privacy, revocation and expiry in a disposable isolated test database. Run both with `node --test tests/community-world-*.test.js`. Validate the actual deployed authenticated stream behind the hosting proxy and test two real accounts/devices in a non-production preview before a public release. Local visual obstacle validation is not a trust boundary for competitive games; if future activities award anything, validate their state server-side separately.
