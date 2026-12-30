import { useCallback, useEffect, useEffectEvent, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { api } from "../../lib/api";
import { FLICK_WIDTH as W, FLICK_HEIGHT as H, DISC_RADIUS, BALL_RADIUS, FLICK_RANKING_ENABLED, kickoff, simulateFlick } from "../../../shared/flickFootball.js";
import { isGoldArena } from "./arenaTransition";
import { useArcadeLease } from "./useArcadeLease";
import "./flick-football.css";

const ENDPOINT="/companion-game/flick";
const initial=kickoff();
const label = ["Balanced","Defensive","Attacking"];
const read=(path)=>api(ENDPOINT+path,{cache:"no-store"});
const post=(path,body={})=>api(ENDPOINT+path,{method:"POST",body});
const record=(wins=0,losses=0)=>wins+"–"+losses;

function TeamCrest({team,name}) {
  return <span className={"gg-flick-team team-"+team}>
    <svg className="gg-flick-crest" viewBox="0 0 32 40" aria-hidden="true">
      <path d="M5 5 9 9 16 3 23 9 27 5 26 12H6Z" fill="currentColor"/>
      <path d="M3 13 16 15 29 13V25Q27 33 16 38 5 33 3 25Z" fill="#100b17" stroke="currentColor" strokeWidth="2.4" strokeLinejoin="round"/>
      <path d="M8 19 12 21 16 18 20 21 24 19 23 27 16 32 9 27Z" fill="none" stroke="currentColor" strokeWidth="1.4"/>
    </svg><span>{name}</span>
  </span>;
}

function Board({position,side,activeDisc,canShoot,aim,onAim,onShot}) {
  const svg=useRef(null), drag=useRef(null);
  const oriented=(p)=>side===1?{x:W-p.x,y:H-p.y}:p;
  const point=(e)=>{
    const rect=svg.current.getBoundingClientRect();
    // SVG viewBox includes a 13-unit frame; map accurately even if letterboxed.
    const p=svg.current.createSVGPoint();p.x=e.clientX;p.y=e.clientY;
    const matrix=svg.current.getScreenCTM(); if(matrix) return oriented(p.matrixTransform(matrix.inverse()));
    return oriented({x:(e.clientX-rect.left)/rect.width*W,y:(e.clientY-rect.top)/rect.height*H});
  };
  function start(e) {
    if(!canShoot || !e.isPrimary) return;
    const p=point(e), piece=position.pieces.find(d=>d.team===side&&(activeDisc==null||d.id===activeDisc)&&Math.hypot(d.x-p.x,d.y-p.y)<DISC_RADIUS+6);
    if(!piece) return;
    e.preventDefault();svg.current.setPointerCapture(e.pointerId);
    drag.current={piece,origin:p,pointer:e.pointerId};onAim({piece,x:0,y:0});
  }
  function move(e) {
    if(drag.current?.pointer!==e.pointerId) return;
    const p=point(e),{piece,origin}=drag.current;
    let x=(origin.x-p.x)/85,y=(origin.y-p.y)/85;const n=Math.hypot(x,y);if(n>1){x/=n;y/=n;}
    onAim({piece,x,y});
  }
  function release(e) {
    if(drag.current?.pointer!==e.pointerId) return;
    const p=point(e),{piece,origin}=drag.current;
    let x=(origin.x-p.x)/85,y=(origin.y-p.y)/85;const n=Math.hypot(x,y);if(n>1){x/=n;y/=n;}
    drag.current=null;onAim(null);if(svg.current.hasPointerCapture(e.pointerId))svg.current.releasePointerCapture(e.pointerId);
    if(canShoot&&(activeDisc==null||piece.id===activeDisc)&&Math.hypot(x,y)>=.035) onShot({disc:piece.id,x,y});
  }
  const a=aim?oriented(aim.piece):null, direction=aim?(side===1?-1:1):1;
  const ball=oriented(position.ball);
  return <svg className="gg-flick-board" ref={svg} viewBox="-15 -21 350 542" role="img" aria-label="Tabletop football pitch" onPointerDown={start} onPointerMove={move} onPointerUp={release}
    onPointerCancel={()=>{drag.current=null;onAim(null);}} onLostPointerCapture={()=>{drag.current=null;onAim(null);}}>
    <defs>
      <linearGradient id="flick-rim" x2="0" y2="1"><stop stopColor="#53435f"/><stop offset=".45" stopColor="#1b1428"/><stop offset="1" stopColor="#0d0a13"/></linearGradient>
      <radialGradient id="flick-grass"><stop stopColor="#295841"/><stop offset="1" stopColor="#102c24"/></radialGradient>
      <radialGradient id="flick-purple" cx=".32" cy=".2" r=".85"><stop stopColor="#e1b4ff"/><stop offset=".38" stopColor="#9b58d2"/><stop offset=".8" stopColor="#51256e"/><stop offset="1" stopColor="#2b123d"/></radialGradient>
      <radialGradient id="flick-gold" cx=".32" cy=".2" r=".85"><stop stopColor="#fff1a7"/><stop offset=".38" stopColor="#e5ba62"/><stop offset=".8" stopColor="#a36c1f"/><stop offset="1" stopColor="#67420f"/></radialGradient>
      <pattern id="flick-net" width="9" height="7" patternUnits="userSpaceOnUse"><path d="M0 0H9V7" fill="none" stroke="#b8c0b8" strokeWidth=".7" opacity=".6"/></pattern>
      <pattern id="flick-turf" width="3" height="3" patternUnits="userSpaceOnUse"><path d="M1 1h1" stroke="#b9e6b8" opacity=".13" strokeWidth=".5"/></pattern>
    </defs>
    <path d="M1 -13H319L334 2V498L319 513H1L-14 498V2Z" fill="#09070e" stroke="#15101c" strokeWidth="3" transform="translate(0 4)"/>
    <path d="M1 -13H319L334 2V498L319 513H1L-14 498V2Z" fill="url(#flick-rim)" stroke="#766382" strokeWidth="2" strokeLinejoin="round"/>
    <path d="M3 -8H317L328 3V497L317 508H3L-8 497V3Z" fill="#100e15" stroke="#a48bba" strokeOpacity=".5" strokeWidth="1.4" strokeLinejoin="round"/>
    <g stroke="var(--flick-light)" strokeWidth="2.5" strokeLinecap="round" fill="none">
      <path d="M-11 2 1 -10H22M298 -10H319L331 2M331 498 319 510H298M22 510H1L-11 498M-11 82V126M331 82V126M-11 374V418M331 374V418" />
      <path d="M-11 2 1 -10H22M298 -10H319L331 2M331 498 319 510H298M22 510H1L-11 498M-11 82V126M331 82V126M-11 374V418M331 374V418" strokeWidth="5" opacity=".22"/>
    </g>
    <rect width={W} height={H} rx="4" fill="url(#flick-grass)"/>
    {Array.from({length:10},(_,i)=><rect key={i} x="0" y={i*50} width={W} height="50" fill={i%2?"#ffffff05":"#0000000b"}/>)}
    <rect width={W} height={H} fill="url(#flick-turf)"/>
    <g fill="none" stroke="#d0d9bf" strokeWidth="1.4" opacity=".85">
      <rect x="2.5" y="2.5" width={W-5} height={H-5} rx="3"/>
      <path d="M0 250H320M53 0V83H267V0M106 0V34H214V0M53 500V417H267V500M106 500V466H214V500"/>
      <circle cx="160" cy="250" r="47"/>
    </g>
    <g fill="#c6d2bd" opacity=".75"><circle cx="160" cy="250" r="2"/><circle cx="160" cy="58" r="2"/><circle cx="160" cy="442" r="2"/></g>
    {[0,H].map((y,i)=><g key={y}><rect x="107" y={i?y:y-17} width="106" height="17" rx="1" fill="url(#flick-net)" stroke="#c5ccd2" strokeWidth="1.5"/><path d={`M107 ${y}H213`} stroke="#e0dfd7" strokeWidth="2.7"/><circle cx="107" cy={y} r="2.8" fill="#eee"/><circle cx="213" cy={y} r="2.8" fill="#eee"/></g>)}
    {a&&<line x1={a.x} y1={a.y} x2={a.x+aim.x*direction*200} y2={a.y+aim.y*direction*200} stroke="#f2d7ff" strokeWidth="1.8" strokeDasharray="4 5" opacity=".9"/>}
    {position.pieces.map(d=>{const o=oriented(d),selected=aim?.piece.id===d.id,receiving=d.id===activeDisc; return <g key={d.id} transform={`translate(${o.x} ${o.y})`} className="gg-flick-disc" data-disc={d.id} data-team={d.team} data-receiver={receiving||undefined}>
      <ellipse cx="2" cy="4" rx={DISC_RADIUS+1} ry={DISC_RADIUS} fill="#0008"/>
      {(selected||receiving)&&<circle r={DISC_RADIUS+5} stroke={d.team?"#ffe5a2":"#d9b8ff"} fill="none" strokeDasharray={selected?"2 4":undefined} strokeWidth="2"/>}
      <circle r={DISC_RADIUS} fill={d.team?"url(#flick-gold)":"url(#flick-purple)"} stroke={d.team?"#ffe5a2":"#e4b5ff"} strokeWidth="1.6"/>
      <circle r={DISC_RADIUS-4} fill="none" stroke={d.team?"#9b6b24":"#5c2b8d"} strokeWidth="1"/>
      <text dominantBaseline="central" textAnchor="middle" fontWeight="850" fontSize="17" fill={d.team?"#412709":"#fff"}>{d.number}</text>
    </g>;})}
    <g transform={`translate(${ball.x} ${ball.y})`}><circle cy="2" r={BALL_RADIUS+1} fill="#0008"/><circle r={BALL_RADIUS} fill="#fff" stroke="#e6d8ff" strokeWidth=".7"/><path d="M0 -3 3 -1 2 3 -2 3 -3 -1Z M-7 -3 -4 -5 -3 -2 -7 0Z M6 -4 7 -1 4 0 3 -3Z M-2 6 2 6 0 8Z" fill="#5d2d92"/></g>
  </svg>;
}

export default function FlickFootball({onClose}) {
  const root=useRef(null), matchRef=useRef(null), busyRef=useRef(false), lastSeq=useRef(-1), pollingRef=useRef(false), animationRef=useRef(0), goalTimer=useRef(0), alive=useRef(true);
  const [screen,setScreen]=useState("intro"),[formation,setFormation]=useState("balanced"),[lobby,setLobby]=useState({players:[],matches:[]});
  const [match,setMatch]=useState(null),[position,setPosition]=useState(initial),[aim,setAim]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState("");
  const [animating,setAnimating]=useState(false),[notice,setNotice]=useState(""),[clock,setClock]=useState(()=>Date.now()),[boardMode,setBoardMode]=useState("solo"),[standing,setStanding]=useState(null),[search,setSearch]=useState(""),[clockOffset,setClockOffset]=useState(0);
  const close=()=>onClose();
  useArcadeLease(root,close);
  useEffect(()=>{alive.current=true;return()=>{alive.current=false;cancelAnimationFrame(animationRef.current);clearTimeout(goalTimer.current);};},[]);
  const update = useCallback((m, animate=true)=>{
    if(!alive.current||!m)return;
    const prev=matchRef.current;
    if(prev?.id===m.id&&m.seq<prev.seq)return;
    matchRef.current=m;setMatch(m);setClockOffset(m.serverNow-Date.now());
    if(!prev||prev.id!==m.id){ lastSeq.current=m.seq;setPosition(m.state||initial);setAnimating(false);setNotice("");return; }
    if(m.seq<=lastSeq.current)return;
    lastSeq.current=m.seq;
    const ev=m.events?.find(e=>e.seq===m.seq);
    cancelAnimationFrame(animationRef.current);clearTimeout(goalTimer.current);
    if(animate&&ev?.shot&&!matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const result=simulateFlick(ev.before,ev.shot,true),started=performance.now();
      setAnimating(true);setNotice("");
      const duration=Math.max(100,result.duration);
      const frame=now=>{
        const q=Math.min(1,(now-started)/duration);
        const f=result.frames[Math.min(result.frames.length-1,Math.floor(q*result.frames.length))];
        if(f)setPosition(f);
        if(q<1){animationRef.current=requestAnimationFrame(frame);return;}
        if(ev.goal!==null){setNotice("GOAL!");goalTimer.current=setTimeout(()=>{if(alive.current){setPosition(m.state);setAnimating(false);}},500);}else{if(ev.passTo!=null)setNotice("PASS COMPLETE");setPosition(m.state);setAnimating(false);}
      };animationRef.current=requestAnimationFrame(frame);
    }else{setPosition(m.state||initial);setAnimating(false);setNotice(ev?.goal!=null?"GOAL!":ev?.passTo!=null?"PASS COMPLETE":"");}
  },[]);
  const poll=useEffectEvent(async()=>{
    if(busyRef.current||pollingRef.current||!alive.current)return;
    pollingRef.current=true;
    try { if(screen==="lobby"){
      try{const l=await read("/lobby");if(alive.current)setLobby(l);}catch(e){if(alive.current&&screen==="lobby")setError(e.message);}
    }else if(matchRef.current && ["invited","active","complete"].includes(matchRef.current.status)){
      try{const requested=matchRef.current.id;const m=await read("/match/"+requested);if(matchRef.current?.id===requested&&!busyRef.current)update(m);if(alive.current)setError("");}
      catch(e){if(alive.current)setError(e.message);}
    } } finally { pollingRef.current=false; }
  });
  useEffect(()=>{const id=setInterval(()=>void poll(),800);const initialPoll=setTimeout(()=>void poll(),0);return()=>{clearInterval(id);clearTimeout(initialPoll);};},[]);
  useEffect(()=>{const id=setInterval(()=>setClock(Date.now()),200);return()=>clearInterval(id);},[]);
  const loadBoard=useEffectEvent(async(mode,opponent,signal)=>{
    try{const data=await api(ENDPOINT+"/leaderboard?mode="+mode+(opponent?"&opponent="+encodeURIComponent(opponent):""),{cache:"no-store",signal});
      if(alive.current&&!signal.aborted)setStanding(data);}catch(e){if(alive.current&&!signal.aborted)setError(e.message);}
  });
  const isResult=screen==="board" || (screen==="game"&&match?.status==="complete"&&!animating);
  useEffect(()=>{if(!isResult)return;const controller=new AbortController();const id=setTimeout(()=>void loadBoard(boardMode, match?.opponentId,controller.signal),0);return()=>{clearTimeout(id);controller.abort();};},[isResult,boardMode,match?.saved,match?.opponentId]);
  async function action(path,body={},next="game"){
    if(busyRef.current)return;
    busyRef.current=true;setBusy(true);setError("");
    try{const m=await post(path,body);if(!alive.current)return;
      if(next==="game"){update(m);setScreen("game");setBoardMode(m.mode);}
      else{matchRef.current=null;setMatch(null);setPosition(initial);setScreen(next);}
    }catch(e){if(alive.current)setError(e.message);}
    finally{busyRef.current=false;if(alive.current)setBusy(false);}
  }
  function resume(m){matchRef.current=null;update(m,false);setScreen("game");setBoardMode(m.mode);}
  const actualTime=clock+clockOffset;
  const remaining=match?Math.max(0,Math.ceil((match.deadline-(match.pausedAt||actualTime))/1000)):15;
  // server epoch and local clock use an offset captured per response
  const side=match?.side===1?1:0;
  const canShoot=screen==="game"&&match?.status==="active"&&!match.pausedAt&&match.state.turn===side&&!busy&&!animating&&actualTime>=match.readyAt&&actualTime<=match.deadline;
  const current=match?.state;
  const activeDisc=animating?null:current?.activeDisc??null;
  const displayNotice=notice&&match&&actualTime<match.readyAt+700?notice:"";
  const scorePending=animating&&!notice?current?.lastGoal:null;
  const resultScore=(current?.scores?.[side]??0)-(scorePending===side?1:0), opponentScore=(current?.scores?.[1-side]??0)-(scorePending===1-side?1:0);
  const showPractice=match?.practice||standing?.rankingEnabled===false;
  const title=match?.status==="complete"?(current.winner===null?"DRAW":current.winner===side?"YOU WIN":"MATCH COMPLETE"):"MATCH COMPLETE";
  const nextMatch=()=>{matchRef.current=null;setMatch(null);setStanding(null);setPosition(initial);if(match?.mode==="duel"){void action("/invite",{opponent:match.opponentId,formation});}else void action("/solo",{formation});};
  return createPortal(<div ref={root} className="gg-flick" data-gold={isGoldArena()} tabIndex={-1} role="dialog" aria-modal="true" aria-label="Flick Football">
    <div className="gg-flick-scenery" aria-hidden="true"/>
    <header className="gg-flick-hud"><button aria-label="Return to Ballers" onClick={close}>‹</button><strong>FLICK FOOTBALL</strong>{screen==="game"&&match?.status==="active" ?
      match.mode==="solo"?
      <button aria-label="Pause Flick Football" disabled={!canShoot} onClick={()=>void action("/match/"+match.id+"/pause")}><span className="gg-flick-clock">00:{String(Math.min(15,remaining)).padStart(2,"0")}</span></button>:
      <span className="gg-flick-clock">00:{String(Math.min(15,remaining)).padStart(2,"0")}</span> :
      <button disabled={match?.status==="active"||match?.status==="invited"} aria-label="Leaderboard" onClick={()=>{setBoardMode(match?.mode||"solo");setScreen("board");}}>≡</button>}</header>
    <div className="gg-flick-shell" data-dim={screen!=="game"||(!animating&&match?.status!=="active")||Boolean(match?.pausedAt)||isResult}>
      <div className="gg-flick-score"><TeamCrest team={side} name={match?.names?.[side]||"YOU"}/><strong>{resultScore} : {opponentScore}</strong><TeamCrest team={1-side} name={match?.names?.[1-side]||"CPU"}/><small>{current?.golden?"GOLDEN GOAL":"FIRST TO 3"}</small></div>
      <div className="gg-flick-stadium"><i className="gg-flick-light left" aria-hidden="true"/><i className="gg-flick-light right" aria-hidden="true"/><Board position={position} side={side} activeDisc={activeDisc} canShoot={canShoot} aim={aim} onAim={setAim} onShot={shot=>void action("/match/"+match.id+"/shot",{seq:match.seq,shot})}/></div>
      <div className="gg-flick-turn">{displayNotice||(!match?"YOUR TURN":animating?"BALL IN PLAY":current?.turn===side?"YOUR TURN":match.mode==="solo"?"CPU TURN":"OPPONENT TURN")}<small>{canShoot?(activeDisc!=null?"Flick the highlighted coin.":"Pull back to aim. Release to strike."):" "}</small><div className="gg-flick-power"><i style={{width:Math.round(Math.hypot(aim?.x||0,aim?.y||0)*100)+"%"}}/></div></div>
    </div>
    {screen==="intro"&&<section className="gg-flick-overlay gg-flick-center"><h1>FLICK FOOTBALL</h1><p>Drag a disc back, aim and release.<br/>Pass to a teammate, then flick that coin.<br/>First to 3 goals wins.</p>
      {!FLICK_RANKING_ENABLED&&<small className="gg-flick-kicker">TESTING MODE · SCORES NOT SAVED</small>}
      <label className="gg-flick-formation">FORMATION <select value={formation} onChange={e=>setFormation(e.target.value)}>{label.map(n=><option key={n} value={n.toLowerCase()}>{n}</option>)}</select></label>
      <div className="gg-flick-actions"><button disabled={busy} onClick={()=>void action("/solo",{formation})}>SOLO ›</button><button onClick={()=>{setScreen("lobby");setError("");}}>1V1 ›</button></div>
      <button className="gg-flick-secondary" onClick={()=>setScreen("board")}>COMMUNITY LEADERBOARD</button>
    </section>}
    {screen==="lobby"&&<section className="gg-flick-overlay gg-flick-lobby"><h1>CHALLENGE A PLAYER</h1><p>Play a member of your community.</p>
      <input aria-label="Search players" placeholder="Search player…" value={search} onChange={e=>setSearch(e.target.value)}/>
      <div className="gg-flick-list">
        {lobby.matches.filter(m=>m.mode==="duel").map(m=><div key={m.id} className="gg-flick-lobby-row"><span>{m.names[1-m.side]}<small>{m.status==="invited"?m.side===1?"Challenge received":"Waiting for opponent":"Match in progress"}</small></span>
          <button disabled={busy} onClick={()=>m.status==="invited"&&m.side===1?void action("/match/"+m.id+"/accept",{formation}):resume(m)}>{m.status==="invited"&&m.side===1?"ACCEPT":"OPEN"}</button></div>)}
        {lobby.players.filter(p=>p.name.toLowerCase().includes(search.trim().toLowerCase())).map(p=><div key={p.id} className="gg-flick-lobby-row"><span>{p.name}</span><button disabled={busy} onClick={()=>void action("/invite",{opponent:p.id,formation})}>INVITE</button></div>)}
        {!lobby.players.length&&<p>No other players available yet.</p>}
      </div><button className="gg-flick-secondary" onClick={()=>setScreen("intro")}>BACK</button>
    </section>}
    {screen==="game"&&match?.pausedAt&&<section className="gg-flick-overlay gg-flick-center"><h1>PAUSED</h1><button disabled={busy} onClick={()=>void action("/match/"+match.id+"/resume")}>RESUME ›</button><button className="gg-flick-secondary" onClick={()=>void action("/match/"+match.id+"/leave",{},"intro")}>LEAVE MATCH</button></section>}
    {screen==="game"&&match?.status==="invited"&&<section className="gg-flick-overlay gg-flick-center"><h1>{side===0?"WAITING FOR OPPONENT":"MATCH CHALLENGE"}</h1><p>{match.names[1-side]}</p>
      {side===1&&<button onClick={()=>void action("/match/"+match.id+"/accept",{formation})}>ACCEPT ›</button>}
      <button className="gg-flick-secondary" onClick={()=>void action("/match/"+match.id+"/leave",{},"lobby")}>CANCEL</button></section>}
    {screen==="game"&&match?.status==="cancelled"&&<section className="gg-flick-overlay gg-flick-center"><h1>MATCH ENDED</h1><p>No ranked result recorded.</p><button onClick={()=>setScreen("intro")}>BACK TO GAMES</button></section>}
    {isResult&&<section className="gg-flick-overlay gg-flick-results">
      <span className="gg-flick-kicker">{screen==="board"?"FLICK FOOTBALL":title}</span>
      <span className="gg-flick-muted">{screen==="board"?"YOUR RECORD":showPractice?"FINAL SCORE":`FINAL SCORE · ${resultScore} : ${opponentScore}`}</span>
      <strong className="gg-flick-record">{screen!=="board"&&showPractice?`${resultScore} : ${opponentScore}`:record(standing?.own?.wins,standing?.own?.losses)}</strong>
      {standing?.own&&<><span className="gg-flick-kicker">{standing.own.wins-standing.own.losses>=0?"+":""}{standing.own.wins-standing.own.losses} WIN DIFFERENCE</span><span className="gg-flick-rank">COMMUNITY RANK #{standing.own.rank}</span></>}
      {(match?.practice||standing?.rankingEnabled===false)&&<p>Testing mode · no scores saved</p>}
      {match?.status==="complete"&&!match.practice&&current?.winner!==null&&!match.saved&&<p>Verifying result…</p>}
      <h2>COMMUNITY LEADERBOARD</h2><div className="gg-flick-tabs">{["solo","duel"].map(m=><button key={m} aria-pressed={boardMode===m} onClick={()=>{setStanding(null);setBoardMode(m);}}>{m==="solo"?"SOLO":"1V1"}</button>)}</div>
      <div className="gg-flick-rank-list" role="table" aria-label={boardMode==="solo"?"Solo standings":"1v1 standings"}><div className="gg-flick-row head" role="row"><span role="columnheader">RANK</span><span role="columnheader">{boardMode==="solo"?"PLAYER":"MATCHUP"}</span><span role="columnheader">W–L</span></div>
        {standing?.entries?.map((r,i)=><div key={i} className="gg-flick-row" data-current={r.isYou||undefined} role="row"><span role="cell">{String(r.rank).padStart(2,"0")}</span><span role="cell">{r.name}</span><span role="cell">{record(r.wins,r.losses)}</span></div>)}
        {standing&&!standing.entries.length&&<p>{standing.rankingEnabled===false?"Rankings paused for testing.":"No completed ranked matches yet."}</p>}
      </div>
      {screen==="board"?<button onClick={()=>setScreen(match?"game":"intro")}>BACK TO GAME ›</button>:<button disabled={busy||(!match.practice&&current?.winner!==null&&!match.saved)} onClick={nextMatch}>{match.mode==="duel"?"REMATCH ›":"PLAY AGAIN ›"}</button>}
      <button className="gg-flick-secondary" onClick={close}>RETURN TO BALLERS</button>
    </section>}
    {error&&<div className="gg-flick-error" role="alert">{error}<button onClick={()=>setError("")}>Dismiss</button></div>}
    {screen==="game"&&match?.status==="active"&&!match.pausedAt&&<button className="gg-flick-leave" disabled={busy} onClick={()=>void action("/match/"+match.id+"/leave",{},"intro")}>LEAVE MATCH</button>}
  </div>,document.body);
}
