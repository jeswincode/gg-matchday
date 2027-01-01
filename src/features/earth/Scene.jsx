import { memo, useLayoutEffect, useImperativeHandle, useEffectEvent, useRef, useState, useMemo } from "react";
import { frame as shot, streetPoint, streetTile } from "../../../shared/riverfront";
import RiverfrontStage from "./RiverfrontStage";
import { loadRiverfront, streetTarget, behindSurface } from "./riverfrontLayers";
import CompanionPlayer from "../companion/CompanionPlayer";
import { loadKit } from "./sprites";
import { cityPoint, cityTile, waterfront, furniture } from "./riverfront";
import { kingdomGround } from "./kingdomGround";
import KingdomProp from "./KingdomProp";
import { loadKingdomKit, makeDepthIndex, generatedTarget, avatarOcclusion } from "./kingdomArt";
import { kingdomPoint, kingdomTile, KINGDOM_PPM, KINGDOM_TILE_Y } from "../../../shared/generatedKingdom";
import InteriorStage from "./InteriorStage";
import { interiorKey, loadInteriorKit, interiorOcclusion, interiorTarget } from "./interiorArt";
import { interiorPoint, interiorTile } from "../../../shared/earthInterior";
import { project as roomPoint, unproject as roomTile, ground } from "./paint";
import { paintProp } from "./props";
import { point, routeTo } from "../../../shared/earthMap";

const Floor = memo(function Floor({ map, gold, kit }) {
  const ref = useRef();
  useLayoutEffect(() => {
    const c = ref.current.getContext("2d");
    if (map.generated) {
      c.setTransform(1, 0, 0, 1, 250, 340);
      kingdomGround(c, map, kit);
    } else if (map.city) {
      c.setTransform(2, 0, 0, 2, 560, 640);
      waterfront(c, map, kit, gold);
    } else {
      c.setTransform(1, 0, 0, 1, 450, 360);
      ground(c, map, gold);
    }
  }, [map, gold, kit]);
  if (map.generated) return <canvas ref={ref} width="1700" height="1100" style={{left:-250,top:-340}}/>;
  return map.city ? (
    <canvas
      ref={ref}
      width="2640"
      height="2040"
      style={{ width: 1320, height: 1020, left: -280, top: -320 }}
    />
  ) : (
    <canvas ref={ref} width="1600" height="1060" style={{ left: -450, top: -360 }} />
  );
});
const Prop = memo(function Prop({ item, gold, label, earned, crest, kit, city }) {
  const ref = useRef();
  const [x, y] = (city ? cityPoint : roomPoint)(item.x, item.y);
  const width = item.w * 14 + item.d * 6 + 86,
    height = item.d * 9 + 162;
  const ratio = city ? 2 : 1;
  useLayoutEffect(() => {
    const c = ref.current.getContext("2d");
    c.setTransform(ratio, 0, 0, ratio, 0, 0);
    c.clearRect(0, 0, width, height);
    c.translate(width / 2, height - 18);
    if (city) furniture(c, item, gold, kit);
    else paintProp(c, item, gold, label, earned);
  }, [item, gold, label, earned, width, height, kit, ratio, city]);
  return (
    <div data-prop={item.kind} data-depth={item.y} style={{ left: x, top: y + 4, zIndex: 100 * item.y }}>
      <canvas
        ref={ref}
        width={width * ratio}
        height={height * ratio}
        style={{ width, height, left: -width / 2, top: 18 - height }}
      />
      {crest && (
        <img
          className="be-crest"
          src={crest}
          alt=""
          onError={(e) => {
            e.currentTarget.hidden = true;
          }}
        />
      )}
    </div>
  );
});

const directions = {
  ArrowLeft: [-1, 0],
  a: [-1, 0],
  ArrowRight: [1, 0],
  d: [1, 0],
  ArrowUp: [0, -1],
  w: [0, -1],
  ArrowDown: [0, 1],
  s: [0, 1],
};
const distance = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
function neighbour(map, from, dir) {
  const next = point(from.x + dir[0], from.y + dir[1]);
  return map.walkable(next) ? next : null;
}
const clamp = (v, min, max) => Math.max(min, Math.min(v, max));

