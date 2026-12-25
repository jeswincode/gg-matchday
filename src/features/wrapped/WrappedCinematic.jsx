import { useEffect, useEffectEvent, useRef, useState } from "react";
import { ALL_STARS_BALL_FILTER, ALL_STARS_BALL_SMALL } from "../companion/allStarsBall";
import "./wrapped-cinematic.css";

// Each highlight is a short editorial scene, not a separate card for every
// metric. The data determines its beats; the presentation never guesses a
// player, score or honour.
const displayNumber = index => String(index + 1).padStart(2, "0");
const numberPattern = /^(-?\d+(?:\.\d+)?)(%|\s*\/\s*\d+(?:\.\d+)?)?$/;
const tones = new Set(["purple", "mint", "gold"]);
const isNumber = value => numberPattern.test(String(value ?? "").trim());

function sceneKind(chapter) {
  const name = `${chapter.kind || ""} ${chapter.id || ""}`.toLowerCase();
  if (/identity|closing|final|honou?r|award|troph|archetype/.test(name)) return "season";
  if (/partner|duo|teammate|pair|teamwork/.test(name)) return "duo";
  if (/clean|sweep|goal|contrib|scor|streak|perfect/.test(name)) return "ribbon";
  if (/month|calendar|club|rival|clasico|match|win/.test(name)) return "tunnel";
  return "pitch";
}

function beatDuration(beat) {
  const length = [beat.eyebrow, beat.headline, beat.detail, beat.value]
    .reduce((total, text) => total + String(text || "").split(/\s+/).filter(Boolean).length, 0);
  const itemWords = (beat.items || []).reduce((total, item) =>
    total + [item.label, item.detail, item.value].reduce((sum, text) => sum + String(text || "").split(/\s+/).filter(Boolean).length, 0), 0);
  // 350 ms entrance, at least two seconds to actually read the reveal,
  // and more time for longer names or a multi-row comparison.
  return Math.max(2600, Math.min(8500, 1300 + (length + itemWords) * 175 + (beat.items?.length || 0) * 220));
}

