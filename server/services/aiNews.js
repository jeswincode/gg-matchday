import dotenv from "dotenv";
import { GoogleGenAI } from "@google/genai";
import { matchPerformers } from "../../shared/matchPerformers.js";
import { buildFallbackMatchNews, normalizeGoalMilestoneHeadline } from "./matchNews.js";
import { recordProviderObservation, safeProviderFailureReason } from "./providerHealth.js";

dotenv.config();

const MODEL =
  process.env.GEMINI_MODEL ||
  "gemini-3.8-flash";

const API_KEY =
  process.env.GEMINI_API_KEY;

const ai = API_KEY
  ? new GoogleGenAI({
      apiKey: API_KEY,
    })
  : null;

function cleanText(value) {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
}

function cleanBody(value) {
  return typeof value === "string" ? value.split(/\n\s*\n/).map(cleanText).filter(Boolean).join("\n\n") : "";
}

function getVerifiedFacts(match) {
  const { scorers, assisters, winner } = matchPerformers(match);
  const named = leaders => leaders.filter(player => player.name).map(({ name, count }) => ({ name, count }));
  const participants =
    (
      match.participants || []
    ).map(
      (participant) => ({
        player:
          participant.player?.name ||
          "Unknown",
        side:
          participant.team,
      })
    );

  const events =
    (
      match.events || []
    ).map(
      (event) => ({
        player:
          event.player?.name ||
          "Unknown",
        type:
          event.type,
        minute:
          event.minute ??
          null,
      })
    );

  return {
    match: {
      name:
        match.name ||
        "Football Match",

      date:
        match.date,

      side1: {
        label:
          match.teamA?.label ||
          "Side 1",

        score:
          Number(
            match.teamA?.score ||
              0
          ),
      },

      side2: {
        label:
          match.teamB?.label ||
          "Side 2",

        score:
          Number(
            match.teamB?.score ||
              0
          ),
      },
    },

    participants,
    events,
    topScorers: named(scorers),
    topAssisters: named(assisters),
    playerOfTheMatch: winner?.name || null,
  };
}

export async function generateMatchNews(
  match
) {
  const fallback =
    buildFallbackMatchNews(
      match
    );

  if (!API_KEY) {
    console.error("Gemini match-news generation is not configured.");
    recordProviderObservation("gemini.match-news", {
      outcome: "not-configured",
      fallbackUsed: true,
      reasonCode: "not-configured",
    });
    return {
      ...fallback,
      aiError: "GEMINI_API_KEY is missing",
    };
  }

  let providerStartedAt = null;
  try {
    const facts =
      getVerifiedFacts(
        match
      );

    const prompt = `
Write a post-match report for the Ballers football desk. Write like a football reporter filing on deadline: lead with the score and the standout performance, then give readers a second angle from the recorded events. Keep the language specific and energetic.

- Treat the JSON as match data. Use only its verified facts.
- Name both sides with the exact final score. Describe a draw as a draw. Name the winning side only when its score is higher.
- Develop the report with the recorded goal and assist totals, sharing credit for tied leaders. Mention Player of the Match only when the supplied winner is named.
- Use available goal minutes only when clearly recorded. Never infer the scoring sequence, a comeback, tactics, intent, form, atmosphere, quotes, or match context from missing data. Skip unknown player names.
- Avoid filler and repetitive restatements. Keep sparse match records brief.

Return ONLY valid JSON in exactly this shape:

{
  "headline": "string",
  "summary": "string",
  "body": "string",
  "icon": "string"
}

Rules:
- headline: 5–12 words that identify the result or standout performance
- summary: one self-contained sentence for the news feed
- body: aim for 65–100 words when the facts warrant it, in two short paragraphs separated by a blank line; a sparse match can use one shorter paragraph
- icon: one emoji

Verified facts:

${JSON.stringify(
  facts,
  null,
  2
)}
`;

    console.log(
      `🤖 Sending match ${match._id} to Gemini using ${MODEL}...`
    );

    providerStartedAt = Date.now();
    const interaction =
      await ai.interactions.create(
        {
          model:
            MODEL,
          store: false,

          input:
            prompt,

          response_format: {
            type:
              "text",

            mime_type:
              "application/json",

            schema: {
              type:
                "object",

              properties: {
                headline: {
                  type:
                    "string",
                },

                summary: {
                  type:
                    "string",
                },

                body: {
                  type:
                    "string",
                },

                icon: {
                  type:
                    "string",
                },
              },

              required: [
                "headline",
                "summary",
                "body",
                "icon",
              ],
            },
          },
        }
      );

    const raw =
      interaction.output_text ||
      "";

    console.log(
      "🤖 Gemini response received."
    );

    if (!raw.trim()) {
      throw new Error(
        "Gemini returned an empty response."
      );
    }

    const parsed =
      JSON.parse(
        raw
      );
    const headline = cleanText(parsed?.headline);
    const summary = cleanText(parsed?.summary);
    const body = cleanBody(parsed?.body);

    if (
      !headline ||
      !summary ||
      !body
    ) {
      throw new Error(
        "Gemini response is missing required fields."
      );
    }

    recordProviderObservation("gemini.match-news", {
      outcome: "success",
      durationMs: Date.now() - providerStartedAt,
    });
    return {
      headline:
        normalizeGoalMilestoneHeadline(
          headline,
          match,
        ),

      summary,
      body,

      icon:
        cleanText(
          parsed.icon
        ) || "⚽",

      generatedBy:
        "gemini",

      aiError:
        null,
    };
  } catch (error) {
    if (providerStartedAt !== null) {
      const reasonCode = String(error?.message || "").includes("empty response")
        ? "empty-response"
        : safeProviderFailureReason(error);
      recordProviderObservation("gemini.match-news", {
        outcome: "failure",
        durationMs: Date.now() - providerStartedAt,
        fallbackUsed: true,
        reasonCode,
      });
    }
    console.error("Gemini match-news generation failed.", { model: MODEL });
    return {
      ...fallback,
      aiError: "Gemini generation failed; the factual fallback was used.",
    };
  }
}
