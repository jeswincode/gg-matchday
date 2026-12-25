// DB-independent UI harness: real mobile dock, Companion stage, and game
// components, with HTTP endpoints intercepted by the Playwright test.
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "../../src/index.css";
import "../../src/features/ballers/ballers-entry.css";
import "../../src/features/matchday/matchday.css";
import "../../src/features/matchday/matchday-journal.css";
import "../../src/features/ballers/mobile-product.css";
import "../../src/features/companion/companion.css";
import { BallersMobileDock } from "../../src/features/matchday/MatchdayShell";
import CompanionStage from "../../src/features/companion/CompanionStage";
const gold = new URLSearchParams(location.search).get("theme") === "gold";
document.documentElement.dataset.accent = gold ? "gold" : "pitch";
const account = { id: "test-player", name: "Test Player", companion: { kit: "signature", character: "original", style: "striker", complexion: "sand" } };
createRoot(document.getElementById("root")).render(<StrictMode>
  <main className="bl-matchday-shell" data-companion-world="" data-ballers-signed-in-dock="" style={{ minHeight: "100vh", background: "#090a0c", color: "#eee" }}>
    <h1 style={{ padding:24, font:"54px Ballers Display" }}>BALLERS</h1>
    <section style={{ padding: 24 }}>Test workflow: existing mobile dock and actual Companion.</section>
    <BallersMobileDock active="home" signedIn navigate={() => {}} onAccount={() => {}} swipe={false} />
    <CompanionStage account={account} look={account.companion} mobile={true} legacy={false} guide={{ workspace: "matchday", tab: "home" }} />
  </main>
</StrictMode>);
