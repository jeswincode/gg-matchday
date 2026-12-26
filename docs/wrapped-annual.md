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

No Wrapped collection, duplicate season data, persisted viewer story,
snapshot, or video is created. Reopening an edition recalculates its statistics
from its own season, so later historical match corrections are reflected.
Existing finalized annual honours retain their usual historical semantics.
A temporary Clubs database outage does not fabricate Club participation; the
recap reports only the authoritative information available.

Home's latest Wrapped ticket stays in its existing location and displays the
year selector only when multiple editions are accessible. The newest released
edition is selected by default. Prior editions run the same Companion intro,
story and physical-ball navigation, with their dates, year marks and final
next-season label correctly tied to the chosen year. The frontend follows
the server clock, including rollover when a tab remains open.
