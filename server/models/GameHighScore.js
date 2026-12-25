import mongoose from "mongoose";
import { workspaceModel } from "../config/workspaceModels.js";

// One persistent record per player/game within the existing community storage
// namespace. No user profile, old scores, run log, or game-specific stats.
const schema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, required: true },
  gameId: { type: String, required: true, maxlength: 64 },
  score: { type: Number, required: true, min: 0, validate: Number.isSafeInteger },
}, { versionKey: false, collection: "game_high_scores" });
schema.index({ userId: 1, gameId: 1 }, { unique: true });
schema.index({ gameId: 1, score: -1, userId: 1 });
export default workspaceModel(mongoose.model("GameHighScore", schema));
