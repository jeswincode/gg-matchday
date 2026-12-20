# Ballers mobile coverage

Baseline `5aedfa4` • community web at 767 CSS px and below. Route sources are `matchdayRoutes.js`, `App.jsx`, `CommunityPortal`, the mobile menu in `MatchdayFeatureNav` and `ClubsMode`. This is the inventory and test plan. See the verification record for what was exercised. Rows with multiple destinations share their parent and access checks.

| View | Entry | Audience | Primary task | States to check |
| --- | --- | --- | --- | --- |
| Under the Floodlights | Root, signed out | Public | Open Ballers or install | Public result, unavailable, Matchday, Clubhouse, Season, supported install |
| Account entry | Open Ballers, protected link | Guest | Sign in, register, recover or verify | Provider disabled, invalid, busy, password, error, destination |
| Invite | joinCommunity link, picker access | Guest then account | Check invite and join | Malformed, expired, pending, rejected, return after sign-in |
| Launch and recovery | Reload or reconnect | All | Enter or retry | Word fill, reveal, slow, offline, retry, sign out |
| Football identity | First access, account | Account | Choose identity or edit | Required fields, validation, saving, link review |
| Community room | Header switch, Communities, communities=1 | Account | Choose community | Empty, active panel, swipe, tap, handoff, presence, theme |
| Create or join | Picker access | Account | Find, apply or create | Invite, directory, no community, pending, access required |
| Community settings | You, membership | Authorized member or manager | Manage access, invitations and previous submissions | Founding vs other, approval, denied |
| Navigation | Menu, brand, dock, Career | Workspace | Change screen or return | Accordion, focused link, scroll, closed sheet, swipe exclusion |
| Home | Dock, journal anchors | Member | Open result or next action | Populated, no result, no fixture, provisional time, eligible vote, record permission, swipe shortcuts separately from stories |
| Matchday moments, recent, featured, news, POTM | Rail, highlight link, Discover | Workspace | Read story or open match | Single, multiple, missing story, Back, About |
| Analytics | Home goals, seasons, season-YYYY | Workspace | Read season and goal detail | Empty, loading, history, Back |
| Results | Matches, record alias | Workspace | Filter or open report | Season, club, status, empty, pagination, error |
| Fixtures and fixture | Matches, fixture ID, club link | Workspace | Inspect opponents and kickoff | Upcoming, unknown time, postponed, unavailable, eligible booking |
| Calendar and day | Calendar alias, Matches | Workspace | Inspect date and match | Empty day, change month, date selection, editor |
| El Clásico | Menu, matches/clasico | Workspace | Inspect rivalry | No history, head-to-head |
| Recording and edit | Record match, result edit, fixture | Organizer | Review and save result | Restricted, validation, lineups, saving, completion, delete confirmation |
| Match report | Result, match ID, share URL | Public where allowed, otherwise member | Read score and share | Loading, denied, overview, scorers, stats, lineups, recap, share fallback, commentary, Back |
| Voting | Vote, rankings/votes, matches/votes, ballot | Linked eligible member, read-only otherwise | Review or cast once | Open, submitted, closed, no winner, unavailable |
| Rankings | Dock, leaderboard alias | Workspace | Compare rank and rating | Overall, attack, defence, season, position, filters, ties, explanation, instant suggestions, more results, Enter on one match |
| Awards and Hall of Fame | Rankings, honours link | Workspace | Review leaders or open an eligible ballot | No results, previous season, recorded winners and ties, showcase swipe and keyboard return, failed and confirmed votes |
| Squad, archive, ratings | Home, Menu, players sections | Workspace | Find player or inspect lineup | Search, empty, long names, missing data |
| Compare players | Rankings, Home, players/compare or comparison | Workspace | Select two and compare | Incomplete, same player, values, Back |
| Profile, performance and history | Player ID, Career, pass, roster | Workspace, own player or editor for changes | Inspect season, attributes, OVR, style and matches | Missing, long name, review, edit request, dispute |
| Club directory | Clubs, legacy view=clubs | Member or unlinked | Open My club or find one | Crest, next match, search, invite, request pending, no results |
| Club detail | Club ID, directory | Workspace | Read squad, fixtures and results | Captain, member, outsider, past player, empty |
| Club actions | Open club, My Club | Linked player or captain | Manage formation, approvals, invites, requests, offers, settings | No club, pending, denied, current role |
| Contracts | My club, detail | Member or captain | Inspect, select, review, confirm | Read-only, Keep all, Keeping and Leaving names and counts, pending approvals, receipt, stale state |
| Club fixtures | Bookings, club matches | Member, captain, organizer | Review, schedule or record | Requests, acceptance, status, empty |
| Player desk, wallet, history | Club menu, Earnings | Linked player or authorized captain | Read balances and activity | Missing, loading, permission, empty |
| Market, auctions, betting | Existing club tools | Existing role gates only | Inspect existing tools | Locked, inactive, existing limits, no transactions |
| Discovery and reviews | Club players, reviews | Member, eligible participant | View availability or review | No history, eligible, submitted |
| Club administration | Club admin access | Admin | Dashboard, applications, clubs, matches, queue, activity and audit | Empty queue, pending approval, restricted |
| You and pass | Dock, account panel | Account | Open profile and season summary | Linked, unlinked, missing stats, lifetime pass, switch seasons locally by swipe or button |
| Settings and account | You, settings panel, picker | Account | Appearance, identity, access and help | Both themes, toggles, saved feedback, pending edit, sign out |
| Messages and notifications | You, indicator | Account | Find and read conversations or alerts | Unread, empty, error, keyboard, return |
| Admin | Account admin entry | Admin | Review profiles, editor requests, editors, attributes, media, audit, disputes, health and permissions | Restricted, empty, errors, form disabled |
| Shared overlays | All above | Parent role | Choose, dismiss or confirm | Escape, focus return, scroll, small height, safe area, reduced motion |

## Boundaries

The mobile router has no standalone GG Moments upload gallery, multiplayer lobby, or live broadcast route. Matchday moments, match commentary, status displays and presence are the reachable equivalents. ScrollGallery is a layout helper. CommunityWorld has no mounted route. Admin media manages backgrounds. There is no new upload, financial, live or public access feature. Companion, Pip, desktop, backend, analytics and permission rules are outside the change.
