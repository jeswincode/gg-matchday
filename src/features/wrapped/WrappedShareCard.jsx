import { useEffect, useMemo, useRef, useState } from "react";
import { isGoldBallTheme, ALL_STARS_BALL_SMALL } from "../companion/allStarsBall";
import { drawWrappedShareCard, wrappedShareModel } from "./wrappedSharePoster.js";
import "./wrapped-share-card.css";

function loadImage(src) {
  return new Promise(resolve => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = src;
  });
}
function imageBlob(canvas) {
  return new Promise((resolve,reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error("Unable to export card.")), "image/png"));
}
function download(url, filename) {
  const a = document.createElement("a");
  a.href = url; a.download = filename;
  document.body.append(a); a.click(); a.remove();
}

export default function WrappedShareCard({ data, communityName, onBack }) {
  const gold = isGoldBallTheme();
  const model = useMemo(() => wrappedShareModel(data, communityName), [data, communityName]);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [sharing, setSharing] = useState(false);
  const alive = useRef(false);
  const sharingNow = useRef(false);
  const filename = `ballers-wrapped-${data.year}.png`;

  useEffect(() => {
    let cancelled=false, url;
    alive.current=true;
    const render = async () => {
      try {
        const [poster] = await Promise.all([
          loadImage(`/floodlights/wrapped-editorial-${gold ? "gold" : "dark"}.webp`),
          Promise.allSettled([document.fonts?.load('800 48px "Ballers Display"'),document.fonts?.load('800 24px "Ballers Body"')]),
        ]);
        if(cancelled) return;
        // The approved artwork is the only image request in normal operation.
        // Existing Ballers assets provide a recoverable export if it fails.
        const [art,ball]=poster ? [null,null] : await Promise.all([
          loadImage(`/floodlights/voxel-floodlit-pitch-${gold ? "gold" : "dark"}.webp`),
          loadImage(ALL_STARS_BALL_SMALL),
        ]);
        if(cancelled) return;
        const canvas = drawWrappedShareCard(document.createElement("canvas"), model, {gold, art, ball, poster});
        const blob = await imageBlob(canvas);
        if(cancelled) return;
        url=URL.createObjectURL(blob);
        setResult({blob,url});
      } catch { if(!cancelled)setError("Couldn't prepare your card. Go back and try again."); }
    };
    void render();
    return () => { cancelled=true; alive.current=false; if(url)URL.revokeObjectURL(url); };
  },[model,gold]);

  function save() {
    if(!result) return;
    download(result.url,filename);
    setStatus("Your PNG is ready to save or share.");
  }
  async function share() {
    if(!result || sharingNow.current)return;
    let file;
    try { file=new File([result.blob],filename,{type:"image/png"}); }
    catch { save();return; }
    // Use the native file-share capability only, not a URL or recap payload.
    // Each click is a fresh user gesture after the preview is ready.
    let supported=false;
    try { supported=typeof navigator.share==="function" && typeof navigator.canShare==="function" && navigator.canShare({files:[file]}); }
    catch { /* Some browsers expose share but disallow files. */ }
    if(!supported){save();return;}
    sharingNow.current=true;
    setSharing(true);setStatus("");
    try { await navigator.share({files:[file],title:`Ballers Wrapped ${data.year}`}); }
    catch(err){ if(err?.name!=="AbortError" && alive.current)setStatus("Sharing wasn't available. Save the PNG instead."); }
    finally { sharingNow.current=false; if(alive.current)setSharing(false); }
  }

  return <section className="bl-wrapped-share-screen" aria-label="Your season share card">
    <header><p>YOUR KEEPSAKE · {data.year}</p><h2>Share your season.</h2><span>One card. All the memories.</span></header>
    <div className="bl-wrapped-share-art">
      {result ? <img src={result.url} alt={`${model.name}'s ${data.year} Ballers season card: ${[...model.own,...model.community].map(stat=>stat.label+" "+stat.value).join(", ")}`} /> :
        <p role="status">{error || "Preparing your season card…"}</p>}
    </div>
    <div className="bl-wrapped-share-actions">
      <button type="button" className="bl-wrapped-share-primary" onClick={share} disabled={!result||sharing}>{sharing?"Sharing…":"Share card"} <span aria-hidden="true">↗︎</span></button>
      <button type="button" onClick={save} disabled={!result||sharing}>Save PNG</button>
      <button type="button" onClick={onBack}>Back to highlight</button>
    </div>
    <p role="status" className="bl-wrapped-share-status">{status}</p>
  </section>;
}
