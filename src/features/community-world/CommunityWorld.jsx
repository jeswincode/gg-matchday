import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import CompanionPlayer from "../companion/CompanionPlayer";
import { ballersMark } from "../ballers/entryAppearance";
import { matchdayApiBase } from "../../lib/api";
import { CLUB_SLOTS, distance, FACILITIES, pathToClub, pathToFacility } from "./worldGeometry";
import useWorldCamera from "./useWorldCamera";
import useWorldRoom from "./useWorldRoom";
import { worldRequest } from "./worldTransport";
import "./community-world.css";

const actions = {
  stadium: [["Upcoming fixtures", "fixtures"], ["Match results", "results"]],
  hq: [["Community chat", "chat"], ["Calendar", "calendar"], ["Community settings", "settings"]],
  plaza: [["Community chat", "chat"]],
  training: [["Player rankings", "rankings"], ["Squad", "squad"]],
  arcade: [["Play Inferno Keep-Up", "inferno"]],
};
function markerStyle(point) { return { left: point[0] * 100 + "%", top: point[1] * 100 + "%" }; }

function MapAvatar({ member, self = false, onSelect, position, action, facing }) {
  const point = position || [member.x, member.y];
  const body = <>
    {self && <span className="cw-avatar-ring" />}
    <CompanionPlayer look={member.look} action={action || member.action} facing={facing || member.facing} />
    <span className="cw-avatar-label">{self ? "YOU" : member.name}</span>
    {member.event?.type === "wave" && <span className="cw-wave" key={member.event.id} aria-hidden="true">✋</span>}
  </>;
  return self
    ? <div className="cw-avatar cw-self" style={markerStyle(point)}>{body}</div>
    : <button type="button" className="cw-avatar cw-other" style={markerStyle(point)}
      onClick={() => onSelect(member.id)} aria-label={"Interact with " + member.name}>{body}</button>;
}

