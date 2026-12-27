import useBallersMobile from "../features/ballers/useBallersMobile";
import { useWorkspaceBrand } from "../features/communities/WorkspaceBrand.jsx";
import {useMemo,useState} from 'react';import {api} from '../lib/api';import HeadToHeadHistory from './HeadToHeadHistory';import Modal from './Modal';import './player-comparisons.css';
const RATE_MAX=10;const effectiveRating=participant=>{const rating=Number(participant?.rating);if(!Number.isFinite(rating))return null;if(participant?.ratingSystem==='gg-v3')return rating;const ownGoals=Number(participant?.ownGoals||0);return Math.max(0,rating-(Number.isFinite(ownGoals)?ownGoals:0));};const ratingValue=value=>value===null||value===undefined?'—':Number(value).toFixed(2);const percentValue=value=>`${Math.round((Number(value)||0)*100)}%`;
function Avatar({player}){return player?.profileImage?<img className="compare-avatar" src={player.profileImage} alt="" />:<span className="compare-avatar compare-avatar-fallback" aria-hidden="true">{player?.name?.trim()?.[0]?.toUpperCase()||'?'}</span>;}
function Styles({styles}){if(!styles?.length)return <span className="compare-muted">Developing</span>;return <span className="compare-styles">{styles.map(style=><span className="compare-style-badge" key={style.key} title={style.description}>{style.icon} {style.label}</span>)}</span>;}
function TrendChart({players}){const series=useMemo(()=>players.map(player=>{const ratings=(player.matches||[]).slice().sort((a,b)=>new Date(a.date)-new Date(b.date)).map(match=>{const participant=(match.participants||[]).find(item=>String(item.player?._id??item.player)===String(player.playerId));const rating=effectiveRating(participant);if(rating===null)return null;return rating;}).filter(value=>Number.isFinite(value));return {...player,ratings};}),[players]);const maxLength=Math.max(0,...series.map(item=>item.ratings.length));const width=860,height=310,pad={top:30,right:24,bottom:42,left:44};const plotWidth=width-pad.left-pad.right,plotHeight=height-pad.top-pad.bottom,x=i=>maxLength<=1?pad.left+plotWidth/2:pad.left+(i/(maxLength-1))*plotWidth,y=value=>pad.top+plotHeight-(Math.max(0,Math.min(RATE_MAX,value))/RATE_MAX)*plotHeight;const palette=['#e7bc67','#71b7ff','#c48cff'];return <div className="compare-chart-wrap"><div className="compare-chart-legend">{series.map((player,index)=><span key={player.playerId}><i style={{background:palette[index]}} />{player.name}</span>)}</div>{maxLength<2?<div className="compare-chart-empty">Not enough recorded match ratings to show a trend yet.</div>:<svg className="compare-chart" viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Player effective performance rating trend">{[0,2,4,6,8,10].map(tick=><g key={tick}><line className="compare-grid" x1={pad.left} x2={width-pad.right} y1={y(tick)} y2={y(tick)} /><text className="compare-axis-label" x={pad.left-10} y={y(tick)+4} textAnchor="end">{tick}</text></g>)}{series.map((player,index)=>{const points=player.ratings.map((value,i)=>`${x(i)},${y(value)}`).join(' ');return <g key={player.playerId}><polyline fill="none" stroke={palette[index]} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" points={points} />{player.ratings.map((value,i)=><circle key={`${player.playerId}-${i}`} cx={x(i)} cy={y(value)} r="4.5" fill={palette[index]} stroke="var(--panel)" strokeWidth="2"><title>{player.name} · Match {i+1}: {value.toFixed(2)}</title></circle>)}</g>;})}<text className="compare-axis-label" x={width/2} y={height-9} textAnchor="middle">Recorded matches →</text></svg>}</div>;}
function comparisonRows(ratingName) {
  return [
    ["Matches", "matches"], ["Goals", "goals"], ["Assists", "assists"],
    ["Wins", "wins"], ["Draws", "draws"], ["Losses", "losses"],
    ["Win rate", "winRate", percentValue], ["Loss rate", "lossRate", percentValue],
    [ratingName, "ggRating", ratingValue], ["Attacking", "offensiveRating", ratingValue],
    ["Defending", "defensiveRating", ratingValue], ["Performance", "performanceRating", ratingValue],
  ];
}

