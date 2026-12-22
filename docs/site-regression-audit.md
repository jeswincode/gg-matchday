# Ballers site regression and source cleanup

Baseline: production main `39e468f` (PR #222). The feature inventory in [mobile product coverage](mobile-product-coverage.md) remains the reference for mobile roles, destinations and edge states. This pass is a regression and dead-code cleanup, not a desktop redesign or a change to authoritative football/economy rules.

## Workflow verification map

The validation workflow runs the complete Node test suite, both desktop and mobile Matchday browser projects (four shards each), both desktop and mobile community browser projects, bundle budget, syntax checks, dependency audit and isolated encrypted MongoDB restore. These exercise isolated fixtures, not production writes.

| Surface | Regression evidence in the repository |
| --- | --- |
| Public entry, sign-in return, invitations, loading/retry, community picker | `entry-destination.test.js`, `ballers-entry.spec.js`, `community.spec.js`, `mobile-community-room.spec.js`, `fullscreen-navigation.spec.js` |
| Home, story stack, latest result/showcase, navigation/Back, both themes | `mobile-home.spec.js`, `mobile-dock-swipes.spec.js`, `matchday-journal.spec.js`, `mobile-foundation.spec.js`, `matchday.spec.js` |
| Results, filters, fixtures, calendar, match detail, recording and editing | `mobile-matches.spec.js`, `match-centre.spec.js`, `matchday.spec.js`, `match-pitch.test.js`, `live-data.spec.js` |
| Rankings, ratings, formations, history, comparisons, awards, votes | `mobile-rankings.spec.js`, `mobile-ranking-features.spec.js`, `mobile-release.spec.js`, `formations.test.js`, `gg-match-rating.test.js`, `gg-v3-rating-parity.test.js`, `statistics.test.js` |
| Clubs directory, detail, actions and contracts, fixtures, admin and existing virtual-credit accounting | `mobile-clubs.spec.js`, `club-lifecycle.spec.js`, `clubs-workflows.spec.js`, `clubs-workspace.spec.js`, `clubs.integration.test.js`, `admin-operations.spec.js` |
| Account/pass, profile changes, settings, messages, notifications, live updates | `mobile-you.spec.js`, `mobile-inbox.spec.js`, `profile-live.spec.js`, `rating-disputes.spec.js`, `live-data.spec.js`, `notifications.test.js` |
| Administrator permissions, queues, health, isolated store and restore | `admin-operations.spec.js`, `health-observability.spec.js`, `community-retention.test.js`, `security-config.test.js`, restore smoke job |
| Companion and desktop compatibility | `companion-world.spec.js`, `companion-physics.test.js`, desktop browser matrix |

## Corrected regressions

- Standalone club ID links now resolve to the club detail instead of the Home tab. Explicit match filters continue to use their Matchday route.
- Authentication return URLs retain the existing case-sensitive club destinations (`myClub`, `playerDesk`, `betHistory`) instead of silently falling back to Overview. Return links still stay on the same authorized origin.
- The mobile community handoff now targets the current community switcher rather than a removed crest image in the old header. Reduced motion still bypasses the flight.

## Cleanup rationale

Compared static and dynamic imports from the frontend, server and Vite entry points, test references, router mounts and public asset paths. Retired Vite scaffold assets, an obsolete destructive one-off cleanup script, the old startup/welcome component and its dedicated stylesheet, unused fade and workspace transition components/styles, and the unmounted Community World prototype (including its obsolete unmounted room API). The active Companion module, its appearance endpoint, public asset paths that could be stored by existing clubs/profiles, historical migrations, shared CSS, legacy supported routes and test fixtures remain intact. Removed code remains recoverable from Git history.

This pass does not change live MongoDB records, wallet/contract rules, hosting, or authentication providers. Automated coverage is not a claim that every real-device interaction or third-party email delivery has been manually tested. Previously identified contract renewal and post-vote club-stat reconciliation issues remain separate follow-up work.
