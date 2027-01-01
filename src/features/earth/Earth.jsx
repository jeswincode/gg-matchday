import { lazy, Suspense, useRef, useState, useEffect, useLayoutEffect, useMemo, useEffectEvent } from "react";
import { createPortal } from "react-dom";
import { matchdayApiBase } from "../../lib/api";
import { earthSlot, foundingKingdom } from "../../../shared/earthTerritories";
import { mapFor, isFacility, facilities } from "../../../shared/earthMap";
import { captureGameEntry } from "../companion-game/arenaTransition";
import BallersIcon from "../ballers/BallersIcon";
import Atlas from "./Atlas";
import Scene from "./Scene";
import useRoom from "./useRoom";
import Activities from "./Activities";
import { honours, useDisplay } from "./display";
import "./earth.css";

const Flick = lazy(() => import("../companion-game/FlickFootball"));
const Inferno = lazy(() => import("../companion-game/CompanionGame"));

function buildItems(map, clubs, roster, hall, player, brand) {
  return map.objects.map((o) => {
    if (o.kind === "club") {
      const club = clubs.find((c) => "plot:" + c.plot === o.id);
      return {
        ...o,
        club,
        crest: club?.logoUrl,
        label: club?.name || "",
        id: club ? o.id : "",
        locked: !club?.canEnter,
      };
    }
    if (o.kind === "door") {
      const p = roster?.[Number(o.id.slice(5))];
      return { ...o, label: p?.mine ? "My room" : "Private", locked: !p?.mine };
    }
    if (o.kind === "hq") return { ...o, label: brand.name + " HQ" };
    if (o.kind === "case")
      return { ...o, earned: o.id !== "trophies" && honours(o.id, hall, player).length > 0 };
    return o;
  });
}

