# Annual Ballers Wrapped

The first edition is 2026. The default authenticated endpoint serves the last
closed calendar season (Asia/Kolkata), except that the first edition stays
locked until 1 January 2027 at 00:00 IST. The verified administrator may inspect
the current unclosed season; the preview is read-only and never published.
An explicit archive URL selects a year, not a player or a clock.

Home polls lightweight authenticated release metadata, with no match or award
reads for the ticket. Opening a released edition fetches the current
workspace's match records in that edition's exact calendar interval, including
January 1 at 00:00 IST and excluding January 1 of the following year. The
server calculates the community and linked player's complete story, match
reels, streak dates, rankings, player fingerprint, season impact and physical
ball from those records. Confirmed annual honours come from the existing
Award records; the existing idempotent award finalizer fills missing eligible
honours after the cutoff if necessary. The admin preview selects provisional
honours without writing anything.

No Wrapped database collection, duplicate season data, persisted viewer story,
snapshot, or video is created. Reopening an edition recalculates its statistics
from its own season, so later historical match corrections are reflected.
Existing finalized annual honours retain their usual historical semantics.
A temporary Clubs database outage does not fabricate Club participation; the
recap reports only the authoritative information available.

Home's Wrapped ticket stays in its existing location and shows only the latest
released edition, preserving the first edition's private admin preview. You
(profile) has a Wrapped collection button that opens a separate swipeable
showcase of released season covers, newest first, with no year selector.
Tap a cover to revisit that exact season. Verified admin metadata may show a
separate private preview cover, never mixed with published editions. Every
edition uses the same intro, story and physical-ball navigation with correctly
scoped dates and next-season label. The frontend follows the server clock and
pins the year printed on the tapped cover through midnight rollover.

## Viewing and sharing

A completed released edition is remembered on the current browser/device
using only a boolean marker keyed to community, signed-in account, linked
player and edition year. No recap, card image, or statistics are retained
in storage. An interrupted first viewing starts the highlights again. The
closing beat marks the first visit complete. Admin previews and unreleased
years never create the marker. Each subsequent open still requests fresh
edition-scoped data from the server and plays the normal Companion reveal
(unless motion is reduced), then opens the physical ball at surface zoom.
A visible replay action starts the full story, and all existing individual
panel navigation remains available. A fresh device or cleared browser
storage will play the first-view experience again.

The final highlight of a published cinematic recap opens a local 4:5 editorial portrait
share-card preview. The PNG is created from a small whitelist of the
viewer's own season totals and anonymized community aggregates; no account
IDs, other players' names, private preview awards, match records or URL
tokens are exported. File sharing is attempted only from a direct user
tap and only with native file-share support; a Save PNG fallback works
without that API. The feature requires no server write or external upload.
The design is the approved Floodlight Editorial poster, adapted in both
Floodlights and Club Gold with a text-free background and freshly rendered
type/statistics from the selected edition.

## Personal finale story

The final slide, physical ball's closing face and share title use the same
server-calculated narrative. The existing `personal.archetype` response field
is kept for compatibility, but it is now selected by `wrappedFinale.js` from
season-scoped match evidence rather than broad player labels.

* Attendance = valid appearances / community matches; contribution consistency
  = appearances with a credited goal or assist / appearances.
* Matchday goals and assists are grouped by the existing IST calendar; the
  highest-goal day and highest-contribution day use the earliest tied day.
* Winning, scoring and goal-or-assist runs count consecutive appearances,
  ignoring absences and resetting on an appearance without the achievement.
* Team goal share = credited individual goals / normalized own-side goals over
  the player's appearances, and is unavailable when the denominator is zero
  or the numerator exceeds it. Assists are separate.
* Defensive stories use actual recorded defensive performances, never the
  computed GG defensive rating, and require at least five rated appearances
  for a season-long defensive claim.
* Season candidates have explicit minimum counts and bounded priority scores;
  full attendance and a joint/unique community-best multi-match scoring day
  take priority over broader identities. Fewer than five appearances use
  smaller-sample stories with actual dates/counts instead. A player with no
  evidence receives the community closing, not an invented achievement.

No title is an official award. It does not alter ratings, rankings, seasons,
saved awards, match data, or access permissions. All names, dates, counts and
months are generated from the selected season and workspace.
