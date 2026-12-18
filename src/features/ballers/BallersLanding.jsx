import { useEffect, useRef, useState } from "react";
import { date, rating } from "../../lib/format";
import { matchdayUrl } from "../../lib/matchdayRoutes";
import { clubTimeZone, fixtureDateLabel } from "../clubs/clubPresentation";
import { invitationFromUrl, invitationParts, validCommunityCode } from "../communities/communityApi";
import CompanionPlayer from "../companion/CompanionPlayer";
import BallersEntryTheme from "./BallersEntryTheme";
import "./floodlights.css";

const publicBallersUrl = "https://gg-matchday.vercel.app/";

function Art({ scene, theme, hero = false }) {
  return <img className="uf-art" data-reveal-art={!hero || undefined}
    src={"/floodlights/" + scene + "-" + theme + ".png"}
    alt="" width={hero ? 256 : 192} height={hero ? 150 : 112}
    loading={hero ? "eager" : "lazy"} fetchPriority={hero ? "high" : undefined} decoding="async" />;
}

function Invite({ onOpen }) {
  const [error, setError] = useState("");
  function join(event) {
    event.preventDefault();
    const value = String(new FormData(event.currentTarget).get("invite")).trim();
    let code = value;
    let request = value;
    if (URL.canParse(value)) {
      const link = new URL(value);
      code = invitationFromUrl(link);
      request = link.searchParams.get("joinCommunity") || "";
    }
    const destination = new URL(window.location.href);
    destination.searchParams.delete("joinCommunity");
    if (invitationParts(code)) destination.hash = new URLSearchParams({ invite: code }).toString();
    else if (validCommunityCode(request)) {
      destination.hash = "";
      destination.searchParams.set("joinCommunity", request);
    } else {
      setError("Paste a complete Ballers invite link, invitation code or community ID.");
      return;
    }
    window.history.pushState(window.history.state, "", destination);
    onOpen(event);
  }

  return <details className="uf-invite">
    <summary>
      <span className="uf-phone-only">Have an invite? <strong>Join your community</strong></span>
      <strong className="uf-desktop-only">Join with an invite link</strong>
    </summary>
    <form onSubmit={join}>
      <label htmlFor="uf-invite-code">Invite link or code</label>
      <div className="uf-input-row">
        <input id="uf-invite-code" name="invite" type="text" required maxLength={2048} spellCheck={false} autoComplete="off"
          aria-describedby={error ? "uf-invite-error" : undefined} onChange={() => setError("")} />
        <button type="submit" className="uf-button">Continue</button>
      </div>
      {error && <p id="uf-invite-error" role="alert">{error}</p>}
    </form>
  </details>;
}

function Score({ latest }) {
  const result = latest?.value;
  const valid = result?.teamA?.label && result?.teamB?.label &&
    Number.isFinite(result.teamA.score) && Number.isFinite(result.teamB.score);
  return <div className="uf-scoreboard">
    <div className="uf-score-bar">
      <h3>Latest result</h3>
      {valid && <span>Full time</span>}
    </div>
    {valid ? <>
      <div className="uf-score">
        <span>{result.teamA.label}</span>
        <strong>{result.teamA.score}<span aria-hidden="true">–</span><span className="sr-only"> to </span>{result.teamB.score}</strong>
        <span>{result.teamB.label}</span>
      </div>
      <div className="uf-score-meta">
        {result.name && <span>{result.name}</span>}
        {result.date && <time dateTime={result.date}>{date(result.date)}</time>}
      </div>
    </> : <p className="uf-empty">{!latest ? "Checking for a public result…"
      : latest.unavailable ? "The public score is temporarily unavailable." : "No public results yet."}</p>}
  </div>;
}

const kickoffTime = new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit", timeZone: clubTimeZone });

function MatchdayPreview({ next }) {
  if (!next) return <p className="uf-matchday-loading">Checking for a confirmed fixture…</p>;

  const fixture = next.value;
  if (!fixture) return <div className="uf-matchday-preview">
    <h3>Inside a match report</h3>
    <ul>
      <li>Lineups</li>
      <li>Recorded scorers</li>
      <li>Player ratings</li>
    </ul>
  </div>;

  // Date-only bookings are stored at the start of the day in IST.
  const scheduled = new Date(fixture.scheduledAt?.length > 10 ? fixture.scheduledAt : NaN);
  const midnight = Date.parse(fixture.fixtureDate + "T00:00:00+05:30");
  const kickoff = fixture.kickoffAt ? new Date(fixture.kickoffAt)
    : scheduled.getTime() === midnight ? null : scheduled;
  const time = kickoff && Number.isFinite(kickoff.getTime()) ? kickoffTime.format(kickoff) + " IST" : "Time to be agreed";
  return <div className="uf-matchday-preview">
    <h3>Next kickoff</h3>
    <strong>{fixture.clubAName || fixture.clubAId?.name || "Home club"} vs {fixture.clubBName || fixture.clubBId?.name || "Away club"}</strong>
    <span><time dateTime={fixture.fixtureDate}>{fixtureDateLabel(fixture)}</time> · {time}</span>
  </div>;
}