function Room({ data, snapshot, send, back, close, onGame, status, error }) {
  const zone = snapshot.self.zone;
  const [panel, setPanel] = useState(null);
  const [near, setNear] = useState(null);
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState("");
  const controller = useRef(null);
  const privateZone = zone.startsWith("club:") || zone.startsWith("room:");
  const directory = useDisplay("/world/clubhouses", data.fixtureData.revision);
  const squad = useDisplay(
    privateZone ? "/world/room/" + snapshot.selfId + "/squad" : null,
    data.fixtureData.revision,
  );
  const hall = useDisplay(
    zone === "hall" || zone.startsWith("room:") ? "/stats/hall-of-fame" : null,
    data.revision,
  );
  const roster = squad.data?.roster;
  const clubs = directory.data?.clubs;
  const kingdom = useMemo(() => snapshot.kingdom, [snapshot.kingdom]);
  const { slot, founding } = kingdom || {};
  const map = useMemo(() => mapFor(zone, roster?.length, slot === undefined ? null : founding ? foundingKingdom : earthSlot(slot)), [zone, roster?.length, slot, founding]);
  const items = useMemo(
    () => buildItems(map, clubs || [], roster, hall.data, data.playerId, data.brand),
    [map, clubs, roster, hall.data, data.playerId, data.brand],
  );
  const club = clubs?.find((c) => c.id === zone.slice(5));
  const title =
    zone === "world"
      ? data.brand.name
      : zone.startsWith("district:")
        ? "Club district"
        : zone.startsWith("room:")
          ? "My room"
          : club?.name || facilities[zone];
  const show = (id, label) => {
    controller.current?.stop();
    setNotice("");
    setPanel({ id, label });
  };
  async function transition(body) {
    if (pending) return;
    setPending(true);
    setPanel(null);
    setNear(null);
    setNotice("");
    controller.current?.stop();
    const result = await send(body);
    if (!result) setNotice("Could not travel. Try again.");
    setPending(false);
  }
  const exit = () => (zone === "world" ? back() : transition({ action: "exit" }));
  const dismiss = useEffectEvent(() => (panel ? setPanel(null) : exit()));
  useEffect(() => {
    const handle = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        dismiss();
      }
    };
    window.addEventListener("keydown", handle, true);
    return () => window.removeEventListener("keydown", handle, true);
  }, []);
  function gesture(action) {
    setPanel(null);
    void send({ action });
  }
  function interact(o) {
    if (o.locked) {
      setNotice(o.club ? "Club members only" : "Owner only");
      return;
    }
    if (o.club) return transition({ action: "enterClubhouse", clubId: o.club.id });
    if (o.kind === "door") return transition({ action: "myRoom" });
    if (o.id === "exit" || o.id === "world") return exit();
    if (isFacility(o.id)) return transition({ action: "enter", destination: o.id });
    if (o.id === "sit") return gesture(snapshot.self.action === "sit" ? "stand" : "sit");
    show(o.id, o.label);
  }
  function visit(o) {
    setPanel(null);
    if (o.club || isFacility(o.id) || o.kind === "door") interact(o);
    else if (near === o) interact(o);
    else controller.current?.walk(o.door, o);
  }
  function launch(id) {
    const entry = id === "inferno" ? captureGameEntry(document.querySelector(".gg-companion-token")) : null;
    if (id === "inferno" && !entry) {
      setNotice("Inferno needs the signed-in phone dock. Open it from mobile Home.");
      return;
    }
    onGame({ id, entry, look: snapshot.self.look });
  }
  const waiting = privateZone && !roster;
  return (
    <>
      {waiting ? (
        <div className="be-loading">{squad.error ? "Squad unavailable" : "Checking membership…"}</div>
      ) : (
        <Scene
          map={map}
          items={items}
          gold={data.theme === "gold"}
          snapshot={snapshot}
          send={send}
          onUse={interact}
          onNear={(o) => {
            setNear(o);
            setNotice("");
          }}
          controller={controller}
          paused={!!panel || pending}
        />
      )}
      <header className="be-bar">
        <button onClick={exit} aria-label={zone === "world" ? "Back to Earth" : "Leave " + title}>
          <BallersIcon name="left" />
        </button>
        <div>
          <small>
            {map.city ? (kingdom?.terrainName || "Riverfront") : "Ballers Earth"} · {status} {snapshot.players.length}
          </small>
          <b>{title}</b>
        </div>
        <button onClick={() => show("map", "Explore")} aria-label="Facility navigator">
          <BallersIcon name="clubs" />
          <span>Map</span>
        </button>
        <button aria-label="Close Ballers Earth" onClick={close}>
          <BallersIcon name="close" />
        </button>
      </header>
      <div className="be-actions">
        <button aria-label="Wave" onClick={() => gesture("wave")}>
          <svg
            viewBox="0 0 24 24"
            width="20"
            height="20"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            aria-hidden="true"
          >
            <path d="m6 14-3-4a1.5 1.5 0 0 1 2-2l5 5-6-8a1.4 1.4 0 0 1 2-2l6 8-4-8a1.4 1.4 0 0 1 2.6-1l4 8-2-6a1.4 1.4 0 0 1 2.6-1l3 10 1-3a1.5 1.5 0 0 1 3 .6L21 17c-1 6-10 7-13 1z" />
          </svg>
        </button>
        <button
          aria-label={zone === "training" ? "Practice" : "Actions"}
          onClick={() =>
            show(zone === "training" ? "practice" : "social", zone === "training" ? "Practice" : "Together")
          }
        >
          <BallersIcon name={zone === "training" ? "boot" : "players"} />
        </button>
      </div>
      {!panel && near && (
        <button
          className="be-use be-primary"
          disabled={pending || near.locked}
          onClick={() => interact(near)}
        >
          {near.locked ? "Private · " : near.club || isFacility(near.id) ? "Enter " : ""}
          {near.id === "sit" && snapshot.self.action === "sit" ? "Stand" : near.label}
        </button>
      )}
      {panel && (
        <div
          className="be-shade"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPanel(null);
          }}
        >
          <section className="be-sheet" aria-label={panel.label}>
            <header>
              <h2>{panel.label}</h2>
              <button aria-label="Close panel" autoFocus onClick={() => setPanel(null)}>
                <BallersIcon name="close" />
              </button>
            </header>
            <Activities
              panel={panel}
              data={data}
              squad={squad.data}
              hall={hall}
              clubs={clubs || []}
              items={items}
              visit={visit}
              gesture={gesture}
              launch={launch}
              online={snapshot.players}
              zone={zone}
              street={(page) => transition({ action: "street", page })}
            />
          </section>
        </div>
      )}
      {(notice || error || directory.error || pending) && (
        <p className="be-toast" role="status">
          {pending ? "Travelling…" : notice || error || "Club directory unavailable"}
        </p>
      )}
    </>
  );
}

