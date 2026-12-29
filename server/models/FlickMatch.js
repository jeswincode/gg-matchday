import mongoose from "mongoose";
import { workspaceModel } from "../config/workspaceModels.js";

const schema = new mongoose.Schema({
  _id: String, participants: { type: [String], required: true }, names: [String],
  mode: { type: String, enum: ["solo", "duel"], required: true },
  practice: Boolean, rulesVersion: Number, status: { type: String, enum: ["invited", "active", "complete", "cancelled"], required: true },
  state: mongoose.Schema.Types.Mixed, events: [mongoose.Schema.Types.Mixed],
  seq: { type: Number, default: 0 }, readyAt: Number, deadline: Number, pausedAt: { type:Number, default:null },
  createdAt: Date, expiresAt: Date, saved: { type: Boolean, default: false },
}, { versionKey: false, collection: "flick_match_sessions" });
schema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
schema.index({ participants: 1, status: 1, expiresAt: 1 });
export default workspaceModel(mongoose.model("FlickMatch", schema));