function WorkspaceLink({ tab, children }) {
  const url = matchdayUrl({ tab });
  url.hash = "";
  return <a className="uf-chapter-link" href={url.pathname + url.search}>{children} <span aria-hidden="true">↗</span></a>;
}

function InstallGuide({ onOpen, desktop = false }) {
  return <div className="uf-install-guide">
    {!desktop && <h3>Use Ballers from your home screen</h3>}
    <dl>
      <div><dt>iPhone or iPad</dt><dd>{desktop
        ? "In Safari, tap Share, then Add to Home Screen. Turn on Open as Web App if shown, then tap Add."
        : "Open Ballers in Safari, tap Share, then choose Add to Home Screen."}</dd></div>
      <div><dt>Android</dt><dd>{desktop
        ? "In Chrome, open the menu and tap Add to home screen. Choose Install if available, or Create shortcut."
        : "Open Ballers in Chrome, open the menu and choose Add to home screen. If offered, choose Install or Create shortcut."}</dd></div>
    </dl>
    <button className="uf-chapter-link" type="button" onClick={onOpen} aria-haspopup="dialog">Use in browser <span aria-hidden="true">↗</span></button>
  </div>;
}

export default function BallersLanding({ preview, onOpen, openButtonRef, theme, onTheme }) {
  const page = useRef(null);
  const [installOpen, setInstallOpen] = useState(() => window.location.hash === "#get-the-app");

  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.dataset.entered = "";
        observer.unobserve(entry.target);
      }
    }, { threshold: .2 });
    for (const target of page.current.querySelectorAll("[data-reveal-art]")) observer.observe(target);
    return () => observer.disconnect();
  }, []);

  const leader = preview?.leader?.value;
  return <div className="bl-page uf-page" ref={page}>
    <header className="uf-header uf-shell">
      <a className="uf-wordmark" href="#ballers-top" aria-label="Ballers landing page">BALLERS<span>.</span></a>
      <nav className="uf-header-nav uf-desktop-only" aria-label="Explore Ballers">
        <a href="#uf-matchday">Matchday</a>
        <a href="#uf-clubhouse">Clubs</a>
        <a href="#uf-season">Rankings</a>
      </nav>
      <a className="uf-outline uf-phone-only" href="#get-the-app" onClick={() => setInstallOpen(true)}>Get the app <span aria-hidden="true">↘</span></a>
      <a className="uf-outline uf-desktop-only" href="#install-ballers">Get the app <span aria-hidden="true">↘</span></a>
    </header>
    <main id="ballers-top">
      <section className="uf-hero uf-shell" aria-labelledby="uf-title">
        <div className="uf-hero-copy">
          <h1 id="uf-title">Your football.<br /><span>On the record.</span></h1>
          <p><span className="uf-phone-only">Record matches, build your club, and see how your squad stacks up.</span>
            <span className="uf-desktop-only">Ballers helps football communities record matches, run clubs, and track player rankings.</span></p>
          <button type="button" className="uf-button uf-open" ref={openButtonRef} onClick={onOpen} aria-haspopup="dialog">Open Ballers <span aria-hidden="true">↗</span></button>
          <Invite onOpen={onOpen} />
        </div>
        <figure className="uf-stadium" aria-label="Floodlit pitch and public scoreboard">
          <div className="uf-stadium-art"><Art scene="floodlit-pitch" theme={theme} hero /></div>
          <Score latest={preview?.result} />
        </figure>
      </section>

      <div className="uf-chapters uf-shell">
        <section className="uf-chapter" aria-labelledby="uf-matchday">
          <div className="uf-chapter-copy">
            <h2 id="uf-matchday" tabIndex={-1}>Matchday</h2>
            <p>Keep the score, see what’s next, and revisit the matches that mattered.</p>
          </div>
          <div className="uf-example">
            <Art scene="touchline" theme={theme} />
            <div className="uf-example-content">
              <MatchdayPreview next={preview?.fixture} />
            </div>
          </div>
          <div className="uf-chapter-action">
            <WorkspaceLink tab="matches">Open Matchday</WorkspaceLink>
            <p>Sign in and join GG Matchday to see full results and fixtures.</p>
          </div>
        </section>

        <section className="uf-chapter" aria-labelledby="uf-clubhouse">
          <div className="uf-chapter-copy">
            <h2 id="uf-clubhouse" tabIndex={-1}>The Clubhouse</h2>
            <p>Join a club or build one with your teammates. Fill out a squad and organize fixtures together.</p>
          </div>
          <div className="uf-example">
            <Art scene="clubhouse" theme={theme} />
            <div className="uf-example-content uf-demo-grid">
              <div>
                <p className="uf-demo-label">Illustrative squad</p>
                <h3>Squad sheet</h3>
                <ul className="uf-squad"><li>Goalkeeper</li><li>Centre-back</li><li>Forward</li></ul>
              </div>
              <div>
                <p className="uf-demo-label">Illustrative contract</p>
                <h3>First-team role</h3>
                <p>A captain and player agree the role and term.</p>
              </div>
            </div>
          </div>
          <div className="uf-chapter-action">
            <WorkspaceLink tab="clubs">Explore Clubs</WorkspaceLink>
            <p>Clubs are available to signed-in community members.</p>
          </div>
        </section>

        <section className="uf-chapter" aria-labelledby="uf-season">
          <div className="uf-chapter-copy">
            <h2 id="uf-season" tabIndex={-1}><span className="uf-phone-only">The Season</span><span className="uf-desktop-only">Rankings</span></h2>
            <p><span className="uf-phone-only">Track your GG Rating, see where you rank, and find the players who earned season honours.</span>
              <span className="uf-desktop-only">Your match performances feed into your GG Rating. See where you stand across the season and who earned honours.</span></p>
          </div>
          <div className="uf-example">
            <Art scene="season" theme={theme} />
            <div className="uf-example-content">
              <div className="uf-player-example">
                <div className="uf-player-initials" aria-hidden="true">AR</div>
                <div><p className="uf-demo-label">Illustrative player card</p><h3>A. Rivera</h3><p>Midfielder</p></div>
                <div><strong>8.6</strong><span>GG Rating</span></div>
              </div>
              <div className="uf-rank-example">
                <p className="uf-demo-label">{leader ? "Current season leaderboard" : "Illustrative leaderboard"}</p>
                <div><span>#{leader?.rank ?? 1}</span><strong>{leader?.name || "A. Rivera"}</strong>
                  <span aria-label={"GG Rating " + (leader ? rating(leader.ggRating) : "8.6")}>{leader ? rating(leader.ggRating) : "8.6"}</span></div>
              </div>
            </div>
          </div>
          <div className="uf-chapter-action">
            <WorkspaceLink tab="rankings">Explore Rankings</WorkspaceLink>
            <p>Sign in to open full rankings, player records, and awards.</p>
          </div>
        </section>
      </div>

      <section className="uf-finale uf-shell uf-phone-only" aria-labelledby="uf-finale-title">
        <h2 id="uf-finale-title">See you on the pitch.</h2>
        <div className="uf-tunnel" data-reveal-art aria-hidden="true">
          <Art scene="tunnel" theme={theme} />
          <div className="uf-door uf-door-left" /><div className="uf-door uf-door-right" />
          <div className="uf-companion"><CompanionPlayer action="idle" facing="front" /></div>
        </div>
        <div className="uf-finale-actions">
          <button type="button" className="uf-button uf-open" onClick={onOpen} aria-haspopup="dialog">Open Ballers <span aria-hidden="true">↗</span></button>
          <details id="get-the-app" open={installOpen} onToggle={event => setInstallOpen(event.currentTarget.open)}>
            <summary className="uf-outline">Get the app <span aria-hidden="true">↓</span></summary>
            <InstallGuide onOpen={onOpen} />
          </details>
        </div>
      </section>
      <section className="uf-install uf-shell uf-desktop-only" id="install-ballers" aria-labelledby="uf-install-title" tabIndex={-1}>
        <div className="uf-install-panel">
          <div>
            <h2 id="uf-install-title">Get the app</h2>
            <p>Scan with your phone’s camera to open Ballers and add it to your home screen.</p>
            <InstallGuide desktop onOpen={onOpen} />
          </div>
          <a className="uf-install-qr" href={publicBallersUrl}>
            <img src="/floodlights/ballers-public-qr.png" alt="Scan to open Ballers" width={184} height={184} loading="lazy" />
            <span>gg-matchday.vercel.app</span>
          </a>
        </div>
      </section>
    </main>
    <footer className="uf-footer uf-shell">
      <a className="uf-wordmark" href="#ballers-top" aria-label="Back to Ballers landing page">BALLERS<span>.</span></a>
      <BallersEntryTheme theme={theme} onTheme={onTheme} />
    </footer>
  </div>;
}
