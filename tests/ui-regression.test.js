import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const read=file=>fs.readFileSync(path.join(root,file),'utf8');

test('Player Comparisons keeps its player dependency stable and supports the comparison contract',()=>{
  const source=read('src/components/PlayerComparisons.jsx');
  assert.match(source,/function PlayerComparisons\(\{ players, playersLoading, playersError \}\)/);
  assert.match(source,/selectedIds\.length>=2&&selectedIds\.length<=3/);
  assert.match(source,/Promise\.all\(selectedIds\.map\(playerId=>api\(`\/stats\/player\/\$\{playerId\}\?historyLimit=all`\)\)\)/);
  assert.match(source,/Goals/);
  assert.match(source,/Assists/);
  assert.match(source,/Attacking/);
  assert.match(source,/Defending/);
  assert.match(source,/brand\.rating/);
  assert.match(source,/Performance trend/);
  assert.match(source,/Recorded match ratings from oldest to newest/);
});

test('Latest News retains desktop scrolling and supports stacked Ballers cards',()=>{
  const css=read('src/news-scroll.css');
  const home=read('src/features/home/HomePage.jsx');
  assert.match(css,/\.news-list\{[^}]*max-height:476px[^}]*overflow-y:auto/);
  assert.match(css,/\.news-card\{min-height:145px\}/);
  assert.match(css,/@media\(max-width:600px\)\{\.news-list\{max-height:440px/);
  assert.match(home,/<div className=\{"news-list" \+ \(mobile && !allNews \? " ballers-feed-stack"/);
  assert.match(home,/news\.slice\(0, mobile && !allNews \? 3 : 6\)\.map/);
});
test('Calendar hover popover preserves all matches from the main baseline',()=>{
  const calendar=read('src/features/calendar/Calendar.jsx');
  assert.match(calendar,/\{dayMatches\.map\(match=>/);
  assert.doesNotMatch(calendar,/dayMatches\.slice\(\s*0\s*,\s*3\s*\)/);
});

test('Player Performance API exposes the canonical GG-v3 career rating used by the profile',()=>{
  const route=read('server/routes/stats.js');
  assert.ok(route.includes("router.get('/player/:id/performance'"));
  assert.ok(route.includes("loadPlayerStatistics([player])"));
  assert.ok(route.includes("buildPlayerPerformanceAnalytics(players, matches, req.params.id)"));
  assert.match(route,/res\.json\(\{\s*player,\s*stats:\s*rows\[0\],\s*analytics:\s*buildPlayerPerformanceAnalytics/);
});

test('post-merge cleanup keeps Gemini debug route unique and match save invalidation single-shot',()=>{
  const news=read('server/routes/news.js');
  const app=read('src/App.jsx');
  assert.equal((news.match(/router\.get\(\s*["']\/debug\/gemini["']/g)||[]).length,1);
  assert.match(app,/refreshLiveTopics\(\["matchday", "news"\]\);\s*resetMatchForm\(\);\s*setMessage\(/);
});


test('Player Comparisons trend uses GG-v3-aware effective ratings',()=>{
  const source=read('src/components/PlayerComparisons.jsx');
  assert.match(source,/participant\?\.ratingSystem==='gg-v3'/);
  assert.match(source,/effectiveRating\(participant\)/);
  assert.equal(source.includes('Number(rating)-(Number.isFinite(ownGoals)?ownGoals:0)'),false);
});


test('mobile Record rows collapse non-participants and expose rating points on demand',()=>{
  const css=read('src/own-goals-ui.css');
  const component=read('src/features/matches/MatchRecordForm.jsx');
  assert.match(css,/\.gg-performance-row:not\(\.assigned\) \.counter/);
  assert.match(css,/\.gg-performance-row:not\(\.assigned\) \.gg-code-cell/);
  assert.match(css,/\.gg-mobile-rating-details\s*\{[^}]*display:\s*block/s);
  assert.match(component,/className="gg-mobile-rating-details"/);
});

test('Refined startup flow replaces the account-bar login with startup, entry, and welcome gates',()=>{
  const app=read('src/App.jsx');
  const startup=read('src/components/StartupExperience.jsx');
  assert.match(app,/experience\s*,\s*setExperience\s*\]\s*=useState\('startup'\)/);
  assert.match(app,/activeExperience === "entry"/);
  assert.match(app,/activeExperience === "welcome"/);
  assert.match(app,/setExperience\("entry"\)/);
  assert.match(startup,/Continue with Google/);
  assert.match(startup,/Explore as Guest/);
  assert.match(startup,/PRESS TO CONTINUE/);
  assert.doesNotMatch(startup,/gg-welcome-button-visual|>ENTER MATCHDAY/);
  assert.match(app,/Read-only access/);
});

test('Player profile supports cinematic video, image, and global background fallback',()=>{
  const profile=read('src/features/players/PlayerProfile.jsx');
  const model=read('server/models/Player.js');
  assert.match(model,/backgroundVideoUrl:/);
  assert.match(profile,/player\.backgroundVideoUrl/);
  assert.match(profile,/profile-hero-video/);
  assert.match(profile,/profile-hero-image/);
  assert.match(profile,/poster=\{player\.profileImage \|\| undefined\}/);
});

test('Player background video management is admin-only at the API boundary',()=>{
  const route=read('server/routes/players.js');
  const admin=read('src/features/admin/AdminPage.jsx');
  assert.match(route,/router\.patch\("\/:id\/background-video", requireAuth, requireAdmin/);
  assert.match(route,/backgroundVideoUrl/);
  assert.match(route,/valid http\(s\) URL/);
  assert.match(admin,/Background Videos/);
  assert.match(admin,/Video URL/);
  assert.match(admin,/onUpdatePlayerBackgroundVideo/);
});


test('Refined visual layer keeps viewport-fixed navigation stable and avoids transformed app ancestors',()=>{
  const refined=read('src/refined-v2.css');
  assert.match(refined,/\.app\s*\{[\s\S]*?animation:\s*gg-app-fade-in/);
  assert.doesNotMatch(refined,/animation:\s*gg-app-enter/);
  assert.match(refined,/\.gg-backdrop\s*\{[\s\S]*?min-height:\s*100dvh/);
});


test('golden theme uses the refined dark hierarchy and cinematic overlay',()=>{
  const gold=read('src/gold-theme-refined.css');
  const video=read('src/video-background.css');
  assert.match(gold,/--bg:\s*#090805/);
  assert.match(gold,/--panel:\s*#11100d/);
  assert.match(gold,/--text:\s*#f6f1e7/);
  assert.match(gold,/--accent:\s*#e3bc67/);
  assert.match(video,/html\[data-theme="golden"\] \.gg-video-overlay/);
  assert.doesNotMatch(video,/rgba\(185,150,77/);
});

test('gold theme keeps the premium dark hierarchy with gold used as the accent',()=>{
  const gold=read('src/gold-theme-refined.css');
  assert.match(gold,/--bg:\s*#090805/);
  assert.match(gold,/--panel:\s*#11100d/);
  assert.match(gold,/--text:\s*#f6f1e7/);
  assert.match(gold,/--accent:\s*#e3bc67/);
  assert.match(gold,/color-scheme:\s*dark/);
  assert.match(gold,/bottom-nav button\.active/);
});


test('guest mode keeps an explicit sign-in path after entering the app',()=>{const source=read('src/App.jsx');assert.match(source,/setExperience\("entry"\)/);assert.match(source,/className="secondary-button"[\s\S]*?Sign In/);});
test('admin player video inputs fall back to loaded player video URLs',()=>{const source=read('src/features/admin/AdminPage.jsx');assert.match(source,/videoDrafts\[id\] \?\? player\.backgroundVideoUrl \?\? ""/);});


test('mobile navigation supports ordered horizontal tab swipes without wrapping',()=>{
  const app=read('src/App.jsx');
  assert.match(app,/const TAB_ORDER = \[\s*TABS\.HOME,\s*TABS\.RECORD,\s*TABS\.LEADERBOARD,\s*TABS\.CALENDAR,\s*TABS\.PLAYERS,\s*\]/);
  assert.match(app,/const BALLERS_DOCK_TABS = \[TABS\.HOME, TABS\.CALENDAR, TABS\.PLAYERS\]/);
  assert.match(app,/const BALLERS_TAB_ORDER = \[\.\.\.BALLERS_DOCK_TABS, TABS\.LEADERBOARD, TABS\.RECORD\]/);
  assert.match(app,/<SwipePager id="matchday-pager" tabs=\{ballersMobile \? BALLERS_TAB_ORDER : TAB_ORDER\}/);
});

test('mobile calendar hides hover match popovers while preserving day details',()=>{
  const css=read('src/index.css');
  const calendar=read('src/features/calendar/Calendar.jsx');
  assert.match(css,/@media \(max-width: 760px\) \{[\s\S]*?\.calendar-popover\s*\{[\s\S]*?display: none !important/s);
  assert.match(calendar,/onClick=\{\(\)=>setSelectedDay\(day\)\}/);
  assert.match(calendar,/DAY DETAILS/);
});



test('decorative star background stylesheet is not loaded',()=>{
  const main=read('src/main.jsx');
  assert.doesNotMatch(main,/v1\.3-stars\.css/);
});


test('shared Modal renders through document.body so nested page animations and fixed navigation cannot contain it',()=>{
  const modal=read('src/components/Modal.jsx');
  assert.match(modal,/createPortal\(modal,\s*document\.body\)/);
  assert.match(modal,/document\.body\.style\.overflow\s*=\s*["']hidden["']/);
});

test('player performance keeps the modal as the single scroll container',()=>{
  const css=read('src/components/player-performance-dashboard.css');
  assert.doesNotMatch(css,/\.perf-dashboard\{[^}]*overflow\s*:/);
  assert.doesNotMatch(css,/\.perf-dashboard\{[^}]*max-height\s*:/);
});