function NumberReveal({ value, reduced }) {
  const text = String(value ?? "");
  const match = text.trim().match(numberPattern);
  const [animated, setAnimated] = useState(() => match && !reduced && Number(match[1]) !== 0 ?
    (0).toFixed(match[1].split(".")[1]?.length || 0) + (match[2] || "") : null);
  useEffect(() => {
    if (!match || reduced || Number(match[1]) === 0) return;
    const destination = Number(match[1]);
    const fraction = match[1].split(".")[1]?.length || 0;
    const suffix = match[2] || "";
    let frame;
    let age = 0;
    let last = 0;
    const tick = now => {
      if (!document.hidden) {
        if (last) age += Math.min(50, now - last);
        const progress = Math.min(1, age / 700);
        const eased = 1 - (1 - progress) ** 3;
        if (progress === 1) {
          setAnimated(null);
          return;
        }
        setAnimated((destination * eased).toFixed(fraction) + suffix);
      }
      last = now;
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  // The parent keys each beat to its actual value. Do not restart the
  // counter because unrelated scene state changed during its entrance.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, reduced]);
  if (reduced || animated === null) return <span>{text}</span>;
  return <span><span className="bl-cinema-sr">{text}</span><span aria-hidden="true">{animated}</span></span>;
}

function Background({ kind }) {
  return <div className="bl-cinema-background" data-scene={kind} aria-hidden="true">
    <div className="bl-cinema-art" />
    <div className="bl-cinema-halo" />
    {kind === "pitch" && <svg className="bl-cinema-grid" viewBox="0 0 540 960" preserveAspectRatio="xMidYMax slice">
      <path d="M270 535 270 960 M249 535 100 960 M228 535 -70 960 M291 535 440 960 M312 535 610 960 M207 535 -240 960 M333 535 780 960" />
      <g className="bl-cinema-grid-horizon"><path d="M0 542H540M0 566H540M0 611H540M0 684H540M0 781H540M0 923H540" /></g>
    </svg>}
    {(kind === "ribbon" || kind === "tunnel") && <svg className="bl-cinema-ribbons" viewBox="0 0 540 960" preserveAspectRatio="xMidYMid slice">
      <g><path d="M-95 374C115 80 235 590 560 285S705 65 760 98" /><path d="M-125 578C85 284 240 794 550 489S705 269 760 302" /></g>
    </svg>}
    {(kind === "duo" || kind === "season") && <div className="bl-cinema-orbits"><i /><i /><i /><i /></div>}
    <div className="bl-cinema-pixels">{Array.from({ length: 22 }, (_, i) => <i key={i} style={{
      "--px": ((i * 43 + 11) % 100) + "%",
      "--py": ((i * 67 + 23) % 95) + "%",
      "--pd": -(i * 1.31 % 9) + "s",
      "--ps": (i % 4 === 0 ? 3 : 2) + "px",
    }} />)}</div>
    <div className="bl-cinema-vignette" />
  </div>;
}

function Value({ value, reduced, className = "" }) {
  if (value === undefined || value === null || value === "") return null;
  const string = String(value);
  const words = string.split(/\s+/).length;
  const size = /^\d+\s*[–—:-]\s*\d+$/.test(string) ? "score" : isNumber(string) ? (string.length > 6 ? "wide" : "number") : string.length > 31 ? "long" : string.length > 17 || words > 2 ? "medium" : "name";
  return <div className={"bl-cinema-value " + className} data-size={size}>
    <NumberReveal value={string} reduced={reduced} />
  </div>;
}

function Items({ items, reduced, style }) {
  if (!items?.length) return null;
  if (style === "months" && items.every(item => /^\d+$/.test(item.value))) {
    const max = Math.max(1, ...items.map(item => Number(item.value)));
    return <div className="bl-cinema-months">{items.map((item, i) =>
      <div key={i} className="bl-cinema-month" title={item.detail || item.label}>
        <strong><NumberReveal value={item.value} reduced={reduced} /></strong>
        <div aria-hidden="true" className="bl-cinema-month-well"><i style={{ "--month-height": (Number(item.value) / max * 100) + "%", "--item-index": i }} /></div>
        <span>{item.label}</span>
      </div>)}</div>;
  }
  return <div className="bl-cinema-items" data-style={style} data-many={items.length > 4 || undefined}>
    {items.map((item, index) => <div key={index} className="bl-cinema-item" style={{ "--item-index": index }}>
      <span className="bl-cinema-item-label">{item.label}</span>
      <strong><NumberReveal value={item.value} reduced={reduced} /></strong>
      {item.detail && <span className="bl-cinema-item-detail">{item.detail}</span>}
    </div>)}
  </div>;
}

function BallMarks({ beat, chapter }) {
  // Five is the defined clean-sweep feat, not a count of clean sweeps.
  // Other markers reflect the supplied scoring-appearance or streak count.
  const match = String(beat.value || "").match(/^\d+$/);
  const count = chapter.id === "sweeps" ? 5 : match ? Math.min(36, Number(match[0])) : Math.min(12, (beat.items || []).length);
  if (!count) return null;
  if (count > 12) return <div className="bl-cinema-token-grid" aria-hidden="true">{Array.from({ length: count }, (_, i) => <i key={i} style={{ "--item-index": i }} />)}</div>;
  return <div className="bl-cinema-balls" aria-hidden="true">{Array.from({ length: count }, (_, i) =>
    <img key={i} src={ALL_STARS_BALL_SMALL} alt="" draggable={false} style={{ filter: ALL_STARS_BALL_FILTER, "--item-index": i }} />)}</div>;
}

function Jerseys({ pair }) {
  const players = String(pair || "").split(" + ");
  if (players.length !== 2 || players.some(name => !name.trim())) return null;
  return <div className="bl-cinema-jerseys" aria-hidden="true">
    {players.map((name, i) => <svg key={i} viewBox="0 0 160 132" role="presentation">
      <path d="M32 13 56 4Q80 29 104 4L128 13 155 43 134 67 117 55 117 125 43 125 43 55 26 67 5 43Z" />
      <path d="M56 4Q80 29 104 4M16 43 31 60M144 43 129 60" className="bl-cinema-jersey-seams" />
      <text x="80" y="89" textAnchor="middle">{Array.from(name.trim())[0]?.toUpperCase()}</text>
    </svg>)}
    <i />
  </div>;
}

function Beat({ beat, chapter, reduced }) {
  const style = beat.style || "stat";
  const hasValue = beat.value !== undefined && beat.value !== null && beat.value !== "";
  const showHeadline = beat.headline && String(beat.headline).trim().toLowerCase() !== String(beat.value ?? "").trim().toLowerCase();
  return <div className="bl-cinema-beat" data-style={style} data-value={hasValue || undefined} data-items={Boolean(beat.items?.length) || undefined}>
    {style === "identity" && <div className="bl-cinema-identity-frame" aria-hidden="true"><span>BALLERS<span>.</span></span><span>2027 / PASS</span><i /></div>}
    {beat.eyebrow && <p className="bl-cinema-eyebrow">{beat.eyebrow}</p>}
    {showHeadline && <h2 className="bl-cinema-headline" data-long={String(beat.headline).length > 37 || undefined}>{beat.headline}</h2>}
    {!beat.headline && !hasValue && <h2 className="bl-cinema-headline">{chapter.title}</h2>}
    {style === "tokens" && <BallMarks beat={beat} chapter={chapter} />}
    {style === "duo" && <Jerseys pair={beat.detail} />}
    <Value value={beat.value} reduced={reduced} />
    <Items items={beat.items} style={style} reduced={reduced} />
    {beat.detail && <p className="bl-cinema-detail">{beat.detail}</p>}
  </div>;
}

// A chapter owns its own timeline, keyed by chapter ID from the controlled
// parent. Time spent in another tab does not silently consume story beats.
function Timeline({ chapter, index, count, onNext, onPrevious, reduced, preview, communityName, replay, onReturn, startBeat }) {
  const beats = chapter.beats?.length ? chapter.beats : [{ headline: chapter.title, style: "tease" }];
  const [beatIndex, setBeatIndex] = useState(() => Math.max(0, Math.min(beats.length - 1, Number.isInteger(startBeat) ? startBeat : 0)));
  const [finished, setFinished] = useState(false);
  const [restart, setRestart] = useState(0);
  const beat = beats[beatIndex] || beats.at(-1);
  const complete = finished;
  const stage = useRef(null);
  const press = useRef(null);
  const tone = tones.has(beat.tone) ? beat.tone : "purple";

  useEffect(() => {
    if (finished) return;
    let remaining = beatDuration(beat);
    let since = 0;
    let timer;
    function stop() {
      if (timer !== undefined) {
        clearTimeout(timer);
        timer = undefined;
        remaining -= performance.now() - since;
      }
    }
    function run() {
      if (document.hidden || timer !== undefined) return;
      since = performance.now();
      timer = setTimeout(() => {
        timer = undefined;
        if (beatIndex < beats.length - 1) setBeatIndex(previous => previous + 1);
        else setFinished(true);
      }, Math.max(0, remaining));
    }
    function visibility() { if (document.hidden) stop(); else run(); }
    run();
    document.addEventListener("visibilitychange", visibility);
    return () => { stop(); document.removeEventListener("visibilitychange", visibility); };
  }, [beatIndex, beats.length, beat, finished, restart]);

  const advance = () => {
    if (!complete) {
      setBeatIndex(beats.length - 1);
      setFinished(true);
      return;
    }
    if (replay) onReturn?.();
    else onNext?.();
  };
  const previous = () => {
    if (replay) { setBeatIndex(0); setFinished(false); setRestart(n => n + 1); }
    else onPrevious?.();
  };
  const keys = useEffectEvent(event => {
    if (event.defaultPrevented || event.altKey || event.metaKey || event.ctrlKey) return;
    if (event.key === "ArrowRight") { event.preventDefault(); advance(); }
    if (event.key === "ArrowLeft") { event.preventDefault(); previous(); }
  });
  useEffect(() => {
    document.addEventListener("keydown", keys);
    return () => document.removeEventListener("keydown", keys);
  }, []);

  const onHold = event => {
    if (!event.isPrimary || event.button !== 0 || event.target.closest("button")) return;
    press.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
  };
  const onRelease = event => {
    const start = press.current;
    press.current = null;
    if (!start || event.pointerId !== start.id || Math.hypot(start.x - event.clientX, start.y - event.clientY) > 12) return;
    const rect = stage.current.getBoundingClientRect();
    if (event.clientX < rect.left + rect.width / 2) previous();
    else advance();
  };

  const current = beatIndex + 1;
  return <section className="bl-wrapped-cinematic" data-cinema-tone={tone} data-reduced={reduced || undefined}
    data-chapter-id={chapter.id} data-chapter-index={index} data-beat-index={beatIndex}
    data-complete={complete ? "true" : "false"} data-replay={replay || undefined} aria-label={`${chapter.title}, chapter ${index + 1} of ${count}`}
    ref={stage} onPointerDown={onHold} onPointerUp={onRelease} onPointerCancel={() => { press.current = null; }}>
    <Background kind={sceneKind(chapter)} />
    <div className="bl-cinema-top">
      <p className="bl-cinema-kicker">{preview ? "ADMIN PREVIEW · PROVISIONAL" : communityName || "2026 · YOUR SEASON"}</p>
      <div className="bl-cinema-chapters" aria-label={`Chapter ${index + 1} of ${count}`}>
        {Array.from({ length: count }, (_, i) => <span key={i} data-state={i < index || (i === index && complete) ? "past" : i === index ? "current" : "next"} />)}
      </div>
      <p className="bl-cinema-chapter-title">{displayNumber(index)} / {String(count).padStart(2, "0")} <span>·</span> {chapter.title}</p>
    </div>
    <div className="bl-cinema-viewport">
      <div className="bl-cinema-reveal" key={`${chapter.id}-${beatIndex}-${restart}`} aria-live="polite" aria-atomic="true">
        <Beat beat={beat} chapter={chapter} reduced={reduced} />
      </div>
    </div>
    <div className="bl-cinema-bottom">
      {beats.length > 1 && <div className="bl-cinema-beat-track" aria-label={`Reveal ${current} of ${beats.length}`}>
        {beats.map((_, i) => <span key={i} data-state={i < beatIndex || complete ? "past" : i === beatIndex ? "current" : "next"} />)}
      </div>}
      <div className="bl-cinema-controls">
        <button type="button" className="bl-cinema-previous" onClick={previous} aria-label={replay ? "Replay this highlight from the beginning" : "Previous highlight"}>{replay ? "↶ Again" : "‹ Previous"}</button>
        {replay && <button type="button" className="bl-cinema-back-ball" onClick={onReturn}>Return to ball</button>}
        <button type="button" className="bl-cinema-next" onClick={advance} aria-label={complete ? replay ? "Return to summary ball" : "Next highlight" : "Reveal the chapter payoff"}>
          {complete ? replay ? "Done ›" : index === count - 1 ? "Your ball ›" : "Tap to continue ›" : "Tap to reveal ›"}
        </button>
      </div>
    </div>
  </section>;
}

export default function WrappedCinematic({ chapters, index, onNext, onPrevious, reduced = false, preview = false, communityName, replay = false, onReturn, startBeat = 0 }) {
  const chapter = chapters?.[index];
  if (!chapter) return null;
  return <Timeline key={`${chapter.id}-${index}-${startBeat}`} chapter={chapter} index={index} count={chapters.length} onNext={onNext} onPrevious={onPrevious}
    reduced={reduced} preview={preview} communityName={communityName} replay={replay} onReturn={onReturn} startBeat={startBeat} />;
}
