import { useEffect, useEffectEvent, useId, useLayoutEffect, useRef, useState } from "react";
import BallersIcon from "../ballers/BallersIcon";
import { ALL_STARS_BALL_DOM_FILTER, ALL_STARS_BALL_SMALL } from "../companion/allStarsBall";
import "./wrapped-cinematic.css";
import WrappedEditorialBeat from "./WrappedEditorialBeat";
import { PersonalHighlight, PairedMonths, EvidenceGroups } from "./WrappedPersonalHighlights";

// Each highlight is a short editorial scene, not a separate card for every
// metric. The data determines its beats; the presentation never guesses a
// player, score or honour.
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
  if (beat.editorial) return beat.editorial.holdMs;
  const length = [beat.eyebrow, beat.headline, beat.detail, beat.value, beat.personal?.label, beat.personal?.value, beat.personal?.detail]
    .reduce((total, text) => total + String(text || "").split(/\s+/).filter(Boolean).length, 0);
  const itemWords = (beat.items || []).reduce((total, item) =>
    total + [item.label, item.detail, item.value].reduce((sum, text) => sum + String(text || "").split(/\s+/).filter(Boolean).length, 0), 0);
  // 350 ms entrance, at least two seconds to actually read the reveal,
  // and more time for longer names or a multi-row comparison.
  if (/HONOURS/i.test(beat.eyebrow || "")) return Math.max(2600, Math.min(8500, 1300 + (length + itemWords) * 175 + (beat.items?.length || 0) * 220));
  return Math.max(beat.style === "tease" ? 3400 : 3100, Math.min(9500, 1600 + (length + itemWords) * 190 + (beat.items?.length || 0) * 220));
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
  if (style === "months" && items.every(item => /^\d+$/.test(item.value) && /^\d+$/.test(item.personal))) return <PairedMonths items={items} NumberReveal={NumberReveal} reduced={reduced}/>;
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
    <img key={i} src={ALL_STARS_BALL_SMALL} alt="" draggable={false} style={{ filter: ALL_STARS_BALL_DOM_FILTER, "--item-index": i }} />)}</div>;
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

function HonourTrophy({ title, reveal }) {
  const name = String(title || "").toLowerCase();
  const icon = /boot|goal/.test(name) ? "boot" : /defen/.test(name) ? "shield" :
    /assist|offen/.test(name) ? "star" : /player.*year|player.*season/.test(name) ? "crown" : "cup";
  return <div className="bl-cinema-honour-trophy" data-reveal={reveal || undefined} aria-hidden="true">
    <div className="bl-cinema-medal-rays" />
    <svg viewBox="0 0 160 160" role="presentation">
      <path className="bl-cinema-medal-edge" d="M80 5 145 43 145 117 80 155 15 117 15 43Z" />
      <path className="bl-cinema-medal-face" d="M80 13 138 47 138 113 80 147 22 113 22 47Z" />
      {icon === "boot" && <path className="bl-cinema-medal-icon" d="M49 50 68 50 74 73 111 88Q119 91 119 103H40V85L49 77ZM45 103V111M61 103V111M101 103V111" />}
      {icon === "shield" && <path className="bl-cinema-medal-icon" d="M48 48 80 39 112 48V78Q112 103 80 119Q48 103 48 78Z M64 80 76 92 96 67" />}
      {icon === "star" && <path className="bl-cinema-medal-icon" d="M80 35 92 65 124 67 100 88 107 121 80 104 53 121 60 88 36 67 68 65Z" />}
      {icon === "crown" && <path className="bl-cinema-medal-icon" d="M39 55 61 76 80 43 99 76 121 55 109 110H51Z M51 117H109" />}
      {icon === "cup" && <path className="bl-cinema-medal-icon" d="M53 44H107V76Q107 96 80 101Q53 96 53 76Z M53 53H35V65Q35 83 55 84 M107 53H125V65Q125 83 105 84 M80 101V115 M60 116H100V125H60Z" />}
    </svg>
    <div className="bl-cinema-medal-sparkles">{Array.from({ length: 12 }, (_, i) => <i key={i} style={{ "--angle": (i * 30) + "deg", "--spark": i }} />)}</div>
  </div>;
}

