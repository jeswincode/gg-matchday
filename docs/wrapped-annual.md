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
Tap a cover to replay that exact season. Verified admin metadata may show a
separate private preview cover, never mixed with published editions. Every
edition uses the same intro, story and physical-ball navigation with correctly
scoped dates and next-season label. The frontend follows the server clock and
pins the year printed on the tapped cover through midnight rollover.
