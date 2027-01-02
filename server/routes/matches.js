import { createHash } from "node:crypto";
import { hasAdminRoleAuthority } from "../services/adminIdentityPolicy.js";
import { planVotedAssistCorrection } from "../services/votedAssistCorrection.js";
import { reviewCorrection } from "../services/clubCorrections.js";
import { detectMatch, resolveRecord } from "../services/matchClassification.js";
import { prepareMatch } from "../services/validation.js";
import { scheduleHistory } from "../services/history.js";
import { normalizeMatchScores } from "../services/statistics.js";
import { preservesLegacyStoredScore } from "../services/validation.js";
import Vote from "../models/Vote.js";
import express from "express";

import Match from "../models/Match.js";
import Player from "../models/Player.js";
import News from "../models/News.js";
import { buildFallbackMatchNews } from "../services/matchNews.js";
import { calculateGGParticipantRatings } from "../services/ratings/match.js";
import { refreshPlayerAttributes } from "../services/playerAttributes.js";
import { rebuildPlayerStatistics } from "../services/persistedStatistics.js";
import { getClubsWorkspaceConnection } from "../config/clubsDatabase.js";
import { clubsIntegrationConfigured, enqueueClubSyncJob, enqueueClubSyncJobForOutbox, syncMainMatchToClubs } from "../services/clubsSync.js";
import ClubMatch from "../models/clubs/ClubMatch.js";
import mongoose from "mongoose";
import { validateBookedFixtureResult } from "../services/clubsMatchSync.js";
import { clubDateKey } from "../config/clubsRules.js";
import { membershipRosterRequired } from "../services/communityPlatform.js";
import { memberRosterIds } from "../services/workspaceAccounts.js";

import {
  requireAuth,
  requireEditor, requireAdmin,
} from "../middleware/auth.js";

import {
  generateMatchNews,
} from "../services/aiNews.js";

const router = express.Router();

async function hasLinkedClubMatch(mainMatchId, { settledOnly = false } = {}) {
  const connection = getClubsWorkspaceConnection();
  if (connection.readyState !== 1) return null;
  return Boolean(await ClubMatch.exists({ mainMatchId, ...(settledOnly ? { settlementStatus: "settled" } : {}) }));
}

function ensureClubsMutationSafety(res) {
  if (!clubsIntegrationConfigured()) return true;
  if (getClubsWorkspaceConnection().readyState !== 1) {
    res.status(503).json({ message: "Clubs data is temporarily unavailable. Match edits/deletions are blocked until Clubs synchronization is healthy." });
    return false;
  }
  return true;
}

async function syncClubsOrQueue(mainMatch) {
  if (!clubsIntegrationConfigured() || mainMatch.classification?.clubMatch === false) return { pending: false };
  try {
    const result = await syncMainMatchToClubs(mainMatch);
    return { pending: false, result };
  } catch (error) {
    const message = error?.message || "Clubs synchronization failed.";
    if (mainMatch.clubSyncPending) await enqueueClubSyncJobForOutbox(mainMatch._id, message);
    else await enqueueClubSyncJob(mainMatch._id, message);
    console.error("Clubs match synchronization pending.", { errorName: error?.name || "Error" });
    return { pending: true };
  }
}

// ==================================================
// VALIDATION
// ==================================================

