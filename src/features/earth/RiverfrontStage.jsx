import { memo, useLayoutEffect, useRef } from "react";
import { frame, streetPoint } from "../../../shared/riverfront";
import surfaces from "./surfaces.json";

import { depth } from "./riverfrontLayers";
const { width, height } = frame;
const Slice = memo(function Slice({ layer }) {
  const ref = useRef();
  const { left, top, pixels, id } = layer;
  useLayoutEffect(() => {
    ref.current.getContext("2d").putImageData(pixels, 0, 0);
  }, [pixels]);
  return (
    <canvas
      ref={ref}
      data-surface={surfaces[id]}
      width={pixels.width}
      height={pixels.height}
      style={{ left, top, zIndex: depth[id] * 10 }}
    />
  );
});

function Door({ item }) {
  const ref = useRef();
  const [x, y] = streetPoint(item.door.x, item.door.y);
  const [u, v, w, h, angle] = item.sign || [];
  const original = { 19: "LUNARIS", 20: "SOLARIS", 23: "GG MATCHDAY HQ" }[item.surfaces[0]];
  const name = item.label || "CLUB PLOT";
  useLayoutEffect(() => {
    if (!ref.current) return;
    const ctx = ref.current.getContext("2d");
    ctx.clearRect(0, 0, w * 2, h * 2);
    if (name.toUpperCase() === original) return;
    ctx.fillStyle = "#281932";
    ctx.fillRect(0, 0, w * 2, h * 2);
    ctx.fillStyle = "#fff0cc";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "800 " + Math.floor(h * 1.65) + 'px "Ballers Display", sans-serif';
    ctx.fillText(name.toUpperCase(), w, h, w * 2 - 6);
  }, [name, original, w, h]);
  return (
    <div data-prop={item.kind} data-address={item.id} style={{ left: x, top: y, zIndex: y * 10 - 1 }}>
      {item.sign && (
        <canvas
          ref={ref}
          width={2 * w}
          height={2 * h}
          style={{
            width: w,
            height: h,
            left: u - x - w / 2,
            top: v - y - h / 2,
            transform: "rotate(" + angle + "rad)",
          }}
        />
      )}
      {item.crest && (
        <img
          alt=""
          src={item.crest}
          style={{ left: u - x - 11, top: v - y - 37, width: 22, height: 22, objectFit: "contain" }}
          onError={(e) => {
            e.currentTarget.hidden = true;
          }}
        />
      )}
    </div>
  );
}

export default memo(function RiverfrontStage({ kit, items }) {
  return (
    <>
      <img alt="" className="be-dusk" src={kit.art.src} width={width} height={height} />
      {kit.layers.map((layer) => (
        <Slice key={layer.id} layer={layer} />
      ))}
      {items.map((item, i) => (
        <Door key={i} item={item} />
      ))}
    </>
  );
});
