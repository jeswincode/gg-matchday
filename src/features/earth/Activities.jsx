import { useDisplay, honours } from "./display";
import { fixtureDateLabel } from "../clubs/clubPresentation";
import { formatGameTime } from "../../../shared/companionGame";
import { isFacility } from "../../../shared/earthMap";

function Schedule({ data }) {
  const { fixtureData, matches, fixtures, onNavigate } = data;
  return (
    <>
      <h3>Upcoming fixtures</h3>
      {fixtureData.fixtures.error ? (
        <p>Fixtures unavailable.</p>
      ) : fixtureData.fixtures.loading ? (
        <p>Checking fixtures…</p>
      ) : fixtures.length ? (
        fixtures.slice(0, 6).map((f) => (
          <button key={f._id} onClick={() => onNavigate("fixture", f._id)}>
            {fixtureData
              .teamsFor(f)
              .map((t) => t.name)
              .join(" vs ")}
            <small>Clubs · {fixtureDateLabel(f)}</small>
          </button>
        ))
      ) : (
        <p>No upcoming fixtures.</p>
      )}
      <h3>Recent results</h3>
      {data.error ? (
        <p>Results unavailable.</p>
      ) : data.loading ? (
        <p>Checking reports…</p>
      ) : matches.length ? (
        matches.slice(0, 6).map((m) => (
          <button key={m._id} onClick={() => onNavigate("match", m._id)}>
            {m.teamA.label} {m.teamA.score} – {m.teamB.score} {m.teamB.label}
            <small>
              {fixtureData.clubsForMatch(m._id) ? "Clubs" : m.name || "Matchday"} ·{" "}
              {String(m.date).slice(0, 10)} →
            </small>
          </button>
        ))
      ) : (
        <p>No results recorded.</p>
      )}
    </>
  );
}
export default function Activities({
  panel,
  data,
  squad,
  hall,
  clubs,
  items,
  visit,
  gesture,
  launch,
  online,
  zone,
  street,
}) {
  const { id } = panel;
  const { brand, onNavigate, playerId } = data;
  const leaderboard = useDisplay(id === "inferno" ? "/companion-game/leaderboard" : null, data.revision);
  if (id === "map" || id === "streets")
    return (
      <>
        {id === "map" &&
          items
            .filter((o) => o.id && o.id !== "streets" && o.id !== "exit")
            .map((o, i) => (
              <button key={i} disabled={o.locked} onClick={() => visit(o)}>
                {o.label}
                <small>{o.locked ? "Private" : o.club || isFacility(o.id) ? "Enter →" : "Walk there"}</small>
              </button>
            ))}
        {(id === "streets" || zone === "world" || zone.startsWith("district:")) && (
          <>
            <h3>Club district</h3>
            <button onClick={() => street(0)}>{brand.founding ? "Riverfront Plaza" : brand.name + " Plaza"}</button>
            {[...new Set(clubs.map((c) => Math.floor(c.plot / 2)))].map((page) => (
              <button key={page} onClick={() => street(page)}>
                Street {page + 1}
                <small>
                  {clubs
                    .filter((c) => Math.floor(c.plot / 2) === page)
                    .map((c) => c.name)
                    .join(" · ")}
                </small>
              </button>
            ))}
            {!clubs.length && <p>No approved clubs yet.</p>}
          </>
        )}
      </>
    );
  if (id === "reception")
    return (
      <>
        <h3>
          {brand.monogram} · {brand.name}
        </h3>
        <p>{brand.motto || "Community reception"}</p>
        <button onClick={() => onNavigate("players")}>Player directory →</button>
        {data.manage && <button onClick={() => onNavigate("manage")}>Manage membership →</button>}
        <Schedule data={data} />
      </>
    );
  if (id === "news")
    return data.notices?.length ? (
      data.notices.slice(0, 5).map((n) => (
        <article key={n._id}>
          <b>{n.headline}</b>
          <p>{n.summary}</p>
        </article>
      ))
    ) : (
      <p>No community news posted.</p>
    );
  if (id === "board") return <Schedule data={data} />;
  if (["archive", "records", "annual", "monthly", "motm", "personal"].includes(id)) {
    const entries = honours(id, hall.data, playerId);
    return (
      <>
        {hall.error ? (
          <p>Honours unavailable.</p>
        ) : !hall.data ? (
          <p>Reading the archive…</p>
        ) : entries.length ? (
          entries.map((a, i) => <p key={i}>{a}</p>)
        ) : (
          <p>No recorded honours in this case.</p>
        )}
        <button onClick={() => onNavigate("hall")}>Open Hall of Fame →</button>
      </>
    );
  }
  if (id === "roster" || id === "kit" || id === "trophies")
    return (
      <>
        <p>{squad.description}</p>
        {id === "trophies" ? (
          <p>Club trophy records are unavailable here.</p>
        ) : (
          squad.roster
            .filter((p) => id !== "kit" || p.mine)
            .map((p, i) => (
              <p key={i}>
                {p.name}
                {p.captain ? " · Captain" : ""}
                {p.mine ? " · You" : ""}
              </p>
            ))
        )}
        <button onClick={() => onNavigate("clubs")}>Open Clubs →</button>
      </>
    );
  if (["flick", "games", "inferno"].includes(id))
    return (
      <>
        {id !== "inferno" && <button onClick={() => launch("flick")}>Flick Football · Practice</button>}
        {id !== "flick" && <button onClick={() => launch("inferno")}>Play Inferno</button>}
        {id === "inferno" && (
          <>
            <h3>Community high scores</h3>
            {leaderboard.error ? (
              <p>Scores unavailable.</p>
            ) : !leaderboard.data ? (
              <p>Checking scores…</p>
            ) : leaderboard.data.entries?.length ? (
              leaderboard.data.entries.map((row) => (
                <p key={row.rank}>
                  {row.rank}. {row.name} · {formatGameTime(row.ticks)}
                </p>
              ))
            ) : (
              <p>No scores recorded.</p>
            )}
          </>
        )}
      </>
    );
  return (
    <>
      {id === "practice" ? (
        <p>Dribble between the cones and kick towards the goal. Practice only.</p>
      ) : (
        <p>{online.map((p) => p.name).join(" · ")}</p>
      )}
      {["wave", "celebrate", "kick", "dribble"].map((a) => (
        <button key={a} onClick={() => gesture(a)}>
          {a[0].toUpperCase() + a.slice(1)}
        </button>
      ))}
    </>
  );
}