function SceneMotif({ beat, chapter }) {
  if (chapter.id === "honours" && beat.style !== "list") return <HonourTrophy title={beat.headline} reveal={Boolean(beat.value)} />;
  const title = String(beat.headline || "").toLowerCase();
  const numeric = /^\d+$/.test(String(beat.value)) ? Number(beat.value) : 0;
  if (chapter.id === "community" && /players/.test(title) && numeric > 0) {
    return <div className="bl-cinema-roster" aria-hidden="true">{Array.from({length: Math.min(32, numeric)}, (_, i) => <i key={i} style={{"--item-index":i}} />)}</div>;
  }
  if (chapter.id === "duo" && beat.style !== "duo" && beat.style !== "tease") {
    const pair = chapter.beats?.find(entry => entry.style === "duo")?.detail;
    return <Jerseys pair={pair} />;
  }
  if (beat.style === "score") return <div className="bl-cinema-score-motif" aria-hidden="true">
    <svg viewBox="0 0 180 72" role="presentation"><path d="M10 61V12H170V61M10 12 24 5H156L170 12M24 5V53H156V5M10 26H170M10 41H170M10 56H170M35 12V61M57 12V61M79 12V61M101 12V61M123 12V61M145 12V61"/></svg>
    <img src={ALL_STARS_BALL_SMALL} alt="" draggable={false} style={{filter:ALL_STARS_BALL_DOM_FILTER}} />
  </div>;
  if (beat.style !== "stat" || !numeric) return null;
  if (/goals|scor|assist|contribution/.test(title)) return <div className="bl-cinema-ball-orbit" aria-hidden="true">
    <i /><i /><img src={ALL_STARS_BALL_SMALL} alt="" draggable={false} style={{filter:ALL_STARS_BALL_DOM_FILTER}} />
  </div>;
  if (/matches|showed up|appearance|year under/.test(title)) return <svg className="bl-cinema-pitch-motif" viewBox="0 0 196 86" aria-hidden="true">
    <g><rect x="5" y="5" width="186" height="76" rx="3"/><path d="M98 5V81M5 24H35V62H5M191 24H161V62H191"/><circle cx="98" cy="43" r="14"/><circle cx="98" cy="43" r="2"/></g>
    <path className="bl-cinema-pitch-trail" d="M43 59 82 43 122 24 151 39" /><circle className="bl-cinema-pitch-point" cx="151" cy="39" r="5"/>
  </svg>;
  return null;
}