function LiveMap({ room, clubs, theme, onExit, onNavigate, onRefreshClubs, brandName, brandMark }) {
  const self = room.snapshot.self;
  const zone = self.zone || "world";
  const privateClub = zone.startsWith("club:");
  const district = zone.startsWith("district");
  const page = Number(zone.split(":")[1] || 0);
  const [position, setPosition] = useState(() => [self.x, self.y]);
  const [facing, setFacing] = useState(self.facing || "right");
  const [walking, setWalking] = useState(false);
  const [facility, setFacility] = useState(null);
  const [target, setTarget] = useState(null);
  const [memberId, setMemberId] = useState(null);
  const [showList, setShowList] = useState(false);
  const [notice, setNotice] = useState("");
  const route = useRef(null);
  const local = useRef(position);
  const sentAt = useRef(0);
  const busy = useRef(false);
  const lastRequest = useRef(0);
  const pendingMove = useRef(null);
  const { attachViewport, attachScene, handlers, startFollow, track, adjust, center } = useWorldCamera();
  const club = privateClub ? clubs.find(item => item.id === zone.slice(5)) : null;
  const pageClubs = clubs.slice(page * 4, page * 4 + 4);
  const members = room.status === "Live" ? room.snapshot.players : [self];
  const selectedMember = members.find(item => item.id === memberId);
  const currentFacility = !district && !privateClub ? FACILITIES[facility] : null;
  const selectedClub = district ? clubs.find(item => item.id === facility) : null;
  const panels = !privateClub && !district ? Object.entries(FACILITIES).map(([id, value]) => ({ id, ...value }))
    : district ? pageClubs.map((item, index) => ({ id: item.id, name: item.name, ...CLUB_SLOTS[index], club: item })) : [];
  const flush = useEffectEvent(async () => {
    if (busy.current || !pendingMove.current || performance.now() - lastRequest.current < 190) return;
    lastRequest.current = performance.now();
    const move = pendingMove.current;
    pendingMove.current = null;
    busy.current = true;
    const result = await room.send(move);
    busy.current = false;
    if (!result) {
      route.current = null;
      pendingMove.current = null;
      setWalking(false);
      setTarget(null);
    }
  });
  function choose(id) {
    if (room.status !== "Live" || privateClub) return;
    const path = district ? pathToClub(local.current, pageClubs.findIndex(item => item.id === id)) : pathToFacility(local.current, id);
    if (!path.length) return;
    setMemberId(null);
    setFacility(null);
    setShowList(false);
    setTarget(id);
    route.current = { id, path, segment: 0, progress: 0 };
    startFollow();
    setWalking(true);
  }
  const animate = useEffectEvent((now, delta) => {
    const current = route.current;
    if (current) {
      let remaining = Math.min(0.10, delta / 1000) * 285;
      while (remaining > 0 && current.segment + 1 < current.path.length) {
        const a = current.path[current.segment], b = current.path[current.segment + 1];
        const length = Math.max(0.001, distance(a, b));
        const rest = length - current.progress;
        if (remaining >= rest) {
          current.segment++;
          current.progress = 0;
          remaining -= rest;
        } else {
          current.progress += remaining;
          remaining = 0;
        }
      }
      const a = current.path[current.segment], b = current.path[current.segment + 1];
      const completed = !b;
      const q = completed ? 0 : current.progress / Math.max(0.001, distance(a, b));
      const point = completed ? a : [a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q];
      const direction = completed ? facing : b[0] > a[0] ? "right" : "left";
      local.current = point;
      setPosition(point);
      setFacing(direction);
      track(point);
      if (completed || now - sentAt.current >= 400) {
        sentAt.current = now;
        pendingMove.current = { action: "move", x: point[0], y: point[1], facing: direction };
      }
      if (completed) {
        route.current = null;
        setWalking(false);
        setFacility(current.id);
        setTarget(null);
      }
    }
    if (pendingMove.current && now - sentAt.current >= 0) void flush();
  });
  useEffect(() => {
    let frame, previous;
    function tick(now) {
      if (previous !== undefined) animate(now, now - previous);
      previous = now;
      frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, []);
  const updateAuthoritative = useEffectEvent(() => {
    if (route.current || busy.current || pendingMove.current) return;
    const next = [self.x, self.y];
    if (distance(local.current, next) > 2) {
      local.current = next;
      setPosition(next);
    }
  });
  useEffect(() => { updateAuthoritative(); }, [self.x, self.y]);
  async function perform(body) {
    route.current = null;
    pendingMove.current = null;
    setWalking(false);
    setTarget(null);
    const started = performance.now();
    while (busy.current && performance.now() - started < 2500) await new Promise(resolve => setTimeout(resolve, 35));
    if (busy.current) return null;
    const delay = Math.max(0, 190 - (performance.now() - lastRequest.current));
    if (delay) await new Promise(resolve => setTimeout(resolve, delay));
    const result = await room.send(body);
    if (result) setFacility(null);
    return result;
  }
  function moveInside(point) {
    if (!privateClub || room.status !== "Live") return;
    route.current = { id: null, path: [local.current, point], segment: 0, progress: 0 };
    setMemberId(null);
    setWalking(true);
  }
  async function wave() {
    if (!selectedMember) return;
    if (await perform({ action: "wave", target: selectedMember.id })) setNotice("You waved to " + selectedMember.name + ".");
  }
  async function openDistrict(block = 0) {
    await onRefreshClubs();
    await perform({ action: "enterDistrict", page: block });
  }
  function memberSelected(id) {
    setFacility(null);
    setMemberId(id);
    setNotice("");
  }
  const mapImage = district ? "/community-world/club-district.webp" : "/community-world/campus.webp";
  return <>
    {!privateClub ? <div className="cw-viewport" ref={attachViewport} tabIndex={0}
      aria-label="Community map. Drag or use arrow keys to pan; pinch or use plus and minus to zoom."
      {...handlers}>
      <div className="cw-scene" ref={attachScene}>
        <img className="cw-map" src={mapImage} alt={district ? "Club district" : "Community campus"} draggable="false" />
        {panels.map(panel => <button type="button" className="cw-marker"
          data-selected={target === panel.id || undefined} key={panel.id} style={markerStyle(panel.label)}
          aria-label={"Walk to " + panel.name} onClick={() => choose(panel.id)}>
          {panel.club?.logoUrl && <img className="cw-crest" alt="" src={panel.club.logoUrl} referrerPolicy="no-referrer" />}
          <span>{panel.name}</span>
          {panel.club && <small>{panel.club.canEnter ? "YOUR CLUB" : "MEMBERS ONLY"}</small>}
          <i />
        </button>)}
        {district && Array.from({ length: 4 - pageClubs.length }, (_, index) => {
          const slot = CLUB_SLOTS[pageClubs.length + index];
          return <span className="cw-marker cw-reserved" key={index} style={markerStyle(slot.label)}>Available plot</span>;
        })}
        {members.filter(member => member.id !== self.id).map(member => <MapAvatar key={member.id} member={member} onSelect={memberSelected} />)}
        <MapAvatar member={self} self position={position} action={walking ? "walk" : self.action} facing={facing} />
      </div>
    </div> : <section className="cw-interior" aria-label={club?.name || "Clubhouse"}>
      <div className="cw-interior-heading">{club?.logoUrl && <img alt="" src={club.logoUrl} referrerPolicy="no-referrer" />}
        <small>PRIVATE CLUBHOUSE</small><h2>{club?.name || "Your club"}</h2>
        <p>Only current club members can enter. Meet your team here.</p></div>
      <div className="cw-interior-members">
        <button className="cw-interior-floor" type="button" aria-label="Walk across the clubhouse"
          onClick={event => {
            const rect = event.currentTarget.getBoundingClientRect();
            if (event.detail === 0) moveInside([0.5, 0.65]);
            else moveInside([Math.max(0.08, Math.min(0.92, (event.clientX - rect.left) / rect.width)),
              Math.max(0.15, Math.min(0.92, (event.clientY - rect.top) / rect.height))]);
          }} />
        <MapAvatar member={self} self position={position} action={walking ? "walk" : self.action} facing={facing} />
        {members.filter(member => member.id !== self.id).map(member =>
          <MapAvatar key={member.id} member={member} onSelect={memberSelected} />)}
      </div>
      <button type="button" className="cw-action" onClick={() => perform({ action: "leaveClubhouse" })}>Return to club district</button>
    </section>}
    <header className="cw-header">
      <button type="button" className="cw-close" aria-label="Close Community World" onClick={onExit}>‹</button>
      <img alt="" src={brandMark || ballersMark(theme)} />
      <div><small>{brandName}</small><h1>{privateClub ? "CLUBHOUSE" : district ? "CLUB DISTRICT" : "COMMUNITY WORLD"}</h1></div>
      <span className="cw-live" data-live={room.status === "Live" || undefined}>{room.status === "Live" ? members.length + " HERE" : room.status}</span>
    </header>
    {!privateClub && <div className="cw-tools">
      <button type="button" aria-label="Zoom in" onClick={() => adjust(1.25)}>+</button>
      <button type="button" aria-label="Zoom out" onClick={() => adjust(0.8)}>−</button>
      <button type="button" aria-label="Center on Companion" onClick={() => center(local.current)}>⌾</button>
      <button type="button" aria-label="Show facilities" onClick={() => { setShowList(value => !value); setFacility(null); setMemberId(null); }}>☰</button>
    </div>}
    {district && <nav className="cw-district-nav" aria-label="Club district blocks">
      <button type="button" onClick={() => perform({ action: "leaveDistrict" })}>‹ Campus</button>
      {clubs.length > 4 && <>
        <button type="button" disabled={page === 0} onClick={() => openDistrict(page - 1)}>‹</button>
        <span>{page + 1} / {Math.max(1, Math.ceil(clubs.length / 4))}</span>
        <button type="button" disabled={(page + 1) * 4 >= clubs.length} onClick={() => openDistrict(page + 1)}>›</button>
      </>}
    </nav>}
    <p className="cw-tip" role="status">{target ? "Walking to " + panels.find(item => item.id === target)?.name : room.error || notice || (privateClub ? "Tap a club member to interact" : "Drag to explore · Tap a facility")}</p>
    {showList && <aside className="cw-sheet cw-drawer"><h2>Explore {district ? "clubs" : "facilities"}</h2>
      {panels.map(panel => <button type="button" className="cw-action" key={panel.id} onClick={() => choose(panel.id)}>
        {panel.name} <span>›</span></button>)}
      <h3>Members here</h3>
      {members.filter(member => member.id !== self.id).map(member => <button type="button" key={member.id}
        className="cw-action" onClick={() => { setShowList(false); memberSelected(member.id); }}>{member.name} <span>›</span></button>)}
      {!members.some(member => member.id !== self.id) && <p>No other members here yet.</p>}
    </aside>}
    {currentFacility && <section className="cw-sheet" aria-label={currentFacility.name}>
      <button type="button" className="cw-sheet-close" onClick={() => setFacility(null)} aria-label="Close facility">×</button>
      <small>COMMUNITY WORLD</small><h2>{currentFacility.name}</h2>
      {facility === "district" ? <button type="button" className="cw-action" onClick={() => openDistrict()}>Explore club district <span>›</span></button>
        : (actions[facility] || []).filter(([,key]) => onNavigate[key]).map(([label,key]) =>
          <button type="button" className="cw-action" key={key} onClick={onNavigate[key]}>{label}<span>›</span></button>)}
      {facility === "arcade" && !onNavigate.inferno && <p>Inferno Keep-Up is currently playable on mobile.</p>}
    </section>}
    {selectedClub && <section className="cw-sheet" aria-label={selectedClub.name}>
      <button type="button" className="cw-sheet-close" onClick={() => setFacility(null)} aria-label="Close clubhouse">×</button>
      {selectedClub.logoUrl && <img className="cw-sheet-crest" alt="" src={selectedClub.logoUrl} referrerPolicy="no-referrer" />}
      <small>CLUBHOUSE</small><h2>{selectedClub.name}</h2>
      <p>{selectedClub.canEnter ? "Your private club meeting place." : "Only current members of this club can enter."}</p>
      <button type="button" className="cw-action" disabled={!selectedClub.canEnter || room.status !== "Live"}
        onClick={() => perform({ action: "enterClubhouse", clubId: selectedClub.id })}>Enter clubhouse <span>›</span></button>
    </section>}
    {selectedMember && <section className="cw-sheet" aria-label={"Interact with " + selectedMember.name}>
      <button type="button" className="cw-sheet-close" onClick={() => setMemberId(null)} aria-label="Close member">×</button>
      <small>MEMBER ONLINE</small><h2>{selectedMember.name}</h2>
      <button type="button" className="cw-action" disabled={room.status !== "Live"} onClick={wave}>Wave <span>✋</span></button>
    </section>}
  </>;
}

export default function CommunityWorld({ onClose, theme, brandName, brandMark, navigate }) {
  const dialog = useRef(null);
  const [base] = useState(matchdayApiBase);
  const room = useWorldRoom(base);
  const [clubs, setClubs] = useState([]);
  const fetchClubs = async () => {
    try {
      const data = await worldRequest(base, "clubhouses");
      setClubs(Array.isArray(data.clubs) ? data.clubs : []);
    } catch { /* Club directory is refreshed when entering the district. */ }
  };
  useEffect(() => {
    const controller = new AbortController();
    worldRequest(base, "clubhouses", { signal: controller.signal }).then(data => {
      if (!controller.signal.aborted) setClubs(Array.isArray(data.clubs) ? data.clubs : []);
    }).catch(() => {});
    return () => controller.abort();
  }, [base]);
  useLayoutEffect(() => {
    const node = dialog.current;
    const previous = document.activeElement;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    node.showModal();
    return () => {
      node.close();
      document.body.style.overflow = overflow;
      if (previous?.isConnected) previous.focus({ preventScroll: true });
    };
  }, []);
  const zone = room.snapshot?.self?.zone || "world";
  return createPortal(<dialog className="cw-world" data-theme={theme} ref={dialog} aria-label="Community World"
    onCancel={event => { event.preventDefault(); onClose(); }}>
    {room.snapshot ? <LiveMap key={zone} room={room} clubs={clubs} theme={theme} onExit={onClose} brandName={brandName}
      brandMark={brandMark} onNavigate={navigate} onRefreshClubs={fetchClubs} />
      : <section className="cw-loading"><img alt="" src={ballersMark(theme)} /><h1>COMMUNITY WORLD</h1>
        <p role="status">{room.error || "Connecting to your community…"}</p>
        {room.error && <button type="button" className="cw-action" onClick={room.retry}>Retry connection</button>}
        <button type="button" className="cw-action" aria-label="Close Community World" onClick={onClose}>Return to Ballers</button></section>}
  </dialog>, document.body);
}
