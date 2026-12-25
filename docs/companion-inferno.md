# Companion arcade — Inferno Keep-Up

Implemented from the current Ballers mobile experience on main (base 118ef23).
This feature leaves desktop, the actual Companion hold-and-drag menu, other
Companion actions, Wrapped, match ratings and Clubs untouched.

## Entry and presentation
- Select **Games** from the existing signed-in mobile Companion radial menu.
- The five real navigation rectangles are measured and cloned without scaling;
  they vibrate, lift slightly, and become the segmented arena floor while the
  approved neon graffiti wall is assembled behind them. The Companion's
  boots follow the transformed top edge of the exact starting tile until it
  settles, then he runs along the raised floor to midfield for kickoff.
  Exit reattaches the original Companion to the tile under his feet.
  Touch selection, browser callouts and dragging are suppressed only inside
  the arena; score lists still scroll normally. The previous view
  blurs out. Only the arena is interactive until exit.
- The original appearance (kit, skin, character) is rendered using the existing
  SVG Companion, with side-facing running and physical-contact volley actions.
- After the kickoff and ceiling bounce, the short in-arena prompt pauses the
  ball. Tap to start. Either screen half controls movement: quick taps nudge,
  and holding continues movement. The game title pauses; app backgrounding
  also pauses. No on-screen directional buttons.
- The HUD is hearts, name, and the Space Grotesk timer. Both Night and Club Gold
  use the same approved wall layout, and decorative ambient flames are absent.
  Exiting reverses the arena transition and releases the original dock/actor.

## Rules
Fixed 120 Hz logical arena, capped difficulty, three hearts and one automatic
volley when a descending football crosses the kick zone in reach. A sole-ball
miss costs a heart and safely respawns; losing spare multiballs is free.
Fireball cores, not their glows, collide. A damage or shield hit grants 1.1 s
immunity. Orange runes only trigger on upward football contact.

Warm-up <15 s, traps 15–35 s, faster comets after 35 s, twin cinders after 60 s
with capped hazard count and wide gaps. Warning drops are delayed when the
sole-ball return would coincide with a fireball, and the engine prefers a
reachable safe return angle when hazards are already falling.
Multiball adds up to two spares (max three), shield absorbs one hit, slow time
lasts four active seconds, soft touch widens the kick window for five active
seconds. Effects cannot accumulate indefinitely. Reduced motion preserves the
game rules, while suppressing decorative vibration and elaborate animations.

## Competitive data
- POST /companion-game/start issues a user/workspace-scoped run ID with a
  deterministic community/rules-version seed and game ID. The standard workspace-aware API
  client automatically prefixes custom community IDs.
- POST /companion-game/finish accepts the fixed-step input tape packed at two
  bits/tick. The server replays the exact shared engine; it rejects early,
  incomplete, expired, invalid or cross-account/session claims. Pauses,
  transition and tutorial never add ticks, and the server checks wall time.
  Max run length 20 minutes, allowing a tape under the existing 64 KiB body cap.
- Reusable `game_high_scores` collection: exactly one document per user ID
  and game ID (community-scoped); `score` is the only score field. Atomic
  `$max` replaces a lower previous score, equal/lower scores add no document,
  and future games use distinct game IDs. No run history or names persist.
  GET /companion-game/leaderboard joins existing scoped player names at read
  time and returns only names, verified scores and ranks.
- Reusable `game_run_sessions` collection provides short-lived server-issued
  replay verification and idempotency; TTL expires sessions after 45 minutes.
  The input tape is never saved. All ranked runs in a community use the same
  rules-version seed for all-time competitive fairness.
- The configured platform admin is always in practice mode. The start API
  issues no ranked ID or verification session, finish rejects any score
  submission, and the shared score writer checks the authoritative account
  email for all future games. Leaderboards exclude any legacy admin score
  before ranking and limiting results; the admin's next game access removes
  their old game records in that workspace without affecting other players.
  Community managers who are not the platform admin can still compete.
- If a ranked start is unavailable, the game explicitly offers unranked practice.
  Failed score submissions can be retried without restarting the run.
- Deterministic validation prevents forged/incomplete score submissions;
  it is not a guarantee against a player using automated valid inputs.

No environment keys, migrations, production seeds or client-side scores are
required. Standard workspace model scoping and community retention apply.

## Tests
`tests/companion-game.test.js` covers deterministic replay, time validation,
input tape, touch controls, hazards, bonuses and scoring limits.
`tests/companion-game-api.test.js` exercises real workspace authorization and
persistence with the existing local MongoDB test replica.
`tests/communities-browser/mobile-companion.spec.js` exercises the existing
hold-to-select path, same-sized dock tiles, tutorial, pause and return flow.

For a database-independent smoke test using the genuine Companion/dock and
the shared server replay function, run `npm run test:inferno-ui`
(after installing the Playwright Chromium browser). The fixture intercepts
HTTP calls locally; it is not production authentication or storage validation.
Run the DB-backed API test and community mobile suites with the standard test
replica before merging or deploying. Do not point tests at the production DB.

### Local verification (2026-12-25)
- Lint, production build, bundle budget and the 328 non-database tests passed.
- Both mobile arcade fixture workflows passed separately in a real headless
  browser: the original long-press/drag entry, exact-sized tile lift, tap
  movement, pause, replay-verified score, return, and Gold/offline practice.
- The database-backed suite and actual community/Companion/Wrapped browser
  suite could not start: the cloud sandbox's MongoDB 8.2.6 binary aborts before
  startup; a local 7.0 compatibility attempt was also denied at initialization.
  Run the real database and community tests in a compatible local/CI environment
  before a main merge. No production database or deployment was touched.