export default function Earth(data) {
  const [city, setCity] = useState(() => !!data.resume);
  const [regional, setRegional] = useState(false);
  const [game, setGame] = useState(null);
  const root = useRef();
  const room = useRoom(matchdayApiBase(), city, data.resume);
  const zone = room.snapshot?.self.zone;
  const close = () => history.back();
  const back = () => {
    data.remember(null);
    setCity(false);
  };
  const navigate = (type, id) => {
    data.remember(zone);
    data.onNavigate(type, id);
  };
  useLayoutEffect(() => {
    if (game) return;
    const dialog = root.current;
    const shell = document.getElementById("root");
    const theme = getComputedStyle(shell.querySelector(".bl-matchday-shell") || shell);
    for (const name of ["accent", "ink", "panel", "line", "surface", "display", "on-accent"]) {
      const token = "--bl-" + name;
      dialog.style.setProperty(token, theme.getPropertyValue(token));
    }
    const old = shell.inert,
      overflow = document.body.style.overflow;
    shell.inert = true;
    document.body.style.overflow = "hidden";
    dialog.focus({ preventScroll: true });
    return () => {
      shell.inert = old;
      document.body.style.overflow = overflow;
    };
  }, [game]);
  useEffect(() => {
    if (city || game) return;
    const handle = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        if (regional) setRegional(false);
        else history.back();
      }
    };
    window.addEventListener("keydown", handle, true);
    return () => window.removeEventListener("keydown", handle, true);
  }, [city, regional, game]);
  function start(game) {
    history.pushState({ ...history.state, arcade: true }, "");
    setGame(game);
  }
  function finish() {
    if (history.state?.arcade) history.back();
    setGame(null);
  }
  if (game)
    return (
      <Suspense fallback={<p role="status">Starting game…</p>}>
        {game.id === "flick" ? (
          <Flick onClose={finish} />
        ) : (
          <Inferno entry={game.entry} look={game.look} onClose={finish} />
        )}
      </Suspense>
    );
  return createPortal(
    <div
      ref={root}
      className="be-earth"
      role="dialog"
      aria-modal="true"
      aria-label="Ballers Earth"
      tabIndex={-1}
      data-gold={data.theme === "gold"}
      data-zone={zone}
      data-no-tab-swipe
    >
      {!city ? (
        <>
          <Atlas
            brand={data.brand}
            gold={data.theme === "gold"}
            regional={regional}
            setRegional={setRegional}
            enter={() => setCity(true)}
          />
          {regional && (
            <button className="be-prev" onClick={() => setRegional(false)}>
              <BallersIcon name="left" /> Atlas
            </button>
          )}
          <button className="be-close" aria-label="Close Ballers Earth" onClick={close}>
            <BallersIcon name="close" />
          </button>
        </>
      ) : room.snapshot ? (
        <Room
          key={zone}
          data={{ ...data, onNavigate: navigate }}
          {...room}
          back={back}
          close={close}
          onGame={start}
        />
      ) : (
        <div className="be-loading" role="status">
          <h2>{room.status}</h2>
          <p>{room.error}</p>
          <button onClick={back}>Atlas</button>
          <button onClick={room.retry}>Retry</button>
          <button onClick={close}>Close</button>
        </div>
      )}
    </div>,
    document.body,
  );
}
