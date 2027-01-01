import { useLayoutEffect, useRef, useState, useEffect, useMemo } from "react";
import { foundingCommunityId } from "../../../shared/foundingCommunity";
import { territory } from "../../../shared/earthMap";
import { API_URL, authenticatedFetch } from "../../lib/api";
import BallersIcon from "../ballers/BallersIcon";
import { loadKit, sprite } from "./sprites";
import { tree, lamppost } from "./scenery";

const regions = ["Westhaven", "Crown Bay", "Northbank", "Sunset Coast", "Highlands", "Southbank"];
// Harbour sites, in terrain coordinates. Additional map sheets have separate addresses.
const globalPorts = [
  [37, 28],
  [79, 54],
  [54, 14],
  [32, 55],
  [63, 82],
  [20, 24],
];
const localPorts = [
  [56, 66],
  [36, 37],
  [25, 76],
  [59, 34],
  [13, 48],
  [38, 62],
  [67, 54],
  [39, 87],
];
function settlement(c, kit, x, y, regional, gold) {
  c.save();
  c.translate(x, y);
  const scale = regional ? 1.28 : 0.76;
  c.scale(scale, scale);
  c.fillStyle = "#12162f65";
  c.beginPath();
  c.ellipse(2, 0, 163, 50, 0, 0, Math.PI * 2);
  c.fill();
  for (let j = 0; j < 4; j++) {
    c.fillStyle = ["#48343c", "#936e55", "#b39a75", "#7e8051"][j];
    c.beginPath();
    c.ellipse(0, -4 - j * 3, 151 - j * 3, 46, 0, 0, Math.PI * 2);
    c.fill();
  }
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    tree(c, Math.cos(a) * 138, Math.sin(a) * 40 - 14, 17 + (i % 6) * 3, i % 4);
  }
  sprite(c, kit, "north", -89, -12, "", 67, gold);
  sprite(c, kit, "south", 87, -13, "", 65, gold);
  sprite(c, kit, "stadium", 0, -23, "", 183, gold);
  sprite(c, kit, "hall", -92, 17, "", 75, gold);
  sprite(c, kit, "lounge", 98, 19, "", 84, gold);
  sprite(c, kit, "hq", 0, 14, "", 86, gold);
  sprite(c, kit, "fountain", 2, 37, "", 30, gold);
  for (const i of [-1, 1]) lamppost(c, i * 54, 28, 0.62, gold, true);
  c.restore();
}
function Land({ regional, markers, gold }) {
  const ref = useRef();
  useLayoutEffect(() => {
    const c = ref.current.getContext("2d");
    let active = true;
    loadKit(gold).then((kit) => {
      if (!active) return;
      c.clearRect(0, 0, c.canvas.width, c.canvas.height);
      if (regional) {
        sprite(c, kit, "bridge", 518, 528, "", 118);
        sprite(c, kit, "bridge", 774, 732, "", 126);
      }
      for (const t of markers)
        settlement(c, kit, (t.x * c.canvas.width) / 100, (t.y * c.canvas.height) / 100, regional, gold);
    });
    return () => {
      active = false;
    };
  }, [regional, markers, gold]);
  return <canvas ref={ref} width={regional ? 1728 : 1120} height={regional ? 972 : 1120} />;
}
export default function Atlas({ brand, gold, regional, setRegional, enter }) {
  const current = brand.founding
    ? foundingCommunityId
    : new URLSearchParams(location.search).get("community");
  const home = useMemo(() => ({ ...territory(current), name: brand.name }), [current, brand.name]);
  const [others, setOthers] = useState([]);
  const [status, setStatus] = useState("");
  const [region, setRegion] = useState(home.region);
  const [zoom, setZoom] = useState(null);
  const timer = useRef();
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      let next = "";
      const entries = [];
      do {
        const response = await authenticatedFetch(
          API_URL + "/communities/directory?after=" + encodeURIComponent(next),
          { signal: controller.signal, cache: "no-store" },
        );
        if (!response.ok) throw Error();
        const page = await response.json();
        for (const item of page.items)
          if (item.id !== current) entries.push({ ...territory(item.id), name: item.brand.name });
        next = page.next;
      } while (next && !controller.signal.aborted);
      if (!controller.signal.aborted) setOthers(entries);
    }
    load().catch(() => {
      if (!controller.signal.aborted) setStatus("Other communities unavailable");
    });
    return () => {
      controller.abort();
      clearTimeout(timer.current);
    };
  }, [current]);
  const markers = useMemo(() => {
    const cities = [home, ...others];
    if (!regional)
      return [...new Set(cities.map((t) => t.region))].map((i) => ({
        region: i,
        x: globalPorts[i][0],
        y: globalPorts[i][1],
        name: i === home.region ? home.name : regions[i],
      }));
    return cities
      .filter((t) => t.region === region)
      .map((t) => {
        const [x, y] =
          localPorts[t.id === foundingCommunityId ? 0 : 1 + (parseInt(t.id.slice(8, 16), 16) % 7)];
        return { ...t, x, y };
      });
  }, [regional, home, others, region]);
  const focus = markers[0];
  function select(t) {
    if (zoom) return;
    setZoom(t);
    timer.current = setTimeout(
      () => {
        setZoom(null);
        if (!regional) {
          setRegion(t.region);
          setRegional(true);
          return;
        }
        if (t.id === current) {
          enter();
          return;
        }
        const url = new URL(location.href);
        const params = new URLSearchParams({ community: t.id, tab: "home" });
        for (const [k, v] of url.searchParams) if (k.startsWith("e2e")) params.set(k, v);
        url.search = params;
        url.hash = "";
        location.assign(url);
      },
      matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 490,
    );
  }
  return (
    <div className="be-atlas" data-regional={regional}>
      {!regional && (
        <div className="be-clouds" aria-hidden="true">
          {Array.from({ length: 7 }, (_, i) => (
            <i key={i} />
          ))}
        </div>
      )}
      <div
        className="be-globe"
        key={String(regional)}
        data-zoom={!!zoom}
        style={{
          "--focus-x": focus.x + "%",
          "--focus-y": focus.y + "%",
          transformOrigin: (zoom || focus).x + "% " + (zoom || focus).y + "%",
        }}
      >
        <img src={regional ? "/earth/region.webp" : "/earth/earth.webp"} alt="" />
        <Land regional={regional} markers={markers} gold={gold} />
        {markers.map((t) => (
          <button
            key={t.id || t.region}
            style={{ left: t.x + "%", top: t.y + "%" }}
            onClick={() => select(t)}
          >
            <span>
              <BallersIcon name="football" />
              {t.name}
              <BallersIcon name="right" />
            </span>
          </button>
        ))}
      </div>
      <header>
        {regional ? (
          <>
            <small>BALLERS EARTH</small>
            <h1>{regions[region]}</h1>
          </>
        ) : (
          <>
            <BallersIcon name="football" />
            <h1>
              Ballers
              <br />
              <strong>Earth</strong>
            </h1>
          </>
        )}
      </header>
      <footer>
        {status && <small role="status">{status}</small>}
        {markers.length > 1 && (
          <select aria-label="Choose territory" value="" onChange={(e) => select(markers[+e.target.value])}>
            <option value="" disabled>
              {regional ? "Your cities" : "Your regions"}
            </option>
            {markers.map((t, i) => (
              <option key={i} value={i}>
                {t.name}
              </option>
            ))}
          </select>
        )}
        {!regional && (
          <button onClick={enter}>
            <BallersIcon name="home" />
            {brand.name}
            <BallersIcon name="right" />
          </button>
        )}
      </footer>
    </div>
  );
}
