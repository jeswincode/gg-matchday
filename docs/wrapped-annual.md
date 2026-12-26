# Annual Ballers Wrapped

The first edition is 2026. The default authenticated endpoint serves the last
closed calendar season (Asia/Kolkata), except that the first edition stays
locked until 1 January 2027 at 00:00 IST. The verified administrator may inspect
the current unclosed season; the preview is read-only and never published or
saved. An explicit archive URL selects a year, not a player or a clock.

The ordinary season finalization worker runs at startup and at each IST
midnight. After annual honours are finalized it freezes the latest closed
season's scoped recap inputs (the projected match data, participating roster,
persisted honours and verified legacy club classification) in the core MongoDB
`wrappedsnapshots` collection. If the server was asleep at the boundary, the
first authorized request can perform the same idempotent operation. The first
request for an older edition can also recover a missing archive from its
historical matches.

On first access, the authenticated player's story (or a community-only story)
is generated from the frozen input, then inserted as its own immutable,
versioned payload. Future access reads that payload rather than recomputing
statistics. A compound unique key on the season and viewer prevents duplicates;
workspace-model isolation applies to both source and viewer snapshots.
No video is stored. A temporary Clubs database outage cannot permanently
freeze incomplete information, and a source or recap that exceeds MongoDB
document capacity fails explicitly instead of truncating statistics.

Home's latest Wrapped ticket stays in its existing location and only displays
the year selector when there is more than one accessible edition. The newest
released edition is selected by default. Each older edition can run the same
Companion intro, story and physical-ball navigation without changing the
displayed year or its stored results. The frontend follows the server clock,
including release when a tab remains open. Past seasons remain accessible
through the authenticated API and archive selector.