async function validateMatchData(body, { allowLegacyStoredScore = false, previousParticipants = [] } = {}) {
  const {
    teamA,
    teamB,
    participants = [],
    events = [],
  } = body;

  if (!teamA || !teamB) {
    return "Both sides are required.";
  }

  const teamAScore = Number(teamA.score);
  const teamBScore = Number(teamB.score);

  if (
    !Number.isInteger(teamAScore) ||
    !Number.isInteger(teamBScore) ||
    teamAScore < 0 ||
    teamBScore < 0
  ) {
    return "Scores must be whole numbers 0 or higher.";
  }

  if (!Array.isArray(participants)) {
    return "Participants must be an array.";
  }

  if (!Array.isArray(events)) {
    return "Events must be an array.";
  }

  if (participants.length < 2) {
    return "At least two players must participate.";
  }

  const participantPlayerIds =
    participants.map((participant) =>
      String(participant.player)
    );

  const uniqueParticipantIds = [
    ...new Set(participantPlayerIds),
  ];

  if (
    participantPlayerIds.length !==
    uniqueParticipantIds.length
  ) {
    return "A player cannot appear on both sides in the same match.";
  }

  for (const participant of participants) {
    if (!["A", "B"].includes(participant.team)) {
      return "Every participant must belong to Side 1 or Side 2.";
    }
  }

  const validPlayers = await Player.find({
    _id: {
      $in: uniqueParticipantIds,
    },
  }).select("_id");

  if (
    validPlayers.length !==
    uniqueParticipantIds.length
  ) {
    return "One or more players do not exist.";
  }
  if (membershipRosterRequired()) {
    const retained = new Set(previousParticipants.map(participant => String(participant.player)));
    const additions = uniqueParticipantIds.filter(id => !retained.has(id));
    if (additions.length) {
      const members = await memberRosterIds();
      if (additions.some(id => !members.has(id))) return "Only community members can be added to a match.";
    }
  }

  const participantTeams = new Map(
    participants.map((participant) => [
      String(participant.player),
      participant.team,
    ])
  );

  for (const event of events) {
    if (
      !participantTeams.has(
        String(event.player)
      )
    ) {
      return "Every event must belong to a participating player.";
    }

    if (
      !["goal", "assist"].includes(event.type)
    ) {
      return "Invalid event type.";
    }

    if (
      event.minute !== null &&
      event.minute !== undefined
    ) {
      const minute = Number(
        event.minute
      );

      if (
        !Number.isInteger(minute) ||
        minute < 0 ||
        minute > 150
      ) {
        return "Match minutes must be between 0 and 150.";
      }
    }
  }

  const teamAGoals = events.filter(
    (event) =>
      event.type === "goal" &&
      participantTeams.get(
        String(event.player)
      ) === "A"
  ).length;

  const teamBGoals = events.filter(
    (event) =>
      event.type === "goal" &&
      participantTeams.get(
        String(event.player)
      ) === "B"
  ).length;

  // IMPORTANT:
  // The entered score must match
  // actual goal events.

  if (!allowLegacyStoredScore && teamAGoals !== teamAScore) {
    return `Side 1 score is ${teamAScore}, but ${teamAGoals} goal events were recorded.`;
  }

  if (!allowLegacyStoredScore && teamBGoals !== teamBScore) {
    return `Side 2 score is ${teamBScore}, but ${teamBGoals} goal events were recorded.`;
  }

  const totalGoals =
    teamAGoals +
    teamBGoals;

  const totalAssists =
    events.filter(
      (event) =>
        event.type === "assist"
    ).length;

  if (totalAssists > totalGoals) {
    return "Total assists cannot be greater than total goals.";
  }

  return null;
}

// ==================================================
// POPULATE MATCH
// ==================================================

async function populateMatch(match) {
  return match.populate([
    {
      path:
        "participants.player",
      select:
        "name profileImage",
    },
    {
      path:
        "events.player",
      select:
        "name profileImage",
    },
  ]);
}

// ==================================================
// FALLBACK NEWS
// ==================================================

