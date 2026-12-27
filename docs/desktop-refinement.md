# Ballers desktop visual refinement

This is a desktop-only pass on the current Ballers workspace. It uses existing cinematic voxel scenes and actual data rather than replacing the application with static mockup images.

- Discover retains the original interactive title, scrolling chapters and editorial gallery. The matchday scoreboard is given space around its contributors, and news and results are kept readable.
- Rankings give the podium its own scene column, with the filters and sortable player list independent of the artwork. Full stats can expand to the full content width.
- Squad uses the existing tactical-board art, formation coordinates, substitute preview and a searchable roster. The full bench remains accessible.
- Hall of Fame retains its selectable trophies, with clearer record rows and season controls.
- Clubs bring section navigation back above the content and preserve the locker art, actual squad, fixture and club actions.
- Match reports, calendar, career, comparison and desktop dialogs retain the underlying workflows and use the same restrained visual hierarchy.
- The original floating, box-free dropdown is restored, including the blurred page reveal. A Matchday group exposes results, fixtures, calendar, El Clásico and voting; Career exposes the player profile, account, settings and Wrapped collection when available. World follows the existing server-controlled reveal and is not implemented here.

Both existing themes are preserved. Dark and gold environments are mostly dark, with light focused on the artwork, scores, selected controls and meaningful status. No gameplay, data model, release dates, mobile style, mobile navigation, landing/loading transition or Wrapped playback code is changed. Shared component additions are guarded by desktop rendering paths and new CSS is restricted to widths of at least 768px.

## Verification

The existing desktop workflow tests cover keyboard navigation, calendar, match reports, ranking filters and sorting, profile return/focus, formation, roster sorting, awards, clubs and comparison. This pass adds real application captures to the test output for both themes; these show the isolated test data, not production accounts. The existing mobile and server suites remain part of the required CI matrix.
