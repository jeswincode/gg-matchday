import assert from "node:assert/strict";
import { once } from "node:events";
import test from "node:test";
import mongoose from "mongoose";
import { MongoMemoryReplSet } from "mongodb-memory-server";

test("Ballers presence counts each signed-in account once and excludes expired heartbeats", async t => {
  process.env.NODE_ENV = "test";
  process.env.V42_COMMUNITIES = "true";
  process.env.E2E_TEST_AUTH_SECRET = "gg-matchday-presence-fixture";
  const mongo = await MongoMemoryReplSet.create({ binary: { version: "8.2.6" }, replSet: { count: 1 } });
  let server;
  t.after(async () => {
    if (server?.listening) {
      server.close();
      await once(server, "close");
    }
    await mongoose.disconnect();
    await mongo.stop();
  });
  await mongoose.connect(mongo.getUri("gg-ballers-presence-test"));
  const { prepareCommunityPlatform } = await import("../server/services/communityPlatform.js");
  await prepareCommunityPlatform();
  const { default: app } = await import("../server/app.js");
  server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const endpoint = "http://127.0.0.1:" + server.address().port + "/api/presence";
  const headers = role => ({
    "X-E2E-Test-Token": process.env.E2E_TEST_AUTH_SECRET,
    "X-E2E-Test-Role": role,
  });
  const count = async (method = "GET", authHeaders) => {
    const response = await fetch(endpoint, { method, headers: authHeaders });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("cache-control"), "no-store");
    const data = await response.json();
    assert.deepEqual(Object.keys(data).sort(), ["count", "windowSeconds"]);
    assert.equal(data.windowSeconds, 75);
    return data.count;
  };
  assert.equal(await count(), 0);
  assert.equal((await fetch(endpoint, { method: "POST" })).status, 401);
  await Promise.all([count("POST", headers("viewer")), count("POST", headers("viewer"))]);
  assert.equal(await count(), 1);
  assert.equal(await count("POST", headers("editor")), 2);
  const presence = mongoose.connection.db.collection("platform_live_presence");
  assert.ok((await presence.indexes()).some(index => index.key.expiresAt === 1 && index.expireAfterSeconds === 0));
  await presence.updateMany({}, { $set: { expiresAt: new Date(Date.now() - 1000) } });
  assert.equal(await count(), 0);
  assert.equal(await count("POST", headers("viewer")), 1);
});
