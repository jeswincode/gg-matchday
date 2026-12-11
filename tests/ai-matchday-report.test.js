import assert from "node:assert/strict";
import { mock, test } from "node:test";

test("Gemini receives recorded standouts and the report keeps its paragraphs", async () => {
  const savedKey = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = "fixture-only";
  const create = mock.fn(async () => ({ output_text: JSON.stringify({
    headline: "Blue and Gold share a close result",
    summary: "Blue drew 2–2 with Gold.",
    body: "Blue and Gold finished 2–2.\n\nAva and Bea were joint top scorers. Ava led the assists.",
    icon: "⚽",
  }) }));
  const provider = mock.module("@google/genai", { exports: { GoogleGenAI: class { interactions = { create }; } } });
  try {
    const { generateMatchNews } = await import("../server/services/aiNews.js");
    const ava = { _id: "ava", name: "Ava" };
    const bea = { _id: "bea", name: "Bea" };
    const match = {
      _id: "match-fixture", teamA: { label: "Blue", score: 2 }, teamB: { label: "Gold", score: 2 },
      participants: [{ player: ava, team: "A" }, { player: bea, team: "B" }],
      events: [{ type: "goal", player: ava }, { type: "goal", player: bea }, { type: "assist", player: "ava" }],
      votingClosed: false, motmWinner: "bea",
    };
    const result = await generateMatchNews(match);
    const readFacts = call => JSON.parse(call.arguments[0].input.split("Verified facts:\n\n")[1]);
    const facts = readFacts(create.mock.calls[0]);
    assert.deepEqual(facts.topScorers, [{ name: "Ava", count: 1 }, { name: "Bea", count: 1 }]);
    assert.deepEqual(facts.topAssisters, [{ name: "Ava", count: 1 }]);
    assert.equal(facts.playerOfTheMatch, null);
    assert.equal(result.generatedBy, "gemini");
    assert.equal(result.body.split("\n\n").length, 2);

    await generateMatchNews({ ...match, votingClosed: true });
    assert.equal(readFacts(create.mock.calls[1]).playerOfTheMatch, "Bea");
  } finally {
    provider.restore();
    if (savedKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = savedKey;
  }
});