function VisualRecord({ beat, chapter }) {
  const title = String(beat.headline || "");
  const v = Number(beat.value);
  const own = Number(beat.personal?.value);
  const streak = /scoring streak|winning streak|longest scoring run|longest winning run/i.test(title);
  const wins = /winning streak|winning run/i.test(title);
  if (streak && Number.isInteger(v) && v > 0 && v <= 24) {
    const row = (label, count, mine) => <div className="bl-inline-visual-line" data-mine={mine || undefined}>
      <span>{label}</span><div className="bl-inline-visual-marks">{Array.from({length:v}, (_, i) => <i key={i} data-active={i<count || undefined} style={{"--mark":i}}>
        {wins ? "W" : <img src={ALL_STARS_BALL_SMALL} style={{filter:ALL_STARS_BALL_DOM_FILTER}} alt="" />}
      </i>)}</div><b>{count}</b>
    </div>;
    return <div className="bl-inline-visual" aria-label={`Record ${v}${Number.isFinite(own) ? ", your streak "+own : ""}`}>
      {row(chapter.scope === "community" ? "Community record" : "Your record",v,false)}
      {Number.isFinite(own) && row("Your streak",own,true)}
    </div>;
  }
  if (/three-goal club|clean sweeps/i.test(title) && beat.groups?.[0]?.rows?.length) {
    const rows=beat.groups[0].rows;
    const leaders=rows.slice(0,3);
    const my=rows.find(r=>r.mine);
    const shown=[...leaders,...(my&&!leaders.includes(my)?[my]:!my&&Number.isFinite(own)?[{label:"You",value:String(own),mine:true}]:[])];
    const max=Math.max(1,...rows.map(r=>Number(r.value)));
    return <div className="bl-inline-ranking-visual" aria-label="Leading players and your contribution">
      {shown.map((r,i)=><div key={i} data-mine={r.mine||undefined} style={{"--mark":i}}>
        <span title={r.label}>{r.mine?"You":r.label}</span><div><i style={{width:(Number(r.value)/max*100)+"%"}}/></div><b>{r.value}</b>
      </div>)}
    </div>;
  }
  if (beat.style === "score" && /^\d+\s*[–-]\s*\d+$/.test(String(beat.value))) {
    const [a,b] = String(beat.value).split(/[–-]/).map(Number);
    if (a+b <= 16) return <div className="bl-inline-scoreballs" aria-hidden="true">
      {[a,b].map((n,j)=><div key={j}>{Array.from({length:n},(_,i)=><img key={i} style={{"--mark":i+j*2,filter:ALL_STARS_BALL_DOM_FILTER}} src={ALL_STARS_BALL_SMALL} alt=""/>)}</div>)}
    </div>;
  }
  if (chapter.id==="duo" && /Combined (goals|assists)/i.test(title) && beat.items?.length===2 && v>0) {
    return <div className="bl-inline-ranking-visual" aria-label="Your contributions together">
      {beat.items.map((r,i)=><div key={i} data-mine={i===0||undefined} style={{"--mark":i}}><span title={r.label}>{i===0?"You":r.label}</span><div><i style={{width:(Number(r.value)/v*100)+"%"}}/></div><b>{r.value}</b></div>)}
    </div>;
  }
  if (chapter.id==="duo" && /Wins together/i.test(title)) {
    const [won,all]=String(beat.value).split("/").map(Number);
    if(Number.isInteger(all)&&all>0&&all<=20) return <div className="bl-inline-visual" aria-label={`${won} wins out of ${all} shared matches`}>
      <div className="bl-inline-visual-line" data-mine><span>Matches together</span><div className="bl-inline-visual-marks">{Array.from({length:all},(_,i)=><i key={i} data-active={i<won||undefined} style={{"--mark":i}}>{i<won?"W":"·"}</i>)}</div><b>{won}/{all}</b></div>
    </div>;
  }
  return null;
}

function InlineEvidence({ groups, reduced }) {
  const [opened,setOpened]=useState(false);
  const uid=useId();
  const scroller=useRef(null);
  const ranked=groups.some(g=>g.rows.some(r=>r.rank!==undefined&&r.mine));
  const jump=()=>{const root=scroller.current;const row=root?.querySelector(".bl-cinema-evidence-row[data-mine]:has(.bl-cinema-evidence-rank)");if(root&&row)root.scrollTo({top:row.getBoundingClientRect().top-root.getBoundingClientRect().top+root.scrollTop-8,behavior:reduced?"instant":"smooth"})};
  const count=groups.reduce((n,g)=>n+g.rows.length,0);
  return <div className="bl-inline-evidence" data-open={opened||undefined} onPointerDown={e=>e.stopPropagation()} onPointerUp={e=>e.stopPropagation()}>
    <button type="button" aria-expanded={opened} aria-controls={uid} onClick={()=>setOpened(v=>!v)} className="bl-inline-evidence-toggle">
      <span>{opened?"Hide details":groups.length===1?"View "+groups[0].label.replace(/ · .*$/,""):"Explore the full record"}</span><b>{count}</b><i>{opened?"⌃":"⌄"}</i>
    </button>
    {opened&&<>{ranked&&<button type="button" className="bl-inline-jump-you" onClick={jump}>Find your position ↘</button>}<div id={uid} className="bl-inline-evidence-scroll" ref={scroller} tabIndex={0} aria-label="Scroll through the full list">
      <EvidenceGroups groups={groups} reduced={reduced}/>
    </div></>}
  </div>;
}

