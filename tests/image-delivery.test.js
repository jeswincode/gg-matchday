import assert from "node:assert/strict";
import test from "node:test";
import { cloudinaryImageUrl } from "../src/lib/imageDelivery.js";

const avatar = "https://res.cloudinary.com/team/image/upload/v1/players/avatar.png";
test("a mobile avatar uses a DPR-aware, bounded URL before the browser requests it", () => {
  const image = cloudinaryImageUrl(avatar, 128);
  assert.equal(image, "https://res.cloudinary.com/team/image/upload/f_auto,q_auto,dpr_auto,c_limit,w_128/v1/players/avatar.png");
  // The legacy observer will see an already optimized URL and leave it alone.
  assert.equal(cloudinaryImageUrl(image, 1200), image);
});

test("existing optimized, signed and non-Cloudinary image URLs are untouched", () => {
  for (const source of [
    avatar.replace("upload/", "upload/q_auto,w_300/"),
    avatar.replace("upload/", "upload/s--abcdef12--/"),
    avatar + "?__cld_token__=example",
    avatar.replace("res.cloudinary.com", "not-res.cloudinary.com"),
    "https://images.example.test/player.png",
    "/avatars/player.png",
    "data:image/png;base64,AA==",
    "",
    null,
  ]) assert.equal(cloudinaryImageUrl(source, 128), source);
});
