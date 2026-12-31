import mongoose from "mongoose";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { clubDateKey } from "../../src/features/clubs/clubPresentation.js";

process.env.NODE_ENV = "test";
process.env.E2E_TEST_AUTH_SECRET ||= "gg-matchday-e2e-only-secret";
process.env.ADMIN_EMAIL = "admin@example.invalid";
process.env.GEMINI_API_KEY = "";
process.env.CHAT_ENABLED = "true";

const database = await MongoMemoryReplSet.create({
  binary: { version: "8.2.6" },
  instanceOpts: [{ launchTimeout: 45_000 }],
  replSet: { count: 1 },
});

await mongoose.connect(database.getUri("gg-matchday-e2e"));
process.env.CLUBS_MONGODB_URI = database.getUri("gg-matchday-clubs-e2e");

const { connectClubsDatabase, disconnectClubsDatabase } = await import("../../server/config/clubsDatabase.js");
await connectClubsDatabase();

const { default: app } = await import("../../server/app.js");
const { prepareCommunityPlatform } = await import("../../server/services/communityPlatform.js");
await prepareCommunityPlatform();
const { closeLiveData } = await import("../../server/services/liveData.js");
const { default: Player } = await import("../../server/models/Player.js");
const { default: Match } = await import("../../server/models/Match.js");
const { default: RatingDispute } = await import("../../server/models/RatingDispute.js");
const { default: User } = await import("../../server/models/User.js");
const { default: Club } = await import("../../server/models/clubs/Club.js");
const { default: ClubContract } = await import("../../server/models/clubs/ClubContract.js");
const { default: ClubFormationApplication } = await import("../../server/models/clubs/ClubFormationApplication.js");
const { default: AuctionOffer } = await import("../../server/models/clubs/AuctionOffer.js");
const { default: ClubHistory } = await import("../../server/models/clubs/ClubHistory.js");
const { default: ClubAdminAuditEvent } = await import("../../server/models/clubs/ClubAdminAuditEvent.js");
const { default: ClubWalletTransaction } = await import("../../server/models/clubs/ClubWalletTransaction.js");
const { default: PlayerWallet } = await import("../../server/models/clubs/PlayerWallet.js");
const { default: PlayerWalletTransaction } = await import("../../server/models/clubs/PlayerWalletTransaction.js");

await Promise.all([
  Player.init(),
  Match.init(),
  RatingDispute.init(),
  User.init(),
  Club.init(),
  ClubContract.init(),
  ClubFormationApplication.init(),
  AuctionOffer.init(),
  ClubHistory.init(),
  ClubAdminAuditEvent.init(),
  ClubWalletTransaction.init(),
  PlayerWallet.init(),
  PlayerWalletTransaction.init(),
]);

const basePlayers = [
  { id: "65a000000000000000000001", name: "E2E Player One", position: "CM", pace: 72, physical: 70, clasicoSide: "Messi" },
  { id: "65a000000000000000000002", name: "E2E Player Two", position: "ST", pace: 80, physical: 76, clasicoSide: "Ronaldo" },
  { id: "65a000000000000000000003", name: "E2E Player Three", position: "CB", pace: 66, physical: 82 },
  { id: "65a000000000000000000004", name: "E2E Player Four", position: "GK", pace: 55, physical: 78 },
];

// Dedicated actors keep the two multi-role browser workflows isolated from
// the older UI regression fixtures, even when Playwright retries a failed test.
const formationPlayers = [
  { id: "65a000000000000000000011", name: "E2E Formation Founder", position: "CM", pace: 88, physical: 86 },
  { id: "65a000000000000000000012", name: "E2E Formation Invitee Two", position: "ST", pace: 84, physical: 82 },
  { id: "65a000000000000000000013", name: "E2E Formation Invitee Three", position: "CB", pace: 78, physical: 84 },
  { id: "65a000000000000000000014", name: "E2E Formation Invitee Four", position: "GK", pace: 70, physical: 76 },
  { id: "65a000000000000000000019", name: "E2E Formation Invitee Five", position: "LB", pace: 75, physical: 74 },
  { id: "65a000000000000000000020", name: "E2E Formation Invitee Six", position: "RW", pace: 78, physical: 71 },
];
const formationRetryPlayers = [
  { id: "65a000000000000000000015", name: "E2E Formation Retry Founder", position: "CM", pace: 87, physical: 85 },
  { id: "65a000000000000000000016", name: "E2E Formation Retry Invitee Two", position: "ST", pace: 83, physical: 81 },
  { id: "65a000000000000000000017", name: "E2E Formation Retry Invitee Three", position: "CB", pace: 77, physical: 83 },
  { id: "65a000000000000000000018", name: "E2E Formation Retry Invitee Four", position: "GK", pace: 69, physical: 75 },
];
const auctionPlayers = [
  { id: "65a000000000000000000021", name: "E2E Auction Captain One", position: "CM", pace: 90, physical: 88 },
  { id: "65a000000000000000000022", name: "E2E Auction Captain Two", position: "ST", pace: 86, physical: 85 },
  { id: "65a000000000000000000023", name: "E2E Auction Member Three", position: "CB", pace: 78, physical: 85 },
  { id: "65a000000000000000000024", name: "E2E Auction Member Four", position: "GK", pace: 68, physical: 80 },
  { id: "65a000000000000000000025", name: "E2E Auction Signing Target", position: "RW", pace: 82, physical: 77 },
];
const auctionRetryPlayers = [
  { id: "65a000000000000000000026", name: "E2E Auction Retry Captain One", position: "CM", pace: 89, physical: 87 },
  { id: "65a000000000000000000027", name: "E2E Auction Retry Captain Two", position: "ST", pace: 85, physical: 84 },
  { id: "65a000000000000000000028", name: "E2E Auction Retry Member Three", position: "CB", pace: 77, physical: 84 },
  { id: "65a000000000000000000029", name: "E2E Auction Retry Member Four", position: "GK", pace: 67, physical: 79 },
  { id: "65a000000000000000000030", name: "E2E Auction Retry Signing Target", position: "RW", pace: 81, physical: 76 },
];
const adminOperationsPlayers = [
  { id: "65a000000000000000000031", name: "E2E Operations Founder", position: "CM", pace: 81, physical: 79 },
  { id: "65a000000000000000000032", name: "E2E Operations Member Two", position: "ST", pace: 80, physical: 77 },
  { id: "65a000000000000000000033", name: "E2E Operations Member Three", position: "CB", pace: 78, physical: 83 },
  { id: "65a000000000000000000034", name: "E2E Operations Member Four", position: "GK", pace: 70, physical: 80 },
];

