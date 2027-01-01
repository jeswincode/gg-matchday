# Ballers Earth — Riverfront playable review

The existing Home parcel still requires server confirmation. The API requires communities to be enabled, current workspace access and either a UID in BALLERS_EARTH_REVIEWERS or BALLERS_EARTH=live after the gift boundary. Leave both Earth variables unset outside a deliberate review or launch. No public launch date is set.

## Local play

Use Node 24 with the locked dependencies, Playwright Chromium and MongoDB Memory Server. Run this from the worktree root.

    node node_modules/playwright/cli.js test --config=scripts/earth-review/playwright.config.js --project=chromium-desktop --workers=1

Substitute chromium-mobile for touch emulation. The isolated fixture servers use loopback ports 4173 and 5000. The preview opens an editor fixture on the founding workspace, substitutes the Home gift clock only in this browser and checks access through the local API. Close the window to end the review. EARTH_REVIEW_SMOKE=1 runs a headless entry and exit check.

Select GG Matchday on Earth and then in Crown Bay, or use the home shortcut. Tap the HQ steps, wait for Enter and press it or E. Leave to return to the steps. Select the stadium to walk around the east wing and behind HQ. A dot locates your Companion when a foreground surface covers it. Exit the stadium and pan right to the river. Tap the far end of the stone bridge under the arcade. Arrow keys, WASD and a touch joystick are available. Drag to pan, pinch or use zoom buttons to adjust scale. Movement resumes camera follow.

## Art and controls

The Blender 4.5.9 scene has a locked camera. Its 56 visible meshes use projected artwork and baked lighting. Camera rotation or moving buildings would require painting hidden surfaces. Both themes retain the approved art. The HUD follows Ballers theme tokens and signs follow the workspace. Synthetic clubs have test names in captures.

    blender -b art/riverfront/Riverfront.blend --python-exit-code 1 --python scripts/export-riverfront.py

The exporter writes the 1672 × 941 lossless color pass and red-channel mesh IDs under public/earth/riverfront plus the ID manifest under src/features/earth. Keep pass indices stable. The client decodes once, cuts foreground surfaces and orders them against each avatar’s feet. No runtime Blender or WebGL dependency. The server and client use the same collision spans and door anchors in shared/riverfront.js. The central block is walkable, including the arched deck. Interiors, extra streets and atlas views retain earlier art.

## Access and retention

Same-zone SSE snapshots contain ephemeral identifiers, names, saved Companion looks and current state. Membership is rechecked during streaming. The API validates movement using the shared path search. A linked current roster entry is required for shared clubhouse access. The server resolves the owner’s room without accepting a target account or granting a role override. Workspace switches remount the session. No World operation writes sporting results, awards or scores.

The scoped world_room_sessions collection is limited to 64 active seats per community. A 24-second expiry is enforced on reads with TTL and retention cleanup. There is no trajectory history. The scoped world_club_plots registry stores a unique plot per club ID independent of presence. The first two plots are in the approved frame. Further pairs use additional streets. The registry retains archived addresses and is covered by workspace purge. Review these collections and deployment settings before enabling production.

## Verification

    node node_modules/playwright/cli.js test --config=playwright.communities.config.js earth.spec.js community-world-gift.spec.js --workers=1

Set EARTH_WALK to a capture directory and use --trace off for full viewport video. EARTH_CAPTURE enables stills during facility tests. EARTH_CHROMIUM selects an alternate executable. Use only disposable accounts and loopback servers with old browsers. Compatibility was checked with Chromium 106.0.5249.30 on Windows in mobile emulation. Physical Android 6, iOS, proxy timeouts, device memory, sustained frame rates and cloud release readiness remain unverified.
