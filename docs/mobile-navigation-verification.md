# Ballers mobile navigation

Baseline `65fd5cb`. Local Chromium with isolated Matchday fixtures. No production account or database writes.

## Reference moments

- At 0:09–0:10 the search pill expands before typing. Player and club search retain their trigger geometry, blur and immediate suggestions. A temporary browser history entry lets Back dismiss search, while choosing a result replaces that entry.
- At 0:30.4–0:30.8 the selected icon settles while content loads. The four standard buttons use a short scale and weight change plus a non-color indicator. The pass button takes the right edge.
- At 1:17.5–1:18.1 Flex enters from the right. The Ballers ticket sends a single light into the identity pass. The live controls stay in place. The picker uses its own selected panel and carries the monogram toward Menu. Access starts on selection. Only the authorization check gates the workspace.

## Local comparison

Chromium touch emulation, 390 × 844 CSS pixels, Floodlights, normal motion, Vite development servers, same seeded member and match data, 110 ms added to each API interception. One warm-up then three repeat selections per build. Measured from click dispatch to the first animation frame where the center of the enabled control passed hit testing outside any inert subtree. Includes application and rendering work, excludes physical input latency.

| Action | Previous measurements (ms) | New measurements (ms) | Median before → after |
| --- | --- | --- | --- |
| Selected panel to Home match action | 860, 996, 808 | 468, 797, 497 | 860 → 497 ms |
| You to Messages | 74, 77, 66 | 87, 70, 60 | 74 → 70 ms |

The first observed API fetch after community selection had medians of 82 and 85 ms. Neither navigation waits for animation completion. The small sample and variable host load make this a regression check only. No real-phone speed claim.

At 1366 × 850 the desktop Home screenshots were byte-identical with reduced motion and the mobile header and dock absent. Mobile checks include both palettes, 320/390/430 px, long community names, a duplicate click, account check failure and retry, picker cancellation, Back, direct You, season and search state, chat and dock gestures. Physical devices, real notches, OS keyboards and assistive technology still need hands-on review.