const workflowPlayers = [
  ...formationPlayers,
  ...formationRetryPlayers,
  ...auctionPlayers,
  ...auctionRetryPlayers,
  ...adminOperationsPlayers,
];
const allPlayers = [
  ...basePlayers.map(({ id, ...player }) => ({ _id: new mongoose.Types.ObjectId(id), ...player })),
  ...workflowPlayers.map(({ id, ...player }) => ({ _id: new mongoose.Types.ObjectId(id), ...player })),
  { _id: new mongoose.Types.ObjectId("65a000000000000000000041"), name: "E2E Live Profile", position: "CM", bio: "Original public biography" },
];
await Player.insertMany(allPlayers);

// Formation requires every invitee to already have a linked GG account. These
// test identities mirror the role/player mapping used by requireAuth's
// test-only header path and remain confined to this in-memory database.
await User.insertMany(workflowPlayers.map(({ id }) => ({
  firebaseUid: `e2e-test:editor:${id}`,
  name: "Playwright editor",
  email: `playwright-editor-${id}@test.invalid`,
  profileImage: "",
  role: "editor",
  accessRequest: "none",
  playerProfile: new mongoose.Types.ObjectId(id),
})));

const browserClub = await Club.create({
  name: "E2E My Club Regression FC",
  description: "Isolated browser regression fixture.",
  memberIds: basePlayers.map(player => new mongoose.Types.ObjectId(player.id)),
  captainIds: [new mongoose.Types.ObjectId(basePlayers[0].id)],
  status: "approved",
  balance: 300,
  committedBalance: 50,
});
await ClubContract.create(basePlayers.map(player => ({
  clubId: browserClub._id,
  playerId: player.id,
  startAt: new Date(Date.now() - 86_400_000),
  endAt: new Date(Date.now() + 30 * 86_400_000),
  source: "formation",
})));
const { creditPlayerWallet } = await import("../../server/services/clubsEconomy.js");
await creditPlayerWallet({
  playerId: basePlayers[1].id,
  amount: 80,
  type: "individual_match_reward",
  description: "Isolated Playwright player reward",
});

async function seedAuctionClub(name, squad) {
  return Club.create({
    name,
    description: "Isolated Playwright auction workflow fixture.",
    memberIds: squad.slice(0, 4).map(player => new mongoose.Types.ObjectId(player.id)),
    captainIds: squad.slice(0, 2).map(player => new mongoose.Types.ObjectId(player.id)),
    status: "approved",
    balance: 3000,
    committedBalance: 0,
  });
}

await Promise.all([
  seedAuctionClub("E2E Auction Workflow FC", auctionPlayers),
  seedAuctionClub("E2E Auction Retry Workflow FC", auctionRetryPlayers),
]);

const ratingExplanationMatch = await Match.create({
  // Real date-only match records use a canonical UTC day, not the runner instant.
  date: new Date(clubDateKey() + "T12:00:00Z"),
  name: "E2E Rating Explanation Match",
  teamA: { label: "E2E Rating Side A", score: 1 },
  teamB: { label: "E2E Rating Side B", score: 0 },
  participants: [
    {
      player: new mongoose.Types.ObjectId(basePlayers[0].id),
      team: "A",
      performanceCodes: [],
      rating: 7.3,
      defensivePerformance: 6.5,
      ratingSystem: "gg-v3",
      ownGoals: 0,
    },
    {
      player: new mongoose.Types.ObjectId(basePlayers[1].id),
      team: "B",
      performanceCodes: [],
      rating: 5.7,
      defensivePerformance: 6.0,
      ratingSystem: "gg-v3",
      ownGoals: 0,
    },
  ],
  events: [{ player: new mongoose.Types.ObjectId(basePlayers[0].id), type: "goal" }],
});