async function createNewsForMatch(
  populatedMatch
) {
  try {
    const fallback =
      buildFallbackMatchNews(populatedMatch);

    const firstGoal =
      (
        populatedMatch.events ||
        []
      ).find(
        (event) =>
          event.type ===
          "goal"
      );

    // Save a fresh replacement before cleaning up the previous article.
    // If insert fails, the existing match report remains available.
    const news = await News.create({
      type: "match",
      match: populatedMatch._id,
      featuredPlayer: firstGoal?.player || null,
      headline: fallback.headline,
      summary: fallback.summary,
      body: fallback.body,
      icon: fallback.icon || "⚽",
      tags: ["match", "football"],
      generatedBy: "fallback",
    });
    await News.deleteMany({ match: populatedMatch._id, _id: { $ne: news._id } });

    console.log("📰 Fallback news created");

    /*
      IMPORTANT:
      Gemini runs in the background.
      It does NOT prevent the match
      or fallback article from appearing.
    */

    Promise.resolve()
      .then(async () => {
        try {
          const generated =
            await generateMatchNews(
              populatedMatch
            );

          if (
            generated.generatedBy ===
              "gemini" &&
            !generated.aiError
          ) {
            news.headline =
              generated.headline;

            news.summary =
              generated.summary;

            news.body =
              generated.body;

            news.icon =
              generated.icon ||
              "⚽";

            const updated = await News.updateOne(
              { _id: news._id, match: populatedMatch._id, generatedBy: "fallback" },
              { $set: {
                headline: generated.headline,
                summary: generated.summary,
                body: generated.body,
                icon: generated.icon || "⚽",
                generatedBy: "gemini",
              }},
            );

            if (updated.modifiedCount === 1) {
              console.log("🤖 News upgraded with Gemini");
            } else {
              console.log("ℹ️ Skipping stale Gemini news upgrade");
            }
          } else {
            console.log(
              "ℹ️ Keeping fallback news"
            );
          }
        } catch (error) {
          console.error(
            "Gemini upgrade failed:",
            error.message
          );
        }
      });

    return news;
  } catch (error) {
    console.error(
      "News creation failed:",
      error.message
    );

    return null;
  }
}

// ==================================================
// GET ALL MATCHES
// PUBLIC
// ==================================================

router.get(
  "/",
  async (
    req,
    res
  ) => {
    try {
      const matches =
        await Match.find()
          .populate(
            "participants.player",
            "name profileImage"
          )
          .populate(
            "events.player",
            "name profileImage"
          )
          .sort({date:-1,createdAt:-1})
          .skip(Math.max(0,(Number(req.query.page)||1)-1)*Math.min(100,Math.max(1,Number(req.query.limit)||50)))
          .limit(Math.min(100,Math.max(1,Number(req.query.limit)||50)));
      matches.forEach(normalizeMatchScores);

      res.json(
        matches
      );
    } catch (error) {
      console.error(
        "Error fetching matches:",
        error
      );

      res.status(
        500
      ).json({
        message:
          "Failed to fetch matches.",
      });
    }
  }
);

// ==================================================
// CREATE MATCH
// EDITOR / ADMIN ONLY
// ==================================================

router.post("/:id/correction", requireAuth, requireAdmin, async (req, res) => {
  if (!ensureClubsMutationSafety(res)) return;
  try {
    const result = await reviewCorrection(req.params.id, req.body, req.user._id);
    if (result.status === "Queued") await enqueueClubSyncJobForOutbox(req.params.id);
    res.json(result);
  } catch (error) { res.status(409).json({ message: error.message }); }
});

router.post("/detect", requireAuth, requireEditor, async (req, res) => {
  try { res.set("Cache-Control", "no-store").json(await detectMatch(req.body)); }
  catch (error) { res.status(400).json({ message: error.message }); }
});

// select:false does not hide private fields on newly created documents.
function publicRecord(match) {
  const record = match.toObject();
  delete record.submissionKey;
  delete record.submissionDigest;
  delete record.correction;
  delete record.corrections;
  return record;
}

async function acknowledgeRetry(res, submissionKey, digest) {
  const existing = await Match.findOne({ submissionKey }).select("+submissionDigest");
  if (!existing) return false;
  if (existing.submissionDigest !== digest) {
    res.status(409).json({ message: "This submission already recorded a different result. Check Matches before continuing." });
  } else {
    res.json({ match: publicRecord(existing), replayed: true, clubsSyncPending: Boolean(existing.clubSyncPending) });
  }
  return true;
}

