import mongoose from "mongoose";
import { workspaceModel } from "../config/workspaceModels.js";

// Ephemeral verification session, shared by future arcade games. No input
// recording or score history is stored; the TTL removes completed sessions too.
const schema = new mongoose.Schema({
  _id: { type: String, required: true },
  userId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
  gameId: { type: String, required: true },
  version: { type: Number, required: true },
  seed: { type: Number, required: true },
  issuedAt: { type: Date, required: true },
  expiresAt: { type: Date, required: true },
  acceptedScore: { type: Number, default: null },
}, { versionKey: false, collection: "game_run_sessions" });
schema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
schema.index({ userId: 1, gameId: 1, issuedAt: -1 });
export default workspaceModel(mongoose.model("GameRunSession", schema));