await User.create({
  firebaseUid: "e2e-unlinked-profile-account",
  name: "E2E Unlinked Profile Account",
  email: "e2e-unlinked-profile-account@test.invalid",
});

const ratingDisputeReporter = await User.create({
  firebaseUid: `e2e-test:viewer:${basePlayers[1].id}`,
  name: "E2E Dispute Reporter",
  email: "e2e-rating-dispute-reporter@test.invalid",
  profileImage: "",
  role: "viewer",
  accessRequest: "none",
  playerProfile: new mongoose.Types.ObjectId(basePlayers[1].id),
});
await RatingDispute.create({
  match: ratingExplanationMatch._id,
  player: new mongoose.Types.ObjectId(basePlayers[1].id),
  submittedBy: ratingDisputeReporter._id,
  category: "match-rating",
  message: "Please review this seeded defensive and match rating concern.",
  status: "pending",
  open: true,
  snapshot: {
    matchId: String(ratingExplanationMatch._id),
    matchName: ratingExplanationMatch.name,
    matchDate: ratingExplanationMatch.date,
    playerId: basePlayers[1].id,
    playerName: basePlayers[1].name,
    formulaVersion: "gg-v3",
    stored: { matchRating: 5.7, defensiveRating: 6.0, ratingSystem: "gg-v3", performanceCodes: [] },
    calculated: { matchRating: 5.7, defensiveRating: 6.0 },
    score: { teamA: { label: "E2E Rating Side A", goals: 1 }, teamB: { label: "E2E Rating Side B", goals: 0 } },
    capturedAt: new Date(),
  },
  history: [{
    actorUserId: ratingDisputeReporter._id,
    actorName: ratingDisputeReporter.name,
    action: "submitted",
    fromStatus: "",
    toStatus: "pending",
    note: "Seeded isolated browser fixture.",
  }],
});

const adminApplicationMembers = adminOperationsPlayers.map(player => new mongoose.Types.ObjectId(player.id));
await ClubFormationApplication.create({
  founderPlayerId: adminApplicationMembers[0],
  memberIds: adminApplicationMembers,
  memberApprovals: adminApplicationMembers.map(playerId => ({ playerId, status: "accepted", respondedAt: new Date() })),
  proposedName: "E2E Operations Review FC",
  proposedNameNormalized: "e2e operations review fc",
  details: "A dedicated isolated application for testing the administrator operations queue.",
  captainCandidates: adminApplicationMembers.slice(0, 2),
  captainVotes: adminApplicationMembers.map(voterPlayerId => ({ voterPlayerId, candidatePlayerId: adminApplicationMembers[0] })),
  electedCaptainIds: [adminApplicationMembers[0]],
  detailsApprovedBy: [adminApplicationMembers[0]],
  status: "pendingAdminApproval",
});

if (process.env.V42_COMMUNITIES === "true") {
  const { inWorkspace } = await import("../../server/config/workspaceModels.js");
  const { default: ClubMatch } = await import("../../server/models/clubs/ClubMatch.js");
  const { clubDateStartUtc } = await import("../../server/config/clubsRules.js");
  app.post("/__fixtures/communities/:community/played-fixture", async (req, res) => {
    if (req.get("X-E2E-Test-Token") !== process.env.E2E_TEST_AUTH_SECRET ||
        !/^[a-f0-9]{64}$/.test(req.params.community) ||
        !mongoose.isValidObjectId(req.body?.fixtureId) ||
        !/^\d{4}-\d{2}-\d{2}$/.test(req.body?.date)) return res.sendStatus(404);
    return inWorkspace(req.params.community, async () => {
      const fixture = await ClubMatch.findOne({ _id: req.body.fixtureId, status: "accepted" });
      if (!fixture) return res.sendStatus(404);
      const scheduledAt = clubDateStartUtc(req.body.date);
      fixture.set({ scheduledAt, fixtureDate: req.body.date });
      await fixture.save();
      await ClubContract.updateMany({
        clubId: { $in: [fixture.clubAId, fixture.clubBId] },
      }, { $min: { startAt: scheduledAt } });
      return res.sendStatus(204);
    });
  });
}

const server = app.listen(5000, "127.0.0.1", () => {
  console.log("GG Matchday isolated Playwright API ready on port 5000");
});

let closing = false;
async function shutdown(signal) {
  if (closing) return;
  closing = true;
  console.log(`Stopping Playwright API server (${signal})`);
  closeLiveData();
  server.close(async () => {
    await Promise.allSettled([mongoose.disconnect(), disconnectClubsDatabase()]);
    await database.stop();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.once("SIGINT", () => void shutdown("SIGINT"));
process.once("SIGTERM", () => void shutdown("SIGTERM"));
