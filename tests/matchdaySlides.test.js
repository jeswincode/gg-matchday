import test from "node:test";
import assert from "node:assert/strict";
import { matchdaySlides } from "../src/features/home/matchdaySlides.js";

const day = [
  { _id: "late", date: "2026-11-28T00:15:00+01:00", participants: [
    { player: { _id: "a", name: "Ali" }, rating: 9.4, ownGoals: 1 },
    { player: "b", rating: null },
  ] },
  { _id: "early", date: "2026-11-27", participants: [
    { player: "b", rating: 8.7, ownGoals: 1, ratingSystem: "gg-v3" },
  ] },
  { _id: "older", date: "2026-11-26", participants: [{ player: "c", rating: 10 }] },
];
const board = [
  { playerId: "a", name: "Ali", rank: 1, ggRating: 7.92, goals: 4, assists: 0 },
  { playerId: "b", name: "Bo", rank: 2, ggRating: 7.91, goals: 2, assists: 6 },
  { playerId: "c", name: "Cal", rank: 3, ggRating: 7.85, goals: 4, assists: 2 },
  { playerId: "d", name: "Di", rank: null, ggRating: 8, goals: 8, assists: 0 },
];

test("latest UTC day includes every result and uses the best effective individual match rating", () => {
  const slides = matchdaySlides(day, board);
  assert.deepEqual(slides.map(row => row.key), ["late", "early", "standout", "rating", "assists", "goals"]);
  assert.equal(slides[2].player.name, "Bo");
  assert.equal(slides[2].player.score, 8.7);
  assert.equal(slides[2].day, "2026-11-27");
  assert.equal(matchdaySlides(day.slice(0, 1), board)[1].player.score, 8.4);
  assert.ok(!matchdaySlides(day, board, false).some(row => row.key === "standout"));
});

test("all-time leaders use eligible GG rank, positive counts and stable leaderboard tie order", () => {
  const [, , , highest, assists, goals] = matchdaySlides(day, board);
  assert.equal(highest.player.score, 7.92);
  assert.deepEqual(assists.players.map(player => player.playerId), ["b", "c"]);
  assert.deepEqual(goals.players.map(player => player.playerId), ["d", "a", "c"]);
});

test("incomplete results and empty leaderboards never get invented winners", () => {
  assert.deepEqual(matchdaySlides([], board), []);
  assert.deepEqual(matchdaySlides([{ ...day[0], participants: [] }], []).map(row => row.key), ["late"]);
});
