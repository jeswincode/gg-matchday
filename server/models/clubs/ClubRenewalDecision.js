import { workspaceModel } from "../../config/workspaceModels.js";
import mongoose from "mongoose";
import { getClubsConnection } from "../../config/clubsDatabase.js";

const clubRenewalDecisionSchema = new mongoose.Schema(
  {
    clubId: { type: mongoose.Schema.Types.ObjectId, ref: "Club", required: true, index: true },
    boundaryAt: { type: Date, required: true, index: true },
    retainedPlayerIds: { type: [{ type: mongoose.Schema.Types.ObjectId, ref: "Player", required: true }], required: true },
    captainApprovalIds: { type: [{ type: mongoose.Schema.Types.ObjectId, ref: "Player" }], default: [] },
    status: { type: String, enum: ["pendingCaptainApproval", "applied", "cancelled"], default: "pendingCaptainApproval", index: true },
    rosterVersion: String,
    revision: Number,
    previousAttempts: { type: [mongoose.Schema.Types.Mixed], default: undefined },
    appliedAt: { type: Date, default: null },
  },
  { timestamps: true, collection: "clubRenewalDecisions" },
);

clubRenewalDecisionSchema.index({ clubId: 1, boundaryAt: 1 }, { unique: true });

export default workspaceModel(getClubsConnection().model("ClubRenewalDecision", clubRenewalDecisionSchema));