// A record reveal builds its visual before the name payoff and the viewer's
// personal stamp. The names are authoritative ranked rows from the server.
function RecordLeaders({ beat }) {
  if (!/scoring streak|winning streak/i.test(beat.headline || "") || !beat.groups?.length) return null;
  const leaders=beat.groups[0].rows.filter(row=>row.rank===1);
  if (!leaders.length) return null;
  return <div className="bl-cinema-record-leaders">
    <span>{leaders.length===1 ? "SEASON RECORD HOLDER" : "JOINT SEASON RECORD HOLDERS"}</span>
    <strong>{leaders.slice(0,3).map(r=>r.label).join(" · ")}{leaders.length>3 ? " + "+(leaders.length-3)+" more" : ""}</strong>
  </div>;
}
function QuestionMotif({ chapter, beat }) {
  if (beat.style!=="tease" || !["months","thrillers","sweeps","streaks","perfect","duo-night"].includes(chapter.id)) return null;
  const icon=chapter.id==="months"?"calendar":chapter.id==="perfect"?"trophy":/winning/i.test(beat.eyebrow || "")?"trophy":null;
  return <div className="bl-cinema-question-motif" aria-hidden="true">
    <i/><i/>{icon ? <BallersIcon name={icon}/> : <img src={ALL_STARS_BALL_SMALL} alt="" style={{filter:ALL_STARS_BALL_DOM_FILTER}}/>}
  </div>;
}
function Beat({ beat, chapter, reduced, story, replay, communityName, preview, year }) {
  if (beat.editorial && story) return <WrappedEditorialBeat beat={beat} story={story} reduced={reduced} replay={replay} communityName={communityName} HonourTrophy={HonourTrophy} NumberReveal={NumberReveal} preview={preview} year={year}/>;
  const style = beat.style || "stat";
  if (beat.groups?.length && !beat.inline) return <div className="bl-cinema-beat bl-cinema-list-beat" data-scope={chapter.scope}>
    {beat.eyebrow && <p className="bl-cinema-eyebrow">{beat.eyebrow}</p>}
    <h2 className="bl-cinema-headline">{beat.headline || chapter.title}</h2>
    <PersonalHighlight personal={beat.personal} NumberReveal={NumberReveal} reduced={reduced}/>
    <EvidenceGroups groups={beat.groups} reduced={reduced}/>
  </div>;
  const hasValue = beat.value !== undefined && beat.value !== null && beat.value !== "";
  const honour = chapter.id === "honours" && style !== "list";
  const personal = honour ? undefined : beat.personal;
  const staged = Boolean(beat.inline && /scoring streak|winning streak/i.test(beat.headline || ""));
  const showHeadline = beat.headline && String(beat.headline).trim().toLowerCase() !== String(beat.value ?? "").trim().toLowerCase();
  return <div className="bl-cinema-beat" data-style={style} data-inline={beat.inline||undefined} data-record-reveal={staged||undefined} data-honour={honour ? hasValue ? "winner" : "suspense" : undefined} data-scope={chapter.scope} data-value={hasValue || undefined} data-items={Boolean(beat.items?.length) || undefined} data-personal={Boolean(personal) || undefined}>
    {style === "identity" && <div className="bl-cinema-identity-frame" aria-hidden="true"><span>BALLERS<span>.</span></span><span>{year+1} / PASS</span><i /></div>}
    {beat.eyebrow && <p className="bl-cinema-eyebrow">{beat.eyebrow}</p>}
    {showHeadline && <h2 className="bl-cinema-headline" data-long={String(beat.headline).length > 37 || undefined}>{beat.headline}</h2>}
    {!beat.headline && !hasValue && <h2 className="bl-cinema-headline">{chapter.title}</h2>}
    {!staged && <SceneMotif beat={beat} chapter={chapter} />}
    <QuestionMotif chapter={chapter} beat={beat}/>
    {style === "tokens" && !beat.inline && <BallMarks beat={beat} chapter={chapter} />}
    {style === "duo" && <Jerseys pair={chapter.id === "duo-night" && beat.items?.length === 2 ? beat.items.map(item => item.label).join(" + ") : beat.detail} />}
    {staged && <VisualRecord beat={beat} chapter={chapter}/>}
    <Value value={beat.value} reduced={reduced} />
    <RecordLeaders beat={beat}/>
    {!staged && <VisualRecord beat={beat} chapter={chapter}/>}
    {!beat.inline && !(chapter.id==="duo" && /Combined (goals|assists)/i.test(beat.headline||"") && Number(beat.value)>0 && beat.items?.length===2) && <Items items={beat.items} style={style} reduced={reduced} />}
    {beat.detail && <p className="bl-cinema-detail">{beat.detail}</p>}
    <PersonalHighlight personal={personal} NumberReveal={NumberReveal} reduced={reduced}/>
    {beat.inline && beat.groups?.length>0 && <InlineEvidence groups={beat.groups} reduced={reduced}/> }
  </div>;
}

