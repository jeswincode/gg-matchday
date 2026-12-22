import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

test("retired entry posters and template assets stay removed", () => {
  assert.deepEqual(fs.readdirSync("public").filter(file => file.startsWith("enter-matchday")), []);
  for (const file of ["src/App.css", "src/assets/react.svg", "src/assets/vite.svg", "src/assets/hero.png", "src/components/StartupExperience.jsx"]) {
    assert.equal(fs.existsSync(file), false, file);
  }
});