function DesktopDuel({ players, ratingName }) {
  return <div className="bl-duel">
    <div className="compare-player-strip">
      {players.map(player => <div className="compare-player-card" key={player.playerId}>
        {player.profileImage && <Avatar player={player} />}
        <div><strong>{player.name}</strong><small>{player.position || "Player"} · {ratingValue(player.ggRating)}</small></div>
      </div>)}
    </div>
    <table>
      <caption className="sr-only">All-time player comparison</caption>
      <thead className="sr-only"><tr><th scope="col">{players[0].name}</th><th scope="col">Stat</th><th scope="col">{players[1].name}</th></tr></thead>
      <tbody>{comparisonRows(ratingName).map(([label, key, format]) => {
        const values = players.map(player => format ? format(player[key]) : player[key]);
        return <tr key={key}><td>{values[0]}</td><th scope="row">{label}</th><td>{values[1]}</td></tr>;
      })}</tbody>
    </table>
    {players.map(player => <div className="bl-duel-style" key={player.playerId}>
      <span className="sr-only">{player.name}</span><Styles styles={player.styles} />
    </div>)}
  </div>;
}

function PhoneComparison({ players, ratingName }) {
  const rows = comparisonRows(ratingName);
  return <>
    <table className="bl-stat-table">
      <caption className="sr-only">All-time player comparison</caption>
      <thead><tr><th scope="col">Stat</th>{players.map(player =>
        <th key={player.playerId} scope="col"><Avatar player={player} />{player.name}<small>{player.position}</small></th>
      )}</tr></thead>
      <tbody>{rows.map(([label, key, format]) =>
        <tr key={key} data-rating={key === "ggRating" || undefined}>
          <th scope="row">{label}</th>
          {players.map(player => <td key={player.playerId}>{format ? format(player[key]) : player[key]}</td>)}
        </tr>
      )}</tbody>
    </table>
    <section className="compare-block">
      <h3>Player styles</h3>
      {players.map(player => <div className="bl-comparison-style" key={player.playerId}>
        <strong>{player.name}</strong><Styles styles={player.styles} />
      </div>)}
    </section>
  </>;
}