export default function Scene({ map, items, gold, snapshot, send, onUse, onNear, controller, paused }) {
  const viewport = useRef(),
    stage = useRef(),
    stick = useRef();
  const river = map.riverfront;
  const project = useMemo(() => river ? streetPoint : map.generated ? (x,y) => kingdomPoint(x,y,map.elevation(x,y)) : map.interior ? (x,y)=>interiorPoint(map,x,y) : map.city ? cityPoint : roomPoint,[map,river]);
  const unproject = useMemo(()=>map.generated ? kingdomTile : river ? streetTile : map.interior ? (u,v)=>interiorTile(map,u,v) : map.city ? cityTile : roomTile,[map,river]);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const locator = useRef();
  const [loadedKit, setKit] = useState(null);
  const kit=map.interior&&loadedKit?.key!==interiorKey(map)?null:loadedKit;
  useLayoutEffect(() => {
    let live = true;
    if (map.city||map.interior)
      (river ? loadRiverfront() : map.generated ? loadKingdomKit(map.terrain) : map.interior ? loadInteriorKit(map) : loadKit(gold))
        .then((value) => {
          if (live) setKit(value);
        })
        .catch(() => {
          if (live) setFailed(true);
        });
    return () => {
      live = false;
    };
  }, [map, gold, river, retry]);
  const [zoom, setZoom] = useState(1);
  const players = useEffectEvent(() => snapshot);
  const isPaused = useEffectEvent(() => paused);
  const move = useEffectEvent(send);
  const activate = useEffectEvent(onUse);
  const report = useEffectEvent(onNear);
  const actions = useRef(null);
  useImperativeHandle(
    controller,
    () => ({
      walk: (...args) => actions.current?.walk(...args),
      stop: () => actions.current?.stop(),
    }),
    [],
  );
  const zoomRef = useRef(1);
  useLayoutEffect(() => {
    zoomRef.current = zoom;
  }, [zoom]);

  useLayoutEffect(() => {
    if ((map.city||map.interior) && !kit) return;
    const view = viewport.current,
      plane = stage.current,
      pad = stick.current;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const actors = new Map();
    const depthIndex = map.generated ? makeDepthIndex(kit,items) : null;
    let frame,
      prev = 0,
      lastSent = 0,
      sending = false,
      dirty = false,
      live = true;
    let path = [],
      dir = null,
      target = null,
      near = null,
      manual = false,
      camX,
      camY,
      scale,
      ox,
      oy;
    const self = players().self;
    let tile = point(self.x, self.y);
    const marker = plane.querySelector(".be-pin");
    const props = Array.from(plane.querySelectorAll("[data-depth]"));
    const pins = new Map();
    let pinch = 0,
      startZoom = 1,
      drag = false,
      stickId = null;
    const measure = () => {
      const w = view.clientWidth,
        h = view.clientHeight;
      if (river) return { w, h, base: Math.max(w / shot.width, h / shot.height) };
      if (map.interior) return {w,h,base:Math.max(w<640?1.05:1.0,Math.min(2.1,w/(kit.width*kit.scale+20),(h-70)/(kit.height*kit.scale+20)))};
      if (map.generated) return { w,h,base:Math.max(w<640?1.03:.85,Math.min(1.8,w/(map.width*KINGDOM_PPM+110),h/(map.height*KINGDOM_TILE_Y+220))) };
      const fit = map.city
        ? Math.min(w / 794, h / 452)
        : Math.min(w / (map.width * 14 + 55), (h - 98) / (map.height * 9 + 88));
      return { w, h, base: Math.max(w < 640 ? 1.66 : 1.2, Math.min(3.1, fit)) };
    };
    let size = measure();
    let pan = null;
    const observer = new ResizeObserver(() => {
      size = measure();
    });
    observer.observe(view);
    function reset() {
      dir = null;
      path = [];
      target = null;
      stickId = null;
      pins.clear();
      pad.firstChild.style.transform = "";
    }
    function walk(to, item) {
      const steps = routeTo(map, tile, to);
      if (!steps) return;
      pan = null;
      path = steps;
      target = item;
      dir = null;
      const [u, v] = project(to.x, to.y);
      marker.style.transform = "translate(" + u + "px," + v + "px)";
    }
    actions.current = { walk, stop: reset };
    function interact() {
      if (near) activate(near);
    }
    function key(e) {
      if (isPaused() || e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      if (directions[k]) {
        e.preventDefault();
        if (e.type === "keydown") {
          path = [];
          target = null;
          pan = null;
          dir = directions[k];
        } else if (dir === directions[k]) dir = null;
      } else if (e.type === "keydown" && !e.repeat) {
        if (k === "e" || (k === "Enter" && e.target === view)) interact();
        if (k === "+" || k === "=" || k === "-")
          setZoom((z) => clamp(z * (k === "-" ? 0.8 : 1.25), river ? 1 : 0.5, 2.4));
      }
    }
    function joystick(e) {
      if (isPaused()) return;
      if (e.type === "pointerdown") {
        stickId = e.pointerId;
        pad.setPointerCapture(stickId);
      }
      if (stickId !== e.pointerId) return;
      if (e.type === "pointerup" || e.type === "lostpointercapture" || e.type === "pointercancel") {
        reset();
        return;
      }
      const b = pad.getBoundingClientRect(),
        dx = e.clientX - b.left - b.width / 2,
        dy = e.clientY - b.top - b.height / 2;
      const length = Math.hypot(dx, dy),
        ratio = Math.min(1, 26 / (length || 1));
      pad.firstChild.style.transform = "translate(" + dx * ratio + "px," + dy * ratio + "px)";
      path = [];
      target = null;
      pan = null;
      dir = length < 7 ? null : Math.abs(dx) > Math.abs(dy) ? [Math.sign(dx), 0] : [0, Math.sign(dy)];
    }
    function pointer(e) {
      if (isPaused() || !scale) return;
      const x = e.clientX,
        y = e.clientY;
      if (e.type === "pointerdown") {
        if (e.button !== 0) return;
        view.focus({ preventScroll: true });
        view.setPointerCapture(e.pointerId);
        pins.set(e.pointerId, { x, y, startX: x, startY: y });
        drag = pins.size > 1;
        pinch = 0;
        startZoom = zoomRef.current;
      }
      const pin = pins.get(e.pointerId);
      if (!pin) return;
      if (
        (river || map.generated || map.interior) &&
        e.type === "pointermove" &&
        pins.size === 1 &&
        !pinch &&
        (drag || Math.hypot(x - pin.startX, y - pin.startY) > 10)
      ) {
        pan = { x: camX - (x - pin.x) / scale, y: camY - (y - pin.y) / scale };
      }
      pin.x = x;
      pin.y = y;
      if (pins.size === 2) {
        const [a, b] = [...pins.values()];
        const len = Math.hypot(a.x - b.x, a.y - b.y);
        if (!pinch) pinch = len || 1;
        setZoom(clamp((startZoom * len) / pinch, river ? 1 : 0.5, 2.4));
      }
      if (Math.hypot(x - pin.startX, y - pin.startY) > 10) drag = true;
      if (e.type === "pointerup" && !drag) {
        const u = (x - ox) / scale,
          v = (y - oy) / scale;
        if (river) {
          const { item, to } = streetTarget(kit, items, map, u, v);
          if (item && near === item) interact();
          else walk(to, item);
        } else if(map.interior){
          const {item,to}=interiorTarget(map,items,u,v);
          if(item&&near===item)interact();else walk(to,item);
        } else if(map.generated){
          const {item,to}=generatedTarget(kit,depthIndex,map,u,v,items);
          if(item&&near===item)interact();
          else walk(to,item);
        } else {
          const item = items
            .filter((o) => {
              if (!o.id) return false;
              const [a, b] = project(o.x, o.y);
              return Math.abs(u - a) < o.w * 7 + 3 && v <= b + 5 && v >= b - o.d * 9 - (o.w > 3 ? 32 : 16);
            })
            .sort((a, b) => b.y - a.y)[0];
          if (item && near === item) interact();
          else walk(item?.door || unproject(u, v), item);
        }
      }
      if (e.type === "pointerup" || e.type === "pointercancel") pins.delete(e.pointerId);
    }
    const listeners = [];
    function listen(el, events, fn) {
      for (const type of events.split(" ")) {
        el.addEventListener(type, fn);
        listeners.push(() => el.removeEventListener(type, fn));
      }
    }
    {
      listen(window, "keydown keyup", key);
      listen(window, "blur", reset);
      listen(view, "pointerdown pointerup pointermove pointercancel", pointer);
      listen(pad, "pointerdown pointerup pointermove pointercancel lostpointercapture", joystick);
    }
    function animate(now) {
      if (!live) return;
      const dt = prev ? Math.min(64, now - prev) : 0;
      prev = now;
      const state = players();
      for (const p of state.players) {
        const mine = p.id === self.id;
        let a = actors.get(p.id);
        if (!a) {
          a = {
            x: p.x,
            y: p.y,
            to: point(p.x, p.y),
            node: plane.querySelector('[data-avatar="' + p.id + '"]'),
          };
          if (!a.node) continue;
          actors.set(p.id, a);
        }
        if (distance(a, a.to) < 0.001) {
          let next;
          if (mine) {
            tile = a.to;
            next = dir ? neighbour(map, tile, dir) : path.shift();
            if (next) {
              if (near) {
                near = null;
                report(null);
              }
              tile = next;
              dirty = true;
              manual = true;
              a.face = next.x < a.x ? "left" : next.x > a.x ? "right" : next.y < a.y ? "back" : "front";
            } else {
              const at = items.find((o) => o.id && distance(o.door, tile) === 0);
              if (at !== near) {
                near = at;
                report(at);
              }
              if (target && at === target) target = null;
            }
          } else if (distance(a.to, p)) next = routeTo(map, a.to, p)?.[0];
          if (next) a.to = next;
        }
        const dist = distance(a, a.to),
          step = Math.min(1, dt / (mine ? 166 : 110) / (dist || 1));
        a.x += (a.to.x - a.x) * step;
        a.y += (a.to.y - a.y) * step;
        const [x, y] = project(a.x, a.y);
        const svg = a.node.querySelector("svg");
        const action = dist ? "walk" : p.event?.type || (p.action === "sit" ? "sit" : "stand");
        const facing = mine ? a.face || p.facing : p.facing;
        if (svg.dataset.action !== action) svg.dataset.action = action;
        if (svg.dataset.facing !== facing) svg.dataset.facing = facing;
        a.node.style.transform = "translate(" + x + "px," + y + "px)";
        a.node.style.zIndex = (map.generated||map.interior) ? 20000+Math.round(a.y*100)+(mine?1:0) : Math.round(river ? y * 10 : a.y * 100) + 1 + (mine ? 1 : 0);
        if(map.interior){
          const key=Math.round(x)+":"+Math.round(y);
          if(a.maskKey!==key){
            a.maskKey=key;const mask=interiorOcclusion(kit,map,x,y,a.x,a.y,a.mask);
            a.mask=mask;svg.style.webkitMaskImage=mask.mask;svg.style.maskImage=mask.mask;
            a.node.querySelector("span").hidden=mask.covered;
            a.node.dataset.covered=String(mask.covered);
          }
          if(mine){locator.current.hidden=!a.mask?.covered;if(a.mask?.covered)locator.current.style.transform="translate("+x+"px,"+(y-23)+"px)";}
        }
        if(map.generated){
          const key=Math.round(x)+":"+Math.round(y);
          if(a.maskKey!==key){
            a.maskKey=key;const mask=avatarOcclusion(kit,depthIndex,x,y,a.y,map.elevation(a.x,a.y),a.mask);
            a.mask=mask;svg.style.webkitMaskImage=mask.mask;svg.style.maskImage=mask.mask;
            a.node.querySelector("span").hidden=mask.covered;
            a.node.dataset.covered=String(mask.covered);
          }
          if(mine){locator.current.hidden=!a.mask?.covered;if(a.mask?.covered)locator.current.style.transform="translate("+x+"px,"+(y-23)+"px)";}
        }
        if (river) {
          const occluded = behindSurface(kit, x, y);
          if (a.covered !== occluded) {
            a.covered = occluded;
            a.node.dataset.covered = String(!!occluded);
            a.node.dataset.behind = occluded || "";
          }
          if (mine) {
            locator.current.hidden = !occluded;
            if (occluded) locator.current.style.transform = "translate(" + x + "px," + (y - 23) + "px)";
          }
        }
        if (!mine) continue;
        marker.hidden = !path.length;
        if (dirty && !sending && now - lastSent >= 365 && distance(a, a.to) < 0.65) {
          dirty = false;
          sending = true;
          lastSent = now;
          move({ action: "move", ...tile, facing }).then((result) => {
            sending = false;
            if (!live || result) return;
            const accepted = players().self;
            path = [];
            target = null;
            dir = null;
            tile = point(accepted.x, accepted.y);
            a.x = tile.x;
            a.y = tile.y;
            a.to = tile;
            dirty = false;
          });
        }
        const ease = reduced ? 1 : 1 - Math.exp(-dt / 100);
        if (river) {
          const wanted = size.base * Math.max(1, zoomRef.current);
          scale = scale === undefined ? wanted : scale + (wanted - scale) * ease;
          const halfX = size.w / (2 * scale),
            halfY = size.h / (2 * scale);
          const tx = pan?.x ?? x,
            ty = pan?.y ?? y - 72;
          camX = clamp(pan || camX === undefined ? tx : camX + (tx - camX) * ease, halfX, shot.width - halfX);
          camY = clamp(
            pan || camY === undefined ? ty : camY + (ty - camY) * ease,
            halfY,
            shot.height - halfY,
          );
        } else if(map.interior){
          const wanted=size.base*zoomRef.current;
          scale=scale===undefined?wanted:scale+(wanted-scale)*ease;
          const hx=size.w/(2*scale),hy=size.h/(2*scale);
          const cx=kit.left+kit.width*kit.scale/2,cy=kit.top+kit.height*kit.scale/2;
          const tx=pan?.x??x,ty=pan?.y??(y-55);
          const minX=Math.min(cx,kit.left+hx-20),maxX=Math.max(cx,kit.left+kit.width*kit.scale-hx+20);
          const minY=Math.min(cy,kit.top+hy-40),maxY=Math.max(cy,kit.top+kit.height*kit.scale-hy+40);
          camX=clamp(pan||camX===undefined?tx:camX+(tx-camX)*ease,minX,maxX);
          camY=clamp(pan||camY===undefined?ty:camY+(ty-camY)*ease,minY,maxY);
        } else if(map.generated){
          const wanted=size.base*zoomRef.current;
          scale=scale===undefined?wanted:scale+(wanted-scale)*ease;
          const hx=size.w/(2*scale),hy=size.h/(2*scale),cx=map.width*KINGDOM_PPM/2,cy=map.height*KINGDOM_TILE_Y/2;
          const minX=Math.min(cx,hx-180),maxX=Math.max(cx,map.width*KINGDOM_PPM+180-hx);
          const minY=Math.min(cy,hy-340),maxY=Math.max(cy,map.height*KINGDOM_TILE_Y+110-hy);
          const tx=pan?.x??x,ty=pan?.y??y-82;
          camX=clamp(pan||camX===undefined?tx:camX+(tx-camX)*ease,minX,maxX);
          camY=clamp(pan||camY===undefined?ty:camY+(ty-camY)*ease,minY,maxY);
        } else {
          scale = Math.max(size.w / 1290, size.h / 988, size.base * zoomRef.current);
          const [cx, cy] = project((map.width - 1) / 2, (map.height - 1) / 2);
          const lockX = size.w / scale > map.width * 14 + 12,
            lockY = size.h / scale > map.height * 9 + 90;
          const tx = lockX
            ? cx
            : clamp(
                x,
                Math.min(cx, (size.w / scale) * 0.29),
                Math.max(cx, map.width * 14 - (size.w / scale) * 0.41),
              );
          const ty = lockY
            ? map.city
              ? 165
              : cy - 36
            : clamp(
                y - 22,
                Math.min(cy, (size.h / scale) * 0.24 - 50),
                Math.max(cy, map.height * 9 - (size.h / scale) * 0.32),
              );
          camX = camX === undefined ? tx : camX + (tx - camX) * ease;
          camY = camY === undefined ? ty : camY + (ty - camY) * ease;
          if (map.city && size.h / scale > 440 && size.w < 650) camY = 191;
        }
        ox = Math.round(size.w / 2 - camX * scale);
        oy = Math.round(size.h / 2 - camY * scale);
        plane.style.transform = "translate(" + ox + "px," + oy + "px) scale(" + scale + ")";
        if (!map.generated && !map.interior && (manual || !prev || !a.checked)) {
          a.checked = true;
          props.forEach((node, i) => {
            const o = items[i];
            const behind =
              a.y < o.y &&
              a.y > o.y - o.d - (o.kind === "tree" ? 4 : 3) &&
              Math.abs(a.x - o.x) < o.w / 2 + 0.4;
            // Mask the painted canvas itself. The depth anchor has no layout size.
            const canvas = node.firstElementChild;
            const [u, v] = project(o.x, o.y);
            const mx = x - u - parseFloat(canvas.style.left);
            const my = y - v - 20 - parseFloat(canvas.style.top);
            const mask = behind
              ? "radial-gradient(ellipse 24px 35px at " + mx + "px " + my + "px, #0003 33%, #000 98%)"
              : "";
            if (canvas.style.webkitMaskImage !== mask) canvas.style.webkitMaskImage = mask;
            if (canvas.style.maskImage !== mask) canvas.style.maskImage = mask;
          });
          manual = !!dist;
        }
      }
      for (const [id, a] of actors) if (!a.node.isConnected) actors.delete(id);
      frame = requestAnimationFrame(animate);
    }
    frame = requestAnimationFrame(animate);
    return () => {
      live = false;
      cancelAnimationFrame(frame);
      observer.disconnect();
      listeners.forEach((off) => off());
      reset();
      actions.current = null;
    };
  }, [map, items, kit, project, unproject, river]);

  return (
    <>
      <div
        className="be-view"
        tabIndex={0}
        ref={viewport}
        role="application"
        aria-label="Walk with arrows, WASD or tap. E to interact. Plus and minus to zoom."
      >
        <div className="be-plane" data-riverfront={map.city} data-locked={!!river} ref={stage}>
          {river && kit && <RiverfrontStage kit={kit} items={items} />}
          {(river||map.generated||map.interior) && <i className="be-tracker" ref={locator} hidden />}
          {map.interior && kit && <InteriorStage map={map} kit={kit} items={items}/>}
          {!river && !map.interior && (!map.city || kit) && <Floor map={map} kit={kit} gold={gold} />}
          {!river && !map.interior &&
            (!map.city || kit) &&
            items.map((o, i) => map.generated ? <KingdomProp key={i} item={o} kit={kit} gold={gold}/> : (
              <Prop
                key={i}
                city={map.city}
                kit={kit}
                item={o}
                label={o.label}
                gold={gold}
                earned={o.earned}
                crest={o.crest}
              />
            ))}
          <i className="be-pin" hidden />
          {snapshot.players.map((p) => (
            <div
              className="be-avatar"
              key={p.id}
              data-avatar={p.id}
              data-self={p.id === snapshot.selfId}
              data-gesture={p.event?.type || p.action}
            >
              <CompanionPlayer look={p.look} />
              <span>{p.id === snapshot.selfId ? "You" : p.name}</span>
              {["kick", "dribble"].includes(p.event?.type) && <i key={p.event.id}>⚽</i>}
            </div>
          ))}
        </div>
      </div>
      {(map.city||map.interior) && !kit && (
        <div className="be-loading" role="status">
          {failed ? (
            <button
              onClick={() => {
                setFailed(false);
                setRetry((v) => v + 1);
              }}
            >
              Retry loading artwork
            </button>
          ) : (
            "Loading artwork…"
          )}
        </div>
      )}
      <div className="be-zoom">
        <button aria-label="Zoom in" onClick={() => setZoom((z) => Math.min(2.4, z * 1.25))}>
          +
        </button>
        <button
          disabled={river && zoom <= 1}
          aria-label="Zoom out"
          onClick={() => setZoom((z) => Math.max(river ? 1 : 0.5, z * 0.8))}
        >
          −
        </button>
      </div>
      <div ref={stick} className="be-stick" aria-label="Movement joystick" role="group">
        <i />
      </div>
    </>
  );
}
