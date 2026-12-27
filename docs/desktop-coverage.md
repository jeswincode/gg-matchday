# Ballers desktop review

The original capture baseline is [main at b0709ca](https://github.com/jeswincode/gg-matchday/commit/b0709ca8cdc878158aa9cf34b5f415f185f4afc8), including the annual Wrapped archive. The integrated base is [main at 54d84c7](https://github.com/jeswincode/gg-matchday/commit/54d84c7511a194a091a66d00aa60e523899053e0), including the All-Stars theme changes. The review branch is **codex/ballers-desktop-stadium**. All player, match, message and account examples in the captures come from isolated local fixtures. Some screenshots intentionally include sparse, empty or failing responses. They are outside the production bundle.

[Dark walkthrough](desktop-review/dark.webm) covers the floating navigation, Discover scroll and match report tabs. [Gold walkthrough](desktop-review/gold.webm) covers Rankings, Hall of Fame and formation selection. [Jump to the screenshot index](#desktop-captures).

## Reference comparison

The locker room, tunnel, stadium wings, winner pedestal and comparison illustrations use artwork regions from the supplied designs. The illustrated kits are decorative. Ratings, player portraits where available, and club crests use the community data. The match and comparison dialogs retain their focus traps and close controls. No mock Premium offer, fixture creation or fictional statistics were added.

The supplied PNGs guide the composition and lighting. The interactive layout places live data over text-free WebP scenery adapted from the supplied artwork. These are browser renders with fixture data. Reconstructed artwork, fallback initials, variable name lengths, available history and the current user’s permissions differ from the illustrative references. The review does not certify pixel identity.

| Reference | Implementation and review |
| --- | --- |
| 01 and 03 | [Dark podium](desktop-review/dark-rankings.webp) and [Gold podium](desktop-review/gold-rankings.webp) with a ten-row standings viewport at the reference size. Full stats exposes all sortable metrics. Filters use the existing eligibility and scoring logic. |
| 02 | [Squad](desktop-review/dark-players.webp) projects the existing slots onto the board. Bench and roster scroll independently. The formation selector, list, position and rating sort, player profiles and comparison links remain interactive. |
| 04 | [Gallery](desktop-review/dark-honours.webp) has a selectable centrepiece and career records. History uses the seasons available in the community. |
| 05, 07 and 14 | [News](desktop-review/dark-news.webp), [results](desktop-review/dark-results.webp) and [Moment](desktop-review/dark-moment.webp) use the ticket layout and the floodlit score stage from 07. News opens an article and linked match when available. |
| 06 | [My Club](desktop-review/dark-clubs.webp) places navigation under the shirt lockers and crest. Player analytics, next fixture, recent results and the squad jump use the current club. Contracts, invitations and management stay role-specific. |
| 08 and 09 | [Overview](desktop-review/dark-overview.webp) reuses the mobile formation helper to illustrate the recorded players. The game stores team assignments without a historical formation. [Archive](desktop-review/dark-matches.webp) marks loaded result dates and previews a selected result alongside the floodlit ticket. Full calendar opens the existing schedule. |
| 10 and 11 | [Career](desktop-review/dark-profile.webp) uses the actual profile media, snapshot and ratings. [Two-player results](desktop-review/dark-comparison-result.webp) place the comparison table between the players. The same dialog supports swapping players and adding a third player. Three-player results keep three columns. |
| 12 and 13 | [Opening](desktop-review/dark-home.webp) and [floating text links](desktop-review/dark-hover.webp) retain the existing identity. Discover, Rankings, Hall of Fame, Squad, Club and Career remain the six top-level destinations. Match archive and Calendar are available from Discover. |

## Reading the checklist

Rows group related controls by their entry point. Names include URL parameters, section aliases and dialog titles. The verification column distinguishes visual checks from exercised actions. Opening a view does not establish that all mutations or permutations work. Shared checks refer to repository tests. See also [mobile coverage](mobile-product-coverage.md).

## Route and control inventory

| Entry or destination | Included surfaces and roles | Work | Verification |
| --- | --- | --- | --- |
| /, protected entry | Floodlights, public preview, install, login, signup, recovery, verification, launch, slow/offline retry | Keep the public stage and login flow. Add desktop focus and larger access fields | Dark/Gold guest captures. Local entry exercised. External authentication and installation excluded |
| joinCommunity, communities=1 | Invite, create, directory, requests, identity setup, presence, 3D picker, handoff, member/owner settings | Retain 3D picker and handoff. Add a signed-in community switch on wide headers and keyboard focus in access panels | Dark/Gold setup and picker captures use different identity states. Membership panel opened as admin |
| All workspace pages | Crest, feature menus, avatar, theme, Companion, fullscreen, focus, errors, footer and return | Sticky chapter navigation, transparent floating links, active destination, arrows, Home, End and Escape, viewport-aware dialogs | Dark/Gold walkthrough and keyboard assertions. Sticky nav checked after scroll |
| home, journal-matchday-moment | Hero reveal, kickoff, voting, leader, latest report, performers, editor and comparison | Preserved opening and pointer reveal, direct shortcuts, scoreboard with club identities and connected kickoff, leader and community totals | Dark/Gold at eight desktop widths, both mobile boundaries. Recording includes pointer reveal |
| journal-matchday-news, journal-recent-results, journal-about | Story dialog, match rail, article, installation, About | Keep story rails and installation footer. Offset jumps under sticky navigation | Journal suite covers scrolling and return. External installation excluded |
| goals, seasons, season-YYYY | Analytics, player drilldown, season history | Retain URL panels for leaders, seasons and season detail | Dark/Gold dialogs opened through real URLs and season selected |
| matches, record alias | Archive, filters, pagination, report, edit, delete | Full-time cards, archive season, club and loaded date filters, loaded result search, edit/delete actions | Dark/Gold report return and date selection, 768px viewer permissions. Deletion not executed in walkthrough |
| fixtures, fixture ID, calendar alias, clasico | Booking link, fixture preview, predictions, selected day, rivalry | Shared Matches bar, split month and selected date, accessible day labels, direct fixture links, retry | Dark/Gold month navigation, empty and populated day, simulated 503 and successful retry. Bookings and rivalry captured |
| matches/votes, rankings/votes, ballot | Eligibility, pending, cast, read-only, closed and admin finalization | Direct voting links, overview jump, clear no-winner state | Dark/Gold vote board and ballot. Shared voting regression cases. No manual finalization |
| match ID and detail | Share, overview, stats, lineups, recap, scorers, explanations, disputes and commentary | Scoreboard, routed detail buttons, rating expansion, commentary and voting links | Dark/Gold recording, focus return, scoring and lineup data. No external commentary generation |
| matches/action=record | Editor, booked fixture, participants, events, validation, review, confirmation, edit | Keep form ownership. Live score, participant controls and codes aligned in the wizard | Desktop selections, goals and running totals in eight widths. Shared editor save cases. No remote writes |
| rankings, leaderboard | Overall, offensive, defensive, year/month/all time, position, Clásico, eligibility and rank | Trophy scene, podium synchronized with period and position, search and sorting with original ranks, per-category filters retained | Dark/Gold search, zero matches, column sorting, profile and return. Long-name fixture renders the podium and table |
| rankings/awards and honours | Season awards and records, ties, player links | Trophy room, selectable record trophies, current awards, historic seasons and linked winners | Dark/Gold gallery and award board. Selected record and focus restored after profile. No manual award finalization |
| players, roster, squad | Starting XI, formation, bench, vacancies, list, directory | Group tactics and roster, simplify name and position labels, expand on focus | Both themes with approved XI, bench and missing preferences. Formation switch and roster query exercised |
| players/ratings, comparison, action=compare | Ratings table, selector, comparison dialog | Tighter tables and selectors, direct comparison shortcuts | Both themes, selector, two-player comparison and directory captures |
| player ID and Career | Profile, performance, history, attributes, snapshot, honours, edit, requests and disputes | Tunnel, snapshot, profile link, history and two-column attributes. Pause invisible video | Dark/Gold profile navigation, return and widths. Shared profile and dispute tests. No actual background upload |
| clubs, overview, directory, club ID | Identity, club details, join, formation, invitation, player, results | Clubhouse, quick links, overview, club finder, clear crest and detail actions | Both themes, member view, overview and club workflow tests |
| myClub | Formation, contracts, retention, proposals, renewals, captaincy and approvals | Contract actions visible at first render. Dialog, budget alignment and formation area | Both themes, Contracts open and Escape. Server tests cover formation and approval rules. Renewal permutations not exhaustive |
| bookings, matches | Requests, schedule, acceptance, record and history | Schedule panel, consistent fixture controls, empty schedule and return | Both themes. Shared booking workflow and editor save cases |
| playerDesk, betting, betHistory | Earnings, wallet, rewards, history, fixture markets | Distinct balance, wallet tabs, betting, history and empty states | Both themes. Shared fixture, refund and wallet recovery cases. No external transactions |
| market, players, reviews | Offers, scouting, auction states, discovery and reviews | Offer form, status emphasis, player and review panels | Both themes. Shared auction settlement and permission tests. Reviews captured empty |
| Clubs admin | Dashboard, applications, clubs, matches, correction, queue, activity and audit | Aligned action tables, priority states and workspace navigation | Both themes via Admin. Admin panels inspected. Correction outcomes only partly covered |
| account, settings | Linked and unlinked, profile, pass, Companion locker, theme, password, access, sign out | Identity scene, shortcut grid, theme states and direct Companion access | Dark/Gold account and settings. Linked profile checks. No live password changes |
| Messages, notifications | Chat, announcements, read indicators, compose and delete. Mobile messages/chat/guide/notifications retain existing routes | Chat tabs and scroll area, notifications and direct inbox links routed to existing desktop panels | Dark/Gold account entry, chat and notification tabs, guide and direct links. No real messaging |
| Admin | Overview, requests, editors, access, profile review, attributes, backgrounds, audit, disputes, health | Aligned local scroll panes, command header, narrow-screen drawer clearance and focus | Both themes. Opened all eleven sidebar destinations including profile modal and Clubs. Shared review and dispute tests |
| Wrapped collection and home | Existing eligibility, gift, annual archive and release logic | Use the existing gated entry and preserve the account archive and mobile release path | Dark/Gold collection opened. Release and archive unit tests. No live season change or time override |
| Mobile-only | Dock, swipe, highlight recent/featured/news/potm, Wrapped and Companion | Preserve existing components, CSS boundary and mobile route owners | 320/390/767 home boundary checks in both themes and selected mobile workflows. Wrapped source untouched |

## Design decisions

- The opening retains the pointer reveal and field. Inside chapters a shallower illustration leaves controls above the fold. The existing page blur supports floating text. Separate disclosure controls expose the same links on touch and keyboard.
- Dark puts violet on focus, selected text and local lighting. Gold uses warm artwork with green signals. Neutral surfaces keep names, ratings and fixture data legible. The grass, crests and team colours retain their own palettes.
- Overall sorting reorders a copy of the visible rows. The official order still determines the podium and ranks. Result search only covers loaded matches, as its label indicates. Changing a formation keeps the existing position rules. Record selection changes the displayed trophy and links to the player.
- Profiles restore the originating control and context. The match report stays in a dialog to keep the archive mounted. The menu, short-screen calendar and roster use the available width before stacking. Motion respects the reduced-motion setting.
- The entry sequence, community room, release gates, Companion behaviour, games and access rules stay with their existing owners. No new data model, API, library or hosted migration is involved.

## Local verification

- Clean dependency install with npm ci, lint, build, bundle check and 430 unit and integration tests passed. The build retains Vite's large chunk advisory. JavaScript measured 395.2 KiB gzip across 30 chunks.
- Chromium coverage includes desktop workspace, community, journal and season release. Desktop scenarios exercise both themes, the date grid and select, report team switching, return focus, formation selection, roster ordering and expanded ranking columns. The pull request tracks the full browser suites.
- Paired mobile captures against 54d84c7 cover 15 destinations at 390px plus five at 320px and 767px in both themes. The 50 pairs matched in visible controls, text and pixels after waiting for the data. Moving Companion sprites were hidden during image capture. Companion and Wrapped interactions are tested separately.
- Playwright inspected Discover, Rankings, Squad, Club, Matches, Calendar, editor scoring and Career at 768, 820, 1024, 1280, 1366, 1440, 1920 and 2560 pixels in both themes. The 1280 viewport was 600 pixels tall. Home was also checked at 320, 390, 767 and 768. Geometry probes cover document width, selected panels and pitch boundaries.
- Local browser exercises included editor save, viewer access, profile return, empty search, a failed calendar request and retry, and opening all 11 admin destinations. These checks use Chromium with test identities. Real authentication providers, external delivery, production data, every destructive or role-dependent action, screen readers, physical touch devices and other rendering engines remain unverified.

## Desktop captures

The main captures use 1440 × 900. Interaction and laptop captures use 1366 × 768 or 1280 pixels wide. Baseline links show the same destination on main. Fixture state and scroll position can vary between runs.

| Destination | Dark | Gold |
| --- | --- | --- |
| Public entry | [Dark](desktop-review/dark-entry.webp) | [Gold](desktop-review/gold-entry.webp) |
| Community room | [Dark](desktop-review/dark-room.webp) | [Gold](desktop-review/gold-room.webp) |
| Discover | [Dark](desktop-review/dark-home.webp) | [Gold](desktop-review/gold-home.webp) |
| Matchday Moment | [Dark](desktop-review/dark-moment.webp) · [Baseline](desktop-review/before-dark-moment.webp) | [Gold](desktop-review/gold-moment.webp) · [Baseline](desktop-review/before-gold-moment.webp) |
| News | [Dark](desktop-review/dark-news.webp) | [Gold](desktop-review/gold-news.webp) |
| Article | [Dark](desktop-review/dark-article.webp) | [Gold](desktop-review/gold-article.webp) |
| Results | [Dark](desktop-review/dark-results.webp) | [Gold](desktop-review/gold-results.webp) |
| About | [Dark](desktop-review/dark-about.webp) | [Gold](desktop-review/gold-about.webp) |
| Rankings | [Dark](desktop-review/dark-rankings.webp) · [Baseline](desktop-review/before-dark-rankings.webp) | [Gold](desktop-review/gold-rankings.webp) · [Baseline](desktop-review/before-gold-rankings.webp) |
| Offensive | [Dark](desktop-review/dark-attack.webp) | [Gold](desktop-review/gold-attack.webp) |
| Defensive | [Dark](desktop-review/dark-defense.webp) | [Gold](desktop-review/gold-defense.webp) |
| Hall of Fame | [Dark](desktop-review/dark-honours.webp) · [Baseline](desktop-review/before-dark-honours.webp) | [Gold](desktop-review/gold-honours.webp) · [Baseline](desktop-review/before-gold-honours.webp) |
| Awards | [Dark](desktop-review/dark-awards.webp) | [Gold](desktop-review/gold-awards.webp) |
| POTM | [Dark](desktop-review/dark-votes.webp) | [Gold](desktop-review/gold-votes.webp) |
| Squad | [Dark](desktop-review/dark-players.webp) · [Baseline](desktop-review/before-dark-players.webp) | [Gold](desktop-review/gold-players.webp) · [Baseline](desktop-review/before-gold-players.webp) |
| Ratings | [Dark](desktop-review/dark-ratings.webp) | [Gold](desktop-review/gold-ratings.webp) |
| Profile | [Dark](desktop-review/dark-profile.webp) · [Baseline](desktop-review/before-dark-profile.webp) | [Gold](desktop-review/gold-profile.webp) · [Baseline](desktop-review/before-gold-profile.webp) |
| Compare | [Dark](desktop-review/dark-compare.webp) | [Gold](desktop-review/gold-compare.webp) |
| Comparison result | [Dark](desktop-review/dark-comparison-result.webp) | [Gold](desktop-review/gold-comparison-result.webp) |
| Matches | [Dark](desktop-review/dark-matches.webp) · [Baseline](desktop-review/before-dark-matches.webp) | [Gold](desktop-review/gold-matches.webp) · [Baseline](desktop-review/before-gold-matches.webp) |
| Calendar | [Dark](desktop-review/dark-calendar.webp) · [Baseline](desktop-review/before-dark-calendar.webp) | [Gold](desktop-review/gold-calendar.webp) · [Baseline](desktop-review/before-gold-calendar.webp) |
| Fixtures | [Dark](desktop-review/dark-fixtures.webp) | [Gold](desktop-review/gold-fixtures.webp) |
| El Clásico | [Dark](desktop-review/dark-clasico.webp) | [Gold](desktop-review/gold-clasico.webp) |
| Record match | [Dark](desktop-review/dark-record.webp) | [Gold](desktop-review/gold-record.webp) |
| My Club | [Dark](desktop-review/dark-clubs.webp) · [Baseline](desktop-review/before-dark-clubs.webp) | [Gold](desktop-review/gold-clubs.webp) · [Baseline](desktop-review/before-gold-clubs.webp) |
| Market | [Dark](desktop-review/dark-market.webp) | [Gold](desktop-review/gold-market.webp) |
| Earnings | [Dark](desktop-review/dark-earnings.webp) | [Gold](desktop-review/gold-earnings.webp) |
| Bookings | [Dark](desktop-review/dark-bookings.webp) | [Gold](desktop-review/gold-bookings.webp) |
| Account | [Dark](desktop-review/dark-account.webp) | [Gold](desktop-review/gold-account.webp) |
| Companion | [Dark](desktop-review/dark-companion.webp) | [Gold](desktop-review/gold-companion.webp) |
| Wrapped collection | [Dark](desktop-review/dark-archive.webp) | [Gold](desktop-review/gold-archive.webp) |
| Floating links | [Dark](desktop-review/dark-hover.webp) | [Gold](desktop-review/gold-hover.webp) |
| Selected record | [Dark](desktop-review/dark-gallery.webp) | [Gold](desktop-review/gold-gallery.webp) |
| Formation and search | [Dark](desktop-review/dark-lineup.webp) | [Gold](desktop-review/gold-lineup.webp) |
| Overview | [Dark](desktop-review/dark-overview.webp) | [Gold](desktop-review/gold-overview.webp) |
| Stats | [Dark](desktop-review/dark-stats.webp) | [Gold](desktop-review/gold-stats.webp) |
| Recorded lineups | [Dark](desktop-review/dark-lineups.webp) | [Gold](desktop-review/gold-lineups.webp) |
| Commentary | [Dark](desktop-review/dark-commentary.webp) | [Gold](desktop-review/gold-commentary.webp) |
| Contracts | [Dark](desktop-review/dark-contracts.webp) | [Gold](desktop-review/gold-contracts.webp) |
| Club betting | [Dark](desktop-review/dark-club-betting.webp) | [Gold](desktop-review/gold-club-betting.webp) |
| Club betHistory | [Dark](desktop-review/dark-club-betHistory.webp) | [Gold](desktop-review/gold-club-betHistory.webp) |
| Club players | [Dark](desktop-review/dark-club-players.webp) | [Gold](desktop-review/gold-club-players.webp) |
| Club reviews | [Dark](desktop-review/dark-club-reviews.webp) | [Gold](desktop-review/gold-club-reviews.webp) |
| Club matches | [Dark](desktop-review/dark-club-matches.webp) | [Gold](desktop-review/gold-club-matches.webp) |
| Settings | [Dark](desktop-review/dark-settings.webp) | [Gold](desktop-review/gold-settings.webp) |
| Community settings | [Dark](desktop-review/dark-community-settings.webp) | [Gold](desktop-review/gold-community-settings.webp) |
| Chat | [Dark](desktop-review/dark-chat.webp) | [Gold](desktop-review/gold-chat.webp) |
| Notifications | [Dark](desktop-review/dark-notifications.webp) | [Gold](desktop-review/gold-notifications.webp) |
| Guide | [Dark](desktop-review/dark-guide.webp) | [Gold](desktop-review/gold-guide.webp) |
| Admin overview | [Dark](desktop-review/dark-admin-0.webp) | [Gold](desktop-review/gold-admin-0.webp) |
| Club operations | [Dark](desktop-review/dark-admin-8.webp) | [Gold](desktop-review/gold-admin-8.webp) |
| Goals | [Dark](desktop-review/dark-goals.webp) | [Gold](desktop-review/gold-goals.webp) |
| Season | [Dark](desktop-review/dark-season.webp) | [Gold](desktop-review/gold-season.webp) |
| Calendar error | [Dark](desktop-review/dark-calendar-error.webp) | [Gold](desktop-review/gold-calendar-error.webp) |
| Calendar recovered | [Dark](desktop-review/dark-calendar-recovered.webp) | [Gold](desktop-review/gold-calendar-recovered.webp) |
| Recording on a short laptop | [Dark](desktop-review/dark-test-record.webp) | [Gold](desktop-review/gold-test-record.webp) |
| Season detail | [Dark](desktop-review/dark-season-detail.webp) | [Gold](desktop-review/gold-season-detail.webp) |
