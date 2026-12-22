import { workspaceModel } from "../../config/workspaceModels.js";
import mongoose from "mongoose";
import { getClubsConnection } from "../../config/clubsDatabase.js";

const clubMatchSchema = new mongoose.Schema(
  {
    clubAId: { type: mongoose.Schema.Types.ObjectId, ref: "Club", required: true, index: true },
    clubBId: { type: mongoose.Schema.Types.ObjectId, ref: "Club", required: true, index: true },
    requestedByClubId: { type: mongoose.Schema.Types.ObjectId, ref: "Club", default: null },
    // Canonical Club Match scheduling value. It is date-only (YYYY-MM-DD).
    fixtureDate: { type: String, default: null, match: /^\d{4}-\d{2}-\d{2}$/ },
    // Canonical timestamp for date-only fixtures: midnight Asia/Kolkata (UTC+05:30).
    scheduledAt: { type: Date, required: true },
    source: { type: String, enum: ["booked", "unbooked"], default: "booked", index: true },
    captainResponses: [{
      captainId: { type: mongoose.Schema.Types.ObjectId, ref: "Player", required: true },
      decision: { type: String, enum: ["accept", "decline"], required: true },
      _id: false,
    }],
    responseDecision: { type: String, enum: ["accept", "decline"], default: null },
    lineups: [{
      clubId: { type: mongoose.Schema.Types.ObjectId, ref: "Club", required: true },
      playerIds: [{ type: mongoose.Schema.Types.ObjectId, ref: "Player" }],
      approvals: [{ type: mongoose.Schema.Types.ObjectId, ref: "Player" }],
      confirmed: { type: Boolean, default: false },
      _id: false,
    }],
    correctionReceipt: { type: mongoose.Schema.Types.Mixed, select: false },
    lineupVersion: { type: Number, default: 0 },
    status: {
      type: String,
      enum: ["requested", "accepted", "declined", "cancelled", "completed"],
      default: "requested",
      index: true,
    },
    mainMatchId: { type: mongoose.Schema.Types.ObjectId },
    winnerClubId: { type: mongoose.Schema.Types.ObjectId, ref: "Club", default: null },
    clubAScore: { type: Number, min: 0, default: null },
    clubBScore: { type: Number, min: 0, default: null },
    settlementStatus: { type: String, enum: ["pending", "settled"], default: "pending", index: true },
    settlementAt: { type: Date, default: null },
    prediction: {
      clubAPercent: { type: Number, min: 0, max: 100, default: null },
      clubBPercent: { type: Number, min: 0, max: 100, default: null },
      generatedAt: { type: Date, default: null },
    },
  },
  { timestamps: true, collection: "clubMatches", optimisticConcurrency: true },
);

clubMatchSchema.index({ clubAId: 1, clubBId: 1, scheduledAt: 1 });
clubMatchSchema.index({ fixtureDate: 1 }, {
  unique: true,
  partialFilterExpression: {
    fixtureDate: { $type: "string" },
    source: "booked",
    status: { $in: ["requested", "accepted", "completed"] },
  },
});
clubMatchSchema.index({ mainMatchId: 1 }, { unique: true, sparse: true });

export default workspaceModel(getClubsConnection().model("ClubMatch", clubMatchSchema));