// A chapter owns its own timeline, keyed by chapter ID from the controlled
// parent. Time spent in another tab does not silently consume story beats.
function Timeline({ chapter, index, chapters, onNext, onPrevious, onSelectChapter, reduced, preview, replay, onReturn, startBeat, startAtEnd, story, communityName, year, onFinalViewed, onShare }) {
  const count = chapters.length;
  const beats = chapter.beats?.length ? chapter.beats : [{ headline: chapter.title, style: "tease" }];
  const [beatIndex, setBeatIndex] = useState(() => startAtEnd ? beats.length - 1 : Math.max(0, Math.min(beats.length - 1, Number.isInteger(startBeat) ? startBeat : 0)));
  const [finished, setFinished] = useState(false);
  const [restart, setRestart] = useState(0);
  const [paused, setPaused] = useState(() => document.hidden);
  const beat = beats[beatIndex] || beats.at(-1);
  const evidence = Boolean(beat.groups?.length || beat.editorial?.interactive);
  const atLastBeat = beatIndex === beats.length - 1;
  const complete = finished || (evidence && atLastBeat);
  const finalBeat = index === count - 1 && atLastBeat;
  const finishViewing = useEffectEvent(() => onFinalViewed?.());
  // Only a published story that actually reaches the closing beat is seen.
  // Opening, closing early, a preview and chapter replays do not mark it.
  useEffect(() => { if (finalBeat && !preview && !replay) finishViewing(); }, [finalBeat, preview, replay]);
  const stage = useRef(null);
  const viewport = useRef(null);
  useLayoutEffect(() => { if (viewport.current) viewport.current.scrollTop = 0; }, [chapter.id, beatIndex, restart]);
  const press = useRef(null);
  const tone = tones.has(beat.tone) ? beat.tone : "purple";

  useEffect(() => {
    const visibility = () => setPaused(document.hidden);
    document.addEventListener("visibilitychange", visibility);
    return () => document.removeEventListener("visibilitychange", visibility);
  }, []);

  useEffect(() => {
    if (finished || evidence) return;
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
  }, [beatIndex, beats.length, beat, finished, restart, evidence]);

  const replayStops = replay && beat.editorial?.phase === "answer" && !beat.editorial.replayThrough;
  const advance = () => {
    if (replayStops) { onReturn?.(); return; }
    if (!atLastBeat) { setBeatIndex(n => n + 1); setFinished(false); return; }
    if (replay) onReturn?.();
    else onNext?.();
  };
  const previous = () => {
    if (beatIndex > 0) { setBeatIndex(n => n - 1); setFinished(false); return; }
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
    press.current = { id: event.pointerId, x: event.clientX, y: event.clientY, scroll: viewport.current?.scrollTop || 0 };
  };
  const onRelease = event => {
    const start = press.current;
    press.current = null;
    if (!start || event.pointerId !== start.id || Math.abs((viewport.current?.scrollTop || 0) - start.scroll) > 4 || Math.hypot(start.x - event.clientX, start.y - event.clientY) > 12) return;
    const rect = stage.current.getBoundingClientRect();
    if (event.clientX < rect.left + rect.width / 2) previous();
    else advance();
  };

  const current = beatIndex + 1;
  return <section className="bl-wrapped-cinematic" data-cinema-tone={tone} data-reduced={reduced || undefined}
    data-chapter-id={chapter.id} data-chapter-index={index} data-beat-index={beatIndex}
    data-editorial={Boolean(beat.editorial&&story)||undefined} data-evidence={evidence || undefined} data-complete={complete ? "true" : "false"} data-paused={paused || undefined} data-replay={replay || undefined} aria-label={`${chapter.title}, chapter ${index + 1} of ${count}`}
    ref={stage} onPointerDown={onHold} onPointerUp={onRelease} onPointerCancel={() => { press.current = null; }}>
    <Background kind={beat.editorial?.kind || sceneKind(chapter)} />
    {preview && <p className="bl-cinema-kicker bl-cinema-preview">ADMIN PREVIEW · Provisional</p>}
    <div className="bl-cinema-viewport" ref={viewport} tabIndex={evidence ? 0 : undefined} aria-label={evidence ? "Scrollable highlight details" : undefined}>
      <div className="bl-cinema-reveal" key={`${chapter.id}-${beatIndex}-${restart}`} aria-live={evidence ? "off" : "polite"} aria-atomic={!evidence}>
        <Beat beat={beat} chapter={chapter} reduced={reduced} story={story} replay={replay} communityName={communityName} preview={preview} year={year} />
        {finalBeat && !preview && onShare && <button type="button" className="bl-cinema-share-season" aria-label="Share this season card" onClick={onShare}>Share season card <span aria-hidden="true">↗︎</span></button>}
      </div>
    </div>
    <div className="bl-cinema-bottom">
      <div className="bl-cinema-chapters" aria-label={`Highlight ${index + 1} of ${count}`}>
        {chapters.map((entry, i) => <button type="button" key={entry.id} aria-label={`Highlight ${i + 1}: ${entry.title}`}
          aria-current={i === index ? "step" : undefined} disabled={replay && i !== index}
          data-state={i < index || (i === index && complete) ? "past" : i === index ? "current" : "next"}
          onClick={() => { if (i === index) { setBeatIndex(0); setFinished(false); setRestart(n => n + 1); } else onSelectChapter?.(i); }}>
          <span key={i === index ? `${beatIndex}-${restart}` : i} style={{ "--segment-from": i === index ? beatIndex / beats.length : 0,
            "--segment-to": i === index ? current / beats.length : 1,
            "--segment-time": `${beatDuration(beat)}ms` }} />
        </button>)}
      </div>
      <div className="bl-cinema-controls">
        <button type="button" className="bl-cinema-previous" onClick={previous} aria-label={replay ? "Replay this highlight from the beginning" : "Previous highlight"}>{replay ? "↶ Again" : "‹ Previous"}</button>
        {replay && <button type="button" className="bl-cinema-back-ball" onClick={onReturn}>Return to ball</button>}
        <button type="button" className="bl-cinema-next" onClick={advance} aria-label={atLastBeat || replayStops ? replay ? "Return to summary ball" : "Next highlight" : "Next reveal"}>
          {atLastBeat || replayStops ? replay ? "Done ›" : index === count - 1 ? "Your ball ›" : "Tap to continue ›" : "Tap to reveal ›"}
        </button>
      </div>
    </div>
  </section>;
}

export default function WrappedCinematic({ chapters, index, onNext, onPrevious, onSelectChapter, reduced = false, preview = false, replay = false, onReturn, startBeat = 0, startAtEnd = false, story, communityName, year=2026, onFinalViewed, onShare }) {
  const chapter = chapters?.[index];
  if (!chapter) return null;
  return <Timeline key={`${chapter.id}-${index}-${startBeat}-${startAtEnd}`} chapter={chapter} index={index} chapters={chapters} onNext={onNext} onPrevious={onPrevious} onSelectChapter={onSelectChapter}
    reduced={reduced} preview={preview} replay={replay} onReturn={onReturn} startBeat={startBeat} startAtEnd={startAtEnd} story={story} communityName={communityName} year={year} onFinalViewed={onFinalViewed} onShare={onShare} />;
}
