import mongoose from "mongoose";
import { workspaceModel } from "../config/workspaceModels.js";

// One cumulative row for a solo player or unordered human pairing.
// Short-lived idempotency keys protect retrying accepted results; no score history.
const schema = new mongoose.Schema({
  _id: String, mode: { type: String, enum: ["solo", "duel"], required: true },
  players: [String], wins: { type: [Number], default: [0, 0] },
  recent: [{ _id: false, id: String, at: Date }],
}, { versionKey: false, collection: "flick_standings" });
schema.index({ mode: 1, players: 1 });
export default workspaceModel(mongoose.model("FlickStanding", schema));