// The core write has committed. A failed read or derived update must not
// prompt a duplicate submission or prevent the remaining refreshes.
async function confirmMatch(res, match, status, affectedPlayerIds) {
  let refreshPending = false;
  let news;
  let clubsSync;
  function delayed(step, error) {
    refreshPending = true;
    console.error("Post-save match refresh failed.", { step, errorName: error?.name });
  }
  try {
    news = await createNewsForMatch(await populateMatch(match));
    if (!news) refreshPending = true;
  } catch (error) { delayed("report", error); }
  scheduleHistory();
  try {
    await Promise.all([
      ...affectedPlayerIds.map(id => refreshPlayerAttributes(id)),
      rebuildPlayerStatistics(affectedPlayerIds),
    ]);
  } catch (error) { delayed("statistics", error); }
  try {
    clubsSync = await syncClubsOrQueue(match);
  } catch (error) { delayed("clubs", error); }
  return res.status(status).json({
    match: publicRecord(match), newsCreated: Boolean(news),
    ...(refreshPending ? { refreshPending } : {}),
    clubsSyncPending: Boolean(clubsSync?.pending ?? match.clubSyncPending),
    clubResult: clubsSync?.result?.source || "unlinked",
  });
}

router.post(
  "/",
  requireAuth,
  requireEditor,
  async (
    req,
    res
  ) => {
    let submissionKey, submissionDigest;
    try {
      if (req.body?.submissionId !== undefined) {
        const id = req.body.submissionId;
        if (typeof id !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
          return res.status(400).json({ message: "Invalid recording reference." });
        }
        // During startup the first recording can race the unique index build.
        // Mongoose caches this promise separately for each workspace model.
        try {
          await Match.init();
        } catch (error) {
          console.error("Match initialization failed.", { errorName: error?.name });
          return res.status(503).json({ message: "Match recording is temporarily unavailable. Keep this form open and retry shortly." });
        }
        // Match is workspace-scoped. Only this editor can replay the exact
        // request, checked before validation normalizes the labels and scores.
        submissionKey = req.user._id + ":" + id;
        submissionDigest = createHash("sha256").update(JSON.stringify(req.body)).digest("hex");
        if (await acknowledgeRetry(res, submissionKey, submissionDigest)) return;
      }
      try { prepareMatch(req.body); } catch (error) { return res.status(400).json({ message: error.message }); }
      const validationError =
        await validateMatchData(
          req.body
        );

      if (validationError) {
        return res
          .status(
            400
          )
          .json({
            message:
              validationError,
          });
      }

      const {
        date,
        name,
        teamA,
        teamB,
        events,
      } = req.body;

      const participants = calculateGGParticipantRatings(req.body.participants, events, req.body.teamA.score, req.body.teamB.score);
      const matchDate = date ? new Date(`${date}T12:00:00.000Z`) : new Date();
      const classification = await resolveRecord(req.body, res);
      if (!classification) return;
      const clubFixtureId = req.body.clubFixtureId;
      if (clubFixtureId) {
        if (!mongoose.isValidObjectId(clubFixtureId) || !classification.clubMatch) {
          return res.status(400).json({ message: "Check the booked sides and their contract dates." });
        }
        if (!clubsIntegrationConfigured() || getClubsWorkspaceConnection().readyState !== 1) {
          return res.status(503).json({ message: "Clubs is temporarily unavailable. Try recording this fixture again later." });
        }
        const problem = await validateBookedFixtureResult({ date: matchDate, teamA, teamB, participants }, clubFixtureId);
        if (problem) return res.status(409).json({ message: problem });
      }
      if (classification.clubMatch && clubDateKey(matchDate) > clubDateKey()) {
        return res.status(400).json({ message: "Use a current or past date to record a Club result." });
      }

      const match =
        await Match.create({
          ...(submissionKey ? { submissionKey, submissionDigest } : {}),
          date: matchDate,
          classification, clubSyncPending: classification.clubMatch,
          clubFixtureId: clubFixtureId || undefined,

          name:
            name?.trim() ||
            "Football Match",

          teamA: {
            label:
              teamA.label?.trim() ||
              "Team A",

            score:
              Number(
                teamA.score
              ),
          },

          teamB: {
            label:
              teamB.label?.trim() ||
              "Team B",

            score:
              Number(
                teamB.score
              ),
          },

          participants,
          events,
        });

      const affectedPlayerIds = [...new Set(participants.map(participant => String(participant.player)))];
      return confirmMatch(res, match, 201, affectedPlayerIds);
    } catch (error) {
      if (submissionKey && error?.code === 11000 && await acknowledgeRetry(res, submissionKey, submissionDigest)) return;
      if (error?.code === 11000 && error?.keyPattern?.clubFixtureId) {
        return res.status(409).json({ message: "This Club fixture already has a Match Record." });
      }
      console.error(
        "Error creating match:",
        error
      );

      res.status(
        500
      ).json({
        message:
          "Failed to create match.",
      });
    }
  }
);

