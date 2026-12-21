# Ballers mobile verification

The reference is main at `8a8474f`. See [the inventory](mobile-product-coverage.md) for roles, access, page and sheet choices, data dependencies and excluded features.

## Performance

Medians of three local runs in milliseconds. The phone profile used Chromium, Pixel 7 touch emulation at 390 CSS pixels, 3× CPU slowdown, reduced motion and the same Vite server configuration. The test added 110 ms to each API request except the overview, which had a 1,100 ms delay. Each cold trial used a fresh context. Warm return reused the signed-in context and navigated back to the same community URL. Playwright routing disables the browser HTTP cache, so this does not measure warm disk caching. This is a development measurement with seeded responses, including an isolated local API, not a production latency estimate.

| Journey and end condition | Before | After | Three after samples |
| --- | ---: | ---: | --- |
| Navigation to first visible View match | 2237 | 2208 | 2137, 2255, 2208 |
| Cold Home ready with launch gone | 2362 | 2336 | 2293, 2443, 2336 |
| Warm return to ready Home | 2036 | 1933 | 2200, 1933, 1803 |
| Home to final score on report | 683 | 500 | 316, 500, 578 |
| Dock to Rankings search | 367 | 380 | 389, 380, 344 |
| Dock to You actions | 546 | 228 | 228, 325, 220 |
| Messages to first visible message text | 1026 | 417 | 417, 898, 375 |
| List to open chat with composer | — | 160 | 175, 160, 156 |
| Community picker selection to Home | 705 | 718 | 718, 991, 621 |

The old launcher opened chat directly. The new Messages measure ends at the preview. In the new two-step path, the paired totals to the conversation were 592, 1058 and 531 ms. Opening the thread reused the same mounted feed. The picker measurement uses re-entry into the seeded founding community. Separate browser fixtures cover membership isolation. Playwright actionability and locator polling contribute to these intervals. Small movements on cold entry, Rankings and picker handoff are within the observed variation.

## Network observations

- In the final 390 px cold trace the membership request started at 1176 ms, directory at 1311 ms, and match data at 1652 ms. The score was visible by 2208 ms, ahead of the delayed overview. The 1.1 s delay was injected on a secondary endpoint. Real hosting wake-up, device radio latency and live sync under load were not benchmarked.
- The membership read synchronizes access before directory lookup. Those requests remain ordered. The verified phone workspace no longer mounts the journal's season query while waiting for the local role. Expanding stats or opening a season loads it on demand.
- Messages no longer issues its own account lookup. Confirmed roles are supplied by the active workspace. Drafts and positions stay in memory for that account, role and workspace. Message and announcement responses no longer use the 15-second response cache. An announcement read still calls the existing read-all action. No new notification kind or private message channel was introduced.
- Idle work is limited to likely next views and skipped when data saving is requested. Rendering an already downloaded page directly removes the first lazy fallback for the pass, inbox and report. The startup retry and desktop launch logic are unchanged.

## Scope of evidence

The main screenshot set covers Home, report, Rankings, You, Messages and Notifications in both themes at 320, 390 and 430 px, plus the new thread and ticket states. The old Messages capture is also the old thread. The recording uses touch input at 390 px with motion enabled. Automated cases additionally cover permission gates, captain and organizer workflows, validation, failed send and retry, direct reload, Back, keyboard focus, voting, calendar, club formation and renewal. Screenshots and messaging, voting and contract writes use isolated fixtures. No real community was used for transactions.

Physical keyboard resizing, OS-level Back in an installed PWA and motion feel on real iOS and Android phones remain device checks. The app has one authorized group chat. Notifications are official text announcements and do not carry typed match or club IDs. Only explicit same-origin, same-community route links can be opened. Plain text stays readable without an invented destination.
