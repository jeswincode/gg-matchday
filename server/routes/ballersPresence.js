import { createHash } from "node:crypto";
import express from "express";
import mongoose from "mongoose";
import { requireAuth } from "../middleware/auth.js";
import { communitiesEnabled, verifiedCommunityIdentity } from "../services/communityPlatform.js";

const router = express.Router();
const windowSeconds = 75;
const indexes = new WeakMap();

function presenceCollection() {
  return mongoose.connection.db.collection("platform_live_presence");
}

function ensureExpiryIndex(collection) {
  const db = mongoose.connection.db;
  if (!indexes.has(db)) {
    const ready = collection.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }).catch(error => {
      indexes.delete(db);
      throw error;
    });
    indexes.set(db, ready);
  }
  return indexes.get(db);
}

async function sendCount(res) {
  const count = await presenceCollection().countDocuments({ expiresAt: { $gt: new Date() } });
  return res.json({ count, windowSeconds });
}

router.use((_req, res, next) => {
  res.set("Cache-Control", "no-store");
  if (!communitiesEnabled()) return res.sendStatus(404);
  next();
});

router.get("/", (_req, res) => sendCount(res));
router.post("/", requireAuth, async (req, res) => {
  if (!verifiedCommunityIdentity(req)) return res.sendStatus(403);
  const collection = presenceCollection();
  await ensureExpiryIndex(collection);
  const _id = createHash("sha256").update(req.firebaseUser.uid).digest("hex");
  const expiresAt = new Date(Date.now() + windowSeconds * 1000);
  try {
    await collection.updateOne({ _id }, { $max: { expiresAt } }, { upsert: true });
  } catch (error) {
    if (error?.code !== 11000) throw error;
    await collection.updateOne({ _id }, { $max: { expiresAt } });
  }
  return sendCount(res);
});

export default router;