// ==================================================
// EDIT MATCH
// EDITOR / ADMIN ONLY
// ==================================================

router.put(
  "/:id",
  requireAuth,
  requireEditor,
  async (
    req,
    res
  ) => {
    try {
      const previous = await Match.findById(req.params.id);
      if (!previous) return res.status(404).json({message:"Match not found."});
      if (req.body?.expectedUpdatedAt !== undefined && +new Date(req.body.expectedUpdatedAt) !== +previous.updatedAt) {
        return res.status(409).json({ message: "This match changed. Reopen it to review the latest result." });
      }
      if (!ensureClubsMutationSafety(res)) return;
      if (previous.votingClosed || previous.motmWinner || await Vote.exists({ match: previous._id })) {
        if (!hasAdminRoleAuthority({ role: req.user.role, emailVerified: req.firebaseUser?.email_verified,
          testOnly: req.firebaseUser?.testOnly === true, environment: process.env.NODE_ENV })) {
          return res.status(409).json({ message: "Matches with votes are locked to preserve final votes and recognition." });
        }
        if (await hasLinkedClubMatch(previous._id)) {
          return res.status(409).json({ message: "Linked Club Matches require separate correction review." });
        }
        let plan;
        try { plan = planVotedAssistCorrection(previous.toObject(), req.body); }
        catch (error) { return res.status(409).json({ message: error.message }); }
        // Atomic, revision-checked append; neither recognition nor other match facts
        // are writable on this path. The private audit receipt records the correction.
        const corrected = await Match.findOneAndUpdate({ _id: previous._id, updatedAt: previous.updatedAt,
          voteVersion: previous.voteVersion, correction: null }, {
          $push: { events: plan.added, corrections: { kind: "missing-assist", actor: req.user._id,
            player: plan.playerId, previous: previous.updatedAt, at: new Date(), rating: plan.rating } },
          $set: { "participants.$[target].rating": plan.rating },
        }, { arrayFilters: [{ "target.player": plan.playerId }], returnDocument: "after", runValidators: true });
        if (!corrected) return res.status(409).json({ message: "This match changed. Reopen it to review the latest result." });
        return confirmMatch(res, corrected, 200, [String(plan.playerId)]);
      }
      const linkedSettled = await hasLinkedClubMatch(previous._id, { settledOnly: true });
      if (linkedSettled === true) {
        return res.status(409).json({ message: "This Match Record is locked because it has a linked Club Match. The Club Match must remain linked to its Match Record." });
      }
      try { prepareMatch(req.body, previous); } catch (error) { return res.status(400).json({ message: error.message }); }
      const validationError =
        await validateMatchData(
          req.body,
          { allowLegacyStoredScore: preservesLegacyStoredScore(req.body, previous), previousParticipants: previous.participants }
        );

      if (validationError) {
        return res
          .status(
            400
          )
          .json({
            message:
              validationError,
          });
      }

      // Apply the change only to the exact snapshot validated above.
      const priorPlayers = previous.participants.map(participant => String(participant.player));
      const match = previous;
      if (previous.updatedAt) match.$where = { updatedAt: previous.updatedAt };

      const {
        date,
        name,
        teamA,
        teamB,
        events,
      } = req.body;

      const participants = calculateGGParticipantRatings(req.body.participants, events, req.body.teamA.score, req.body.teamB.score);

      const matchDate = date ? new Date(`${date}T12:00:00.000Z`) : match.date;
      const classification = await resolveRecord(req.body, res);
      if (!classification) return;
      if (match.clubFixtureId && (JSON.stringify(classification.clubs) !== JSON.stringify(match.classification?.clubs) ||
          +matchDate !== +match.date)) return res.status(409).json({ message: "Preserve the booked fixture date and sides." });
      match.classification = classification;
      match.clubSyncPending = classification.clubMatch;
      if (classification.clubMatch && clubDateKey(matchDate) > clubDateKey()) {
        return res.status(400).json({ message: "Use a current or past date to record a Club result." });
      }
      match.date = matchDate;

      match.name =
        name?.trim() ||
        "Football Match";

      match.teamA = {
        label:
          teamA.label?.trim() ||
          "Team A",

        score:
          Number(
            teamA.score
          ),
      };

      match.teamB = {
        label:
          teamB.label?.trim() ||
          "Team B",

        score:
          Number(
            teamB.score
          ),
      };

      match.participants =
        participants;

      match.events =
        events;

      await match.save();

      const affectedPlayerIds = [...new Set([
        ...priorPlayers,
        ...(participants || []).map(participant => String(participant.player)),
      ])];

      return confirmMatch(res, match, 200, affectedPlayerIds);
    } catch (error) {
      if (error?.name === "DocumentNotFoundError" || error?.name === "VersionError") {
        return res.status(409).json({ message: "This match changed. Reopen it to review the latest result." });
      }
      console.error(
        "Error updating match:",
        error
      );

      res.status(
        500
      ).json({
        message:
          "Failed to update match.",
      });
    }
  }
);

