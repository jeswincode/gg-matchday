import mongoose from "mongoose";
import { workspaceModel } from "../config/workspaceModels.js";

// No videos, account credentials, or cross-workspace references. Source is
// frozen once per season; personalized story payloads are frozen on demand.
const schema = new mongoose.Schema({
  year: { type: Number, required: true },
  viewer: { type: String, required: true },
  payload: { type: mongoose.Schema.Types.Mixed, required: true },
  schemaVersion: { type: Number, required: true, default: 1 },
}, { timestamps: { createdAt: true, updatedAt: false }, minimize: false });
schema.index({ year: 1, viewer: 1 }, { unique: true });
export default workspaceModel(mongoose.model("WrappedSnapshot", schema));