export default function PlayerComparisons({ players, playersLoading, playersError, guided = false }) {const mobile=useBallersMobile();const brand=useWorkspaceBrand();const [selectedIds,setSelectedIds]=useState([]);const [compareData,setCompareData]=useState([]);const [loadingCompare,setLoadingCompare]=useState(false);const [compareError,setCompareError]=useState('');const selectedPlayers=useMemo(()=>selectedIds.map(id=>players.find(player=>String(player._id)===String(id))).filter(Boolean),[players,selectedIds]);const canCompare=selectedIds.length>=2&&selectedIds.length<=3;
 async function runCompare(){if(!canCompare)return;setLoadingCompare(true);setCompareError('');try{const results=await Promise.all(selectedIds.map(playerId=>api(`/stats/player/${playerId}?historyLimit=all`)));setCompareData(results.map(result=>({playerId:String(result.player?._id||result.stats?.playerId),name:result.player?.name||result.stats?.name||'Player',position:result.player?.position||result.stats?.position||'',profileImage:result.player?.profileImage||'',goals:Number(result.stats?.goals||0),assists:Number(result.stats?.assists||0),wins:Number(result.stats?.wins||0),draws:Number(result.stats?.draws||0),losses:Number(result.stats?.losses||0),matches:Number(result.stats?.matches||0),winRate:Number(result.stats?.winRate||0),lossRate:Number(result.stats?.lossRate||0),offensiveRating:result.stats?.offensiveRating,defensiveRating:result.stats?.defensiveRating,ggRating:result.stats?.ggRating,performanceRating:result.stats?.averageRating,styles:result.styles?.styles||[],matchHistory:result.matches||[]})));}catch(error){setCompareData([]);setCompareError(error.message||'Could not load player comparisons.');}finally{setLoadingCompare(false);}}
 function updateSlot(slot,value){setCompareError('');setSelectedIds(current=>{const next=[...current];if(!value){next.splice(slot,1);return next;}if(next.includes(value)&&next[slot]!==value)return current;next[slot]=value;return next.filter(Boolean).filter((id,index,all)=>all.indexOf(id)===index).slice(0,3);});}
 const pairs=useMemo(()=>{const result=[];for(let i=0;i<compareData.length;i++)for(let j=i+1;j<compareData.length;j++)result.push([compareData[i],compareData[j]]);return result;},[compareData]);
 const selectionFields = <div className="compare-selector-grid">{[0,1,2].map(slot=><label className="compare-select" key={slot}>{mobile && slot < 2 && <Avatar player={players.find(player => String(player._id) === selectedIds[slot])} />}<span>Player {slot+1}{slot===2&&' · optional'}</span><select value={selectedIds[slot]||''} onChange={event=>updateSlot(slot,event.target.value)} disabled={playersLoading||Boolean(playersError)||(guided&&!mobile&&loadingCompare)}><option value="">Select player</option>{players.map(player=><option key={player._id} value={player._id} disabled={selectedIds.includes(String(player._id))&&String(player._id)!==selectedIds[slot]}>{player.name}</option>)}</select></label>)}</div>;
 const liveResults = guided && !mobile && compareData.length >= 2;
 const pendingChange = compareData.length !== selectedIds.length || compareData.some((p,i)=>p.playerId!==selectedIds[i]);
 return <section className="home-section player-comparisons"><div className="section-heading"><div>{guided ? <h2>Select players</h2> : <><p className="eyebrow">PLAYER INSIGHTS</p><h2>Player Comparisons</h2></>}<p className="muted">Choose at least two players. Compare their stats, form, and head-to-head results.</p></div></div><div className="card compare-selector-card">{selectionFields}<div className="compare-selector-footer"><span className="compare-selection-count">{selectedPlayers.length}/3 selected</span><button className="primary-button" type="button" onClick={runCompare} disabled={!canCompare||loadingCompare}>{loadingCompare?'Comparing…':mobile && selectedPlayers.length < 2 ? 'Compare players' : `Compare ${selectedPlayers.length} players`}</button></div>{playersError&&<p className="compare-error">{playersError}</p>}{compareError&&<p className="compare-error">{compareError}</p>}</div>{compareData.length>=2&&<Modal title={liveResults ? <><span aria-hidden="true">Compare players</span><span className="sr-only">Player Comparison</span></> : "Player Comparison"} className="bl-analytics-dialog bl-analytics-comparison" onClose={()=>setCompareData([])}>{liveResults && <div className="bl-compare-switch">
   {selectionFields}
   <button type="button" aria-label="Swap players" disabled={loadingCompare || selectedIds.length < 2} onClick={()=>{
     const swap = ([a,b,...rest])=>[b,a,...rest];
     setSelectedIds(swap);
     if (!pendingChange) setCompareData(swap);
   }}>⇄</button>
   {pendingChange && <button type="button" className="primary-button" disabled={!canCompare || loadingCompare} onClick={runCompare}>
     {loadingCompare ? "Comparing…" : "Update comparison"}
   </button>}
   {compareError && <p role="alert">{compareError}</p>}
 </div>}<div className="compare-modal-content"><p className="muted">All-time recorded performance</p>{mobile ? <PhoneComparison players={compareData} ratingName={brand.rating} /> : guided && compareData.length === 2 ? <DesktopDuel players={compareData} ratingName={brand.rating} /> : <><div className="compare-player-strip compare-grid" style={{'--players':compareData.length}}>{compareData.map(player=><div className="compare-player-card" key={player.playerId}><Avatar player={player}/><div><strong>{player.name}</strong><small>{player.position||'Player'}</small></div></div>)}</div><section className="compare-block"><div className="compare-block-title">Goals · assists · player style</div><div className="compare-columns compare-grid" style={{'--players':compareData.length}}>{compareData.map(player=><div className="compare-column" key={player.playerId}><div className="compare-stat-pair"><span><b>{player.goals}</b><small>Goals</small></span><span><b>{player.assists}</b><small>Assists</small></span></div><Styles styles={player.styles}/></div>)}</div></section><section className="compare-block"><div className="compare-block-title">Match results</div><div className="compare-columns compare-grid" style={{'--players':compareData.length}}>{compareData.map(player=><div className="compare-column compare-result-column" key={player.playerId}><strong>{percentValue(player.winRate)}</strong><small>Win rate</small><span className="compare-subline">{percentValue(player.lossRate)} loss · {player.wins}W / {player.draws}D / {player.losses}L</span></div>)}</div></section><section className="compare-block"><div className="compare-block-title">Ratings</div><div className="compare-rating-grid compare-grid" style={{'--players':compareData.length}}>{compareData.map(player=><div className="compare-rating-column" key={player.playerId}><div><b>{ratingValue(player.offensiveRating)}</b><small>Attacking</small></div><div><b>{ratingValue(player.defensiveRating)}</b><small>Defending</small></div><div className="compare-rating-primary"><b>{ratingValue(player.ggRating)}</b><small>{brand.rating}</small></div><div><b>{ratingValue(player.performanceRating)}</b><small>Performance</small></div></div>)}</div></section></>}<section className="compare-block compare-trend-block"><div className="compare-block-title">Performance trend</div><p className="muted compare-trend-copy">Recorded match ratings from oldest to newest. Effective values apply the same own-goal deduction used by the {brand.rating} performance component.</p><TrendChart players={compareData.map(player=>({playerId:player.playerId,name:player.name,matches:player.matchHistory}))}/></section>{pairs.map(([a,b])=><section className="compare-block" key={`${a.playerId}-${b.playerId}`}><div className="compare-block-title">{a.name} vs {b.name} · Head-to-head history</div><div className="h2h-battle-summary"><div><strong>{a.name}</strong><span>{a.goals} G · {a.assists} A · {a.wins} overall wins</span></div><b>VS</b><div><strong>{b.name}</strong><span>{b.goals} G · {b.assists} A · {b.wins} overall wins</span></div></div><HeadToHeadHistory playerAId={a.playerId} playerBId={b.playerId}/></section>)}</div></Modal>}</section>;
}