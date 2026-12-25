import { useState } from "react";
import BallersIcon from "../ballers/BallersIcon";
import { ALL_STARS_BALL_FILTER, ALL_STARS_BALL_SMALL } from "../companion/allStarsBall";
import "./wrapped-editorial.css";

const plural=(n,word,multiple=word+"s")=>n+" "+(n===1?word:multiple);
const fmt=v=>v??"—";
const pct=(n,d)=>Math.round(100*n/Math.max(1,d));
const outOf=(a,b)=>a+" out of "+b;
const shortName=n=>String(n||"").split(" ")[0];
const maxName=(rows,key="name")=>rows.slice(0,4).map(r=>r[key]).join(" · ")+(rows.length>4?" + "+(rows.length-4)+" more":"");
const Marker=({children})=><div className="ss-marker">{children}</div>;
const Rule=()=> <div className="ss-rule"><i/><b>✦</b><i/></div>;
const Head=({kicker,children})=><><Marker>{kicker}</Marker><h2 className="ss-headline">{children}</h2></>;
const Tip=({children})=><p className="ss-tip">{children}</p>;
const Ball=({style})=><img className="ss-ball" src={ALL_STARS_BALL_SMALL} style={{filter:ALL_STARS_BALL_FILTER,...style}} alt="" draggable={false}/>;
function Big({children,label,NumberReveal,reduced}) {return <div className="ss-mega"><strong><NumberReveal value={children} reduced={reduced}/></strong>{label&&<span>{label}</span>}</div>}
function Compare({show=true,value,label,detail}) {
  if(!show||value===undefined||value===null||value==="")return null;
  return <div className="ss-comparison"><span className="ss-you-tag">YOU</span><strong>{value}</strong><span>{label}{detail&&<small>{detail}</small>}</span></div>;
}
function RecordHolder({names,label="COMMUNITY RECORD HOLDER"}) {return names?<div className="ss-recordholder"><span>{label}</span><strong>{names}</strong></div>:null}
function Stats({items,personal=false}) {return <div className="ss-statline" data-personal={personal||undefined}>{items.map(([v,l])=><div key={l}><strong>{fmt(v)}</strong><span>{l}</span></div>)}</div>}
function Pips({total,own=total,colors=false}) {
  // Keep marks compact on long seasons. Display true counts in the headline.
  const n=Math.min(48,Math.max(0,total)), k=total>0?Math.round(n*own/total):0;
  return <div className="ss-pips" aria-hidden="true">{Array.from({length:n},(_,i)=><i key={i} data-own={i<k||undefined} style={{"--n":i}}>{colors&&i<k?"W":""}</i>)}</div>;
}
function PitchMotif() {return <svg className="bl-cinema-pitch-motif" viewBox="0 0 196 86" aria-hidden="true"><g><rect x="5" y="5" width="186" height="76" rx="3"/><path d="M98 5V81M5 24H35V62H5M191 24H161V62H191"/><circle cx="98" cy="43" r="14"/><circle cx="98" cy="43" r="2"/></g><path className="bl-cinema-pitch-trail" d="M43 59 82 43 122 24 151 39"/><circle className="bl-cinema-pitch-point" cx="151" cy="39" r="5"/></svg>}
function Jersey({letter,label}) {return <div className="ss-shirt"><svg viewBox="0 0 160 132" aria-hidden="true"><path d="M32 13 56 4Q80 29 104 4L128 13 155 43 134 67 117 55 117 125 43 125 43 55 26 67 5 43Z"/><path className="seams" d="M56 4Q80 29 104 4M16 43 31 60M144 43 129 60"/><text x="80" y="91" textAnchor="middle">{letter}</text></svg><b>{label}</b></div>}
function Ranking({rows,label}) {
  if(!rows?.length)return null;
  return <><span className="ss-rank-list-label">{label} · {rows.length}</span><div className="ss-rank-list" tabIndex={0} aria-label={label}>{rows.map((r,i)=><div key={i} data-mine={r.mine||undefined}><b>{String(r.rank).padStart(2,"0")}</b><span>{r.label||r.name}{r.mine?" · YOU":""}</span><strong>{r.value??r.n}</strong></div>)}</div></>;
}
function MatchReel({list,exclude=[],linked,replay}) {
  const removed=new Set(replay?[]:exclude);
  const shown=list.filter(r=>!removed.has(r.id));
  return <div className="ss-reel" tabIndex={0} aria-label="Matchday reel">
    {shown.map((r,i)=><div key={r.id} className="ss-film" data-mine={r.played||undefined} style={{"--n":Math.min(i,8)}}><div><span>{r.date} · {r.name}</span><small>{r.teamA} · {r.teamB}</small></div><b>{r.a}–{r.b}</b>{linked&&<strong>{r.result?r.result+" · "+r.goals+"G · "+r.assists+"A":"Did not play"}</strong>}</div>)}
    {shown.length<list.length&&<p className="ss-reel-note">{plural(list.length-shown.length,"match","matches")} {list.length-shown.length===1?"was":"were"} shown in an earlier matchday reel. Reopen this highlight on the ball for the full list.</p>}
  </div>;
}
function MatchScene({type,model,c,linked,beat,bigProps,replay}) {
  const sets=model.matchSets, list=sets[type]||[], me=list.filter(r=>r.played);
  const a=me.reduce((n,r)=>n+r.assists,0),g=me.reduce((n,r)=>n+r.goals,0);
  const maxTotal=list.reduce((n,r)=>Math.max(n,r.a+r.b),0);
  const distinctScores=[...new Set(list.map(r=>Math.max(r.a,r.b)+"–"+Math.min(r.a,r.b)))];
  const peak=type==="peak",th=type==="highest",big=type==="biggest";
  const value=peak?c.matchdays.peak.goals:th||big?distinctScores.length===1?distinctScores[0]:th?maxTotal:Math.abs(list[0]?.a-list[0]?.b):list.length;
  const label=peak?"goals on "+c.matchdays.peak.date+" · "+plural(list.length,"match","matches"):th?plural(list.length,"highest-scoring match","highest-scoring matches")+(distinctScores.length>1?" · "+maxTotal+" goals each":""):big?plural(list.length,"biggest-margin win")+(list.every(r=>Math.min(r.a,r.b)===0)?" · all shutouts":distinctScores.length>1?" · goal margin":""):type==="tight"?"additional one-goal matches":"additional shutout wins";
  const exclude=type==="highest"?sets.peak.map(r=>r.id):type==="biggest"?[...sets.peak,...sets.highest].map(r=>r.id):type==="tight"||type==="shutouts"?[...sets.peak,...sets.highest,...sets.biggest,...(type==="shutouts"?sets.tight:[])].map(r=>r.id):[];
  return <div className="ss-match-scene"><Head kicker={peak?"THE BIG MATCHDAYS":th?"MATCHDAY THRILLERS":big?"THE MOST DECISIVE SCORELINE":"MATCHDAY RECORDS"}>{beat.headline}</Head><Big {...bigProps} label={label}>{value}</Big>
    {linked&&<div className="ss-match-personal"><b>{outOf(me.length,list.length)}</b><span>games you played · {plural(g,"goal")} · {plural(a,"assist")}</span></div>}
    <div className="ss-match-detail"><Rule/><div className="ss-match-label">THE MATCHDAY REEL</div><MatchReel list={list} exclude={exclude} linked={linked} replay={replay}/></div>
  </div>;
}
const questionMeta={
  attendance:["GG MATCHDAY · 2026","calendar","Every time a Baller stepped onto the pitch counted."],
  days:["GG MATCHDAY · 2026","calendar","Every matchday made memories."],
  impact:["EVERY TOUCH MATTERED","ball","Goals and assists. Every decisive touch."],
  rhythm:["THE SEASON'S RHYTHM","calendar","Some months hit different."],
  matchday:["THE BIG MATCHDAYS","ball","One day. The whole community."],
  thriller:["MATCHDAY THRILLERS","score","The games that kept everyone guessing."],
  margin:["MATCHDAY THRILLERS","clubs","Some scorelines said it all."],
  tight:["MATCHDAY THRILLERS","score","Just one goal could make the difference."],
  shutouts:["MATCHDAY THRILLERS","clubs","A clean sheet tells its own story."],
  rare:["THE FIVE-GOAL FEAT","ball","One player. A feat worth remembering."],
  hat:["THE THREE-GOAL CLUB","ball","Three strikes. Sometimes more."],
  "scoring-streak":["THE POWER OF MOMENTUM","streak","One appearance at a time."],
  "winning-streak":["THE POWER OF MOMENTUM","streak","The longest winning run of the season."],
  results:["THE MATCHDAY JOURNEY","score","The wins. The setbacks. The full picture."],
  performance:["THE HIGH POINT","trophy","Every performance leaves a mark."],
  potm:["THE SPOTLIGHT","trophy","The players who earned the vote."],
  opponent:["ACROSS THE PITCH","duo","More familiar faces than you might think."],
  duo:["YOUR WINNING COMBINATION","duo","Some combinations just click."],
  rivalry:["MORE THAN A MATCH","clubs","Different shirts. The same passion."],
};
function Question({beat}) {
  const [kicker,motif,caption]=questionMeta[beat.editorial.key]||["2026 · WRAPPED","ball",""];
  return <div className="ss-question"><Marker>{kicker}</Marker><div className="ss-question-art" data-motif={motif} aria-hidden="true"><i/><i/><i/>
    {motif==="ball"?<Ball/>:motif==="duo"?<div className="ss-question-duo"><Jersey letter="?" label=""/><b>+</b><Jersey letter="?" label=""/></div>:motif==="score"?<span className="ss-question-score">? – ?</span>:motif==="streak"?<div className="ss-question-run">{Array.from({length:5},(_,i)=><b style={{"--n":i}} key={i}>?</b>)}</div>:<BallersIcon name={motif}/>}
    </div><h2 className="ss-headline">{beat.headline}</h2><p className="ss-question-caption">{caption}</p><div className="ss-question-signal" aria-hidden="true"><i/><i/><i/></div></div>;
}
function HonourBoard({awards,podiums,linked,Trophy,preview}) {
  const [current,setCurrent]=useState(0),award=awards[current], podium=podiums[award.title];
  return <><Head kicker={preview?"2026 · PROVISIONAL HONOURS":"2026 · THE HALL OF FAME"}>One season.<br/>{awards.length===6?"Six":awards.length} honours.</Head>
    <div className="ss-awards-wall">{awards.map((a,i)=><button key={a.title} type="button" aria-pressed={i===current} data-active={i===current||undefined} onClick={()=>setCurrent(i)}><div className="ss-tiny-trophy"><Trophy title={a.title} reveal/></div><div><span>{a.title}</span><b>{a.playerName}</b></div><strong>{a.value}</strong></button>)}</div>
    <div className="ss-podium" key={award.title} aria-live="polite"><Marker>{award.title} · PODIUM</Marker>
      {podium?.unavailable?<Tip>The archived winner is confirmed. The historical runner-up data is unavailable.</Tip>:<>
        {(podium?.rows||[]).map(r=><div key={r.rank} data-mine={r.mine||undefined}><b>{String(r.rank).padStart(2,"0")}</b><span>{r.name}{r.mine?" · YOU":""}</span><strong>{r.value}</strong></div>)}
        {linked&&!podium?.eligible&&<div data-mine><b>—</b><span>YOU · Not eligible for this honour</span><strong>—</strong></div>}
      </>}
    </div>
    <Tip>Tap an honour to see its podium.{preview?" Leaders are provisional until midnight IST.":""}</Tip>
  </>;
}
function Identity({personal}) {
  const identity=personal?.archetype;
  return <div className="ss-finale"><Marker>EVERY MATCH MADE YOU</Marker><div className="ss-identity-emblem"><div/><div/><BallersIcon name={identity?"profile":"trophy"}/></div>
    <div className="ss-finale-question">{identity?"So, what kind of Baller were you?":"What's next for Matchday?"}</div><div className="ss-finale-reveal"><span>{identity?"YOUR 2026 IDENTITY":"BALLERS · 2027"}</span><h2 className="ss-headline">{identity?.title||"See you on the pitch"}</h2><Tip>{identity?.detail||"A new season begins."}</Tip><Rule/><span>2027 · SEE YOU ON THE PITCH</span></div>
  </div>;
}
function StreakRecord({record,winning,linked,bigProps,beat}) {
  const rows=record.groups[0].rows,leaders=rows.filter(r=>r.rank===1),personal=record.personal;
  return <><Head kicker={winning?"THE WINNING RUN":"WHEN THE NET KEPT MOVING"}>{beat.headline}</Head><Big {...bigProps} label={winning?"Consecutive appearances won":"Consecutive scoring appearances"}>{record.value}</Big>
    <RecordHolder names={maxName(leaders,"label")} label={leaders.length>1?"JOINT COMMUNITY RECORD":"COMMUNITY RECORD HOLDER"}/><div className="ss-centered-pips"><Pips total={Number(record.value)} colors={winning}/></div><Rule/>
    <Compare show={linked&&!!personal} value={personal?outOf(personal.value,record.value):null} label={winning?"your winning streak":"your scoring streak"} detail={personal?.detail}/>
    <Ranking rows={rows} label={winning?"Full winning streak ranking":"Full scoring streak ranking"}/>
  </>;
}
// Server owns all ranked totals; this component only presents the
// approved visual sequence. No live DB requests or guessed winners.
export default function WrappedEditorialBeat({beat,story,reduced,replay,communityName,HonourTrophy,NumberReveal,preview}) {
  const model=story.model,c=story.community,p=story.personal,linked=Boolean(p);
  const r=model.rankings, top=key=>r[key].filter(x=>x.rank===1), topNames=key=>maxName(top(key)), rank=key=>r[key].find(x=>x.mine)?.rank;
  const rankText=key=>rank(key)?"Rank "+rank(key):"No recorded appearances";
  const month=model.month,scoring=model.scoring,winning=model.winning,hat=model.hat,duo=p?.bestTeammate,op=model.opponents,mine=model.ownResults;
  const key=beat.editorial.key;
  const bigProps={NumberReveal,reduced};
  // Component identity remains stable across counter paints: the timeline
  // keys each reveal independently; avoid nested component definitions.
  const big=(value,label)=><Big {...bigProps} label={label}>{value}</Big>;
  const seasonKicker=(communityName||"GG Matchday")+" · 2026";
  let body;
  if(beat.editorial.phase==="question")body=<Question beat={beat}/>;
  else switch(key) {
    case "attendance":
      body=<><Head kicker={seasonKicker}>{beat.headline}</Head><PitchMotif/>{big(c.matches,"community matches played")}<Tip>One season. One community. {plural(c.players,"Baller")}.</Tip>
        <RecordHolder names={topNames("matches")} label={(top("matches")[0]?.n??0)+" APPEARANCES · MOST ACTIVE"}/>
        {linked&&<><Rule/><Compare value={outOf(p.matches,c.matches)} label="matches you played" detail={rankText("matches")+" · "+pct(p.matches,c.matches)+"% of the season"}/></>}</>;break;
    case "days":
      body=<><Head kicker={seasonKicker}>{beat.headline}</Head>{big(c.matchdays.count,"community matchdays")}<Tip>{plural(c.matches,"match","matches")} across different days on the pitch.</Tip>{linked&&<><Rule/><Compare value={outOf(model.ownDays,c.matchdays.count)} label="matchdays you joined"/></>}</>;break;
    case "impact":
      body=<><Head kicker="THE SEASON IN NUMBERS">{beat.headline}</Head><div className="ss-split"><div><strong>{c.goals}</strong><span>community goals</span><Ball/></div><div><strong>{c.recordedAssists}</strong><span>recorded assists</span><BallersIcon name="players"/></div></div>
        <div className="ss-community-leaders"><div><b>{top("goals")[0]?.n??0}</b><span>{top("goals")[0]?.n>0?topNames("goals")+" · most goals":"No credited goals"}</span></div><div><b>{top("assists")[0]?.n??0}</b><span>{top("assists")[0]?.n>0?topNames("assists")+" · most assists":"No recorded assists"}</span></div></div>
        {linked&&<><Rule/><div className="ss-double-compare"><Compare value={String(p.goals)} label="your goals" detail={rankText("goals")}/><Compare value={String(p.assists)} label="your assists" detail={rankText("assists")}/></div><Tip><b>{p.goalContributions??p.goals+p.assists} direct contributions</b> from you.</Tip>{replay&&p.peakContributionDay&&<Tip>Personal peak day: {p.peakContributionDay.date} · {plural(p.peakContributionDay.goals,"goal")} and {plural(p.peakContributionDay.assists,"assist")}.</Tip>}</>}</>;break;
    case "rhythm": {
      const max=Math.max(1,...month.items.map(r=>Number(r.value)));
      const tied=month.items.filter(r=>Number(r.value)===max);
      body=<><Head kicker="MATCHDAY RHYTHM">{beat.headline}</Head><div className="ss-bigword">{tied.map(r=>r.detail||r.label).join(" · ")}</div>{big(max,tied.length>1?"community matches each":"community matches")}<div className="ss-chart compact" data-many={month.items.length>6||undefined} style={{"--ss-columns":Math.min(6,month.items.length)}}>{month.items.map((row,i)=><div key={row.label}><div className="ss-chart-bars" style={{"--n":i}}><div style={{"--h":Number(row.value)/max*100+"%"}}><span>{row.value}</span></div>{linked&&<div data-mine style={{"--h":Number(row.personal||0)/max*100+"%"}}><span>{row.personal||0}</span></div>}</div><span>{row.label}</span></div>)}</div>
        <p className="ss-legend"><i/> Community {linked&&<><i/> You</>}</p><Compare show={linked&&!!month.personal} value={month.personal?.value.replace("/"," out of ")} label={month.personal?.label.toLowerCase()}/></>;break;
    }
    case "matchday":case "thriller":case "margin":case "tight":case "shutouts":
      body=<MatchScene type={key==="matchday"?"peak":key==="thriller"?"highest":key==="margin"?"biggest":key} c={c} model={model} linked={linked} replay={replay} beat={beat} bigProps={bigProps}/>;break;
    case "rare":
      body=<><Head kicker="THE FIVE-GOAL FEAT">{beat.headline}</Head><div className="ss-5balls">{Array.from({length:5},(_,i)=><Ball key={i} style={{"--n":i}}/>)}</div>{big(c.cleanSweeps.count,"five-goal solo sweeps")}<div className="ss-name-row">{c.cleanSweeps.players.map(row=><div key={row.playerId}><strong>{row.name}</strong><b>{row.count}×</b></div>)}</div><Compare show={linked&&!!model.clean?.personal} value={model.clean?.personal?.value} label="your five-goal sweeps"/><Ranking rows={model.clean?.groups?.[0]?.rows} label="Full clean sweep ranking"/></>;break;
    case "hat":
      body=<><Head kicker="THE THREE-GOAL CLUB">{beat.headline}</Head>{big(hat.groups[0].rows[0].value,"Most 3+ goal performances")}<RecordHolder names={maxName(hat.groups[0].rows.filter(x=>x.rank===1),"label")}/><div className="ss-5balls">{Array.from({length:3},(_,i)=><Ball key={i} style={{"--n":i}}/>)}</div><Tip>{plural(c.hatTricks.count,"performance")} across {plural(c.hatTricks.playerCount,"player")}.</Tip><Compare show={linked} value={p?.threeGoalMatches} label="your 3+ goal performances" detail={hat.personal?.detail}/><Ranking rows={hat.groups[0].rows} label="Full 3+ goal ranking"/></>;break;
    case "scoring-streak":case "winning-streak":
      body=<StreakRecord record={key==="scoring-streak"?scoring:winning} winning={key==="winning-streak"} linked={linked} beat={beat} bigProps={bigProps}/>;break;
    case "results":
      body=<><Head kicker="THE MATCHDAY JOURNEY">{beat.headline}</Head>{big(top("wins")[0].n,"Most match wins")}<RecordHolder names={topNames("wins")}/>{linked&&<><Rule/><div className="ss-results"><strong>{p.wins}<span>your wins</span></strong><strong>{p.losses}<span>your losses</span></strong>{p.draws>0&&<strong>{p.draws}<span>drawn</span></strong>}</div><div className="ss-result-pips" aria-label="Your match results">{mine.slice(0,70).map((row,i)=><i key={row.id} data-result={row.result} style={{"--n":Math.min(i,20)}}>{row.result}</i>)}</div><Tip><b>{rankText("wins")}</b> · {pct(p.wins,p.matches)}% win rate.</Tip><div className="ss-secondary-record"><b>{top("cleanSheets")[0]?.n||0}</b><span>{topNames("cleanSheets")} · most clean sheets</span><strong>YOU · {p.cleanSheets}</strong></div></>}</>;break;
    case "performance": {
      const perfectTop=top("perfect")[0]?.n||0;
      body=<><Head kicker="YOUR HIGH POINT">{model.highRating===10?"A perfect ten":beat.headline}</Head><div className="ss-rating"><svg viewBox="0 0 180 180" aria-hidden="true"><circle cx="90" cy="90" r="79"/><circle cx="90" cy="90" r="79" style={{"--offset":496.4*(1-model.highRating/10)}}/></svg><strong>{model.highRating.toFixed(1)}</strong><span>highest match rating</span></div>
        <RecordHolder names={perfectTop?topNames("perfect"):maxName(model.highRatingHolders.map(name=>({name})))} label={perfectTop?perfectTop+" PERFECT 10s · COMMUNITY LEADER":"HIGHEST RATING"}/>
        {perfectTop>0&&<Tip>{r.perfect.reduce((n,row)=>n+row.n,0)} perfect performances across the season.</Tip>}
        {linked&&<><Rule/><Compare value={p.bestMatches?.rating?.toFixed(1)} label="your peak match rating" detail={plural(p.bestMatches?.perfectCount||0,"perfect 10")}/><Stats personal items={[[fmt(p.ggRating),"Your GG Rating"],[fmt(p.averageRating),"Your match avg"]]}/></>}</>;break;
    }
    case "potm":
      body=<><Head kicker="PLAYER OF THE MATCH">{beat.headline}</Head><div className="ss-individual-medal"><HonourTrophy title="Player of the Match" reveal/></div>{big(top("potm")[0].n,"Most confirmed POTM awards")}<RecordHolder names={topNames("potm")}/><Compare show={linked} value={p?.potm} label="your POTM awards" detail={p?.potm?rankText("potm"):"No confirmed POTM awards this season"}/><Ranking rows={r.potm.filter(x=>x.n>0)} label="Full POTM ranking"/></>;break;
    case "opponent":
      body=<><Head kicker="ACROSS THE PITCH">{beat.headline}</Head>{big(op[0].n,"meetings with "+(op.length===1?"this rival":"each of these rivals"))}<div className="ss-opponents">{op.map((row,i)=><div key={row.name+"-"+i} style={{"--n":Math.min(i,5)}}><Jersey letter={row.name[0]} label={shortName(row.name)}/><span>{row.w} W · {row.l} L{row.d?" · "+row.d+" D":""}</span></div>)}</div><Tip>{op.length>1?"A shared record. "+plural(op.length,"player")+" you met equally often.":"Your most-faced opponent."} Your results are under each shirt.</Tip></>;break;
    case "duo":
      body=<><Head kicker="YOUR BEST TEAMMATE">{beat.headline}</Head><div className="ss-matchup"><Jersey letter={p.name[0]} label={shortName(p.name)}/><b>+</b><Jersey letter={duo.name[0]} label={shortName(duo.name)}/></div><div className="ss-bigword">{duo.name}</div><Tip>Your winning combination.</Tip><div className="ss-duo-win"><b>{outOf(duo.winsTogether,duo.matchesTogether)}</b><span>matches won together</span></div><Stats personal items={[[duo.combinedGoals,"combined goals"],[duo.combinedAssists,"combined assists"]]}/><Tip>{duo.teamGoalShare}% of your teams’ goals together.{duo.night?" One shared match: "+duo.night.scoreA+"–"+duo.night.scoreB+" · "+plural(duo.night.playerGoals,"goal")+" and "+plural(duo.night.playerAssists,"assist")+" from you.":""}</Tip></>;break;
    case "rivalry":
      body=<><Head kicker="MORE THAN A MATCH">{beat.headline}</Head><div className="ss-rivals">{c.clasicoMatches>0&&<div><strong>{c.clasicoMatches}</strong><span>community El Clásico matches</span><Compare show={linked} value={outOf(model.rivalry.clasico,c.clasicoMatches)} label="you played"/></div>}{c.clasicoMatches>0&&c.clubMatches>0&&<Rule/>}{c.clubMatches>0&&<div><strong>{c.clubMatches}</strong><span>community Club {c.clubMatches===1?"match":"matches"}</span><Compare show={linked} value={outOf(model.rivalry.club,c.clubMatches)} label="you played"/></div>}</div></>;break;
    case "board": body=<HonourBoard awards={c.awards} podiums={model.podiums} linked={linked} Trophy={HonourTrophy} preview={preview}/>;break;
    case "identity": body=<Identity personal={p}/>;break;
    default: body=<Head kicker="BALLERS · 2026">{beat.headline}</Head>;
  }
  return <div className={"ss-main "+(key==="board"?"ss-board":key==="identity"?"ss-identity":beat.editorial.phase==="question"?"ss-question-main":"")}>{body}</div>;
}