// ==================================================
// DELETE MATCH
// EDITOR / ADMIN ONLY
// ==================================================

router.delete(
  "/:id",
  requireAuth,
  requireEditor,
  async (
    req,
    res
  ) => {
    try {
      if (!ensureClubsMutationSafety(res)) return;
      if (await Vote.exists({match:req.params.id})) return res.status(409).json({message:"Matches with votes cannot be deleted."});
      const linked = await hasLinkedClubMatch(req.params.id);
      if (linked === true) {
        return res.status(409).json({ message: "This Match Record cannot be deleted because it has a linked Club Match. The Club Match must remain linked to its Match Record." });
      }
      const match =
        await Match.findByIdAndDelete(
          req.params.id
        );

      if (!match) {
        return res
          .status(
            404
          )
          .json({
            message:
              "Match not found.",
          });
      }

      // Remove news tied to this match, then rebuild affected player snapshots
      // because deleting history can lower Career/Current OVR.
      await News.deleteMany({
        match:
          match._id,
      });

      try {
        const affectedPlayerIds = [...new Set((match.participants || []).map(participant => String(participant.player)))];
        await Promise.all([
          Promise.all(affectedPlayerIds.map(playerId => refreshPlayerAttributes(playerId))),
          rebuildPlayerStatistics(affectedPlayerIds),
        ]);
      } catch (ovrError) {
        console.error("Player OVR snapshot refresh after deletion failed:", ovrError);
      }

      scheduleHistory();
      res.json({
        message:
          "Match deleted.",
      });
    } catch (error) {
      console.error(
        "Error deleting match:",
        error
      );

      res.status(
        500
      ).json({
        message:
          "Failed to delete match.",
      });
    }
  }
);

export default router;
