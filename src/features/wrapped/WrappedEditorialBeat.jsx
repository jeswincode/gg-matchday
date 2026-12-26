import { useState } from "react";
import BallersIcon from "../ballers/BallersIcon";
import { ALL_STARS_BALL_DOM_FILTER, ALL_STARS_BALL_SMALL } from "../companion/allStarsBall";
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
const Ball=({style})=><img className="ss-ball" src={ALL_STARS_BALL_SMALL} style={{filter:ALL_STARS_BALL_DOM_FILTER,...style}} alt="" draggable={false}/>;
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
function MatchRows({list,linked,offset=0}) {
  return list.map((r,i)=><div key={r.id} className="ss-film" data-mine={r.played||undefined} style={{"--n":Math.min(i+offset,8)}}><div><span>{r.date} · {r.name}</span><small>{r.teamA} · {r.teamB}</small></div><b>{r.a}–{r.b}</b>{linked&&<strong>{r.result?r.result+" · "+r.goals+"G · "+r.assists+"A":"Did not play"}</strong>}</div>);
}
function MatchReel({list,linked}) {
  // Every distinct highlight must show its complete qualifying evidence.
  // A match can legitimately belong to more than one record.
  return <div className="ss-reel" tabIndex={0} aria-label="Matchday reel"><MatchRows list={list} linked={linked}/></div>;
}
function ReelContribution({list,linked,day=false}) {
  if(!linked)return null;
  const played=list.filter(row=>row.played);
  if(!played.length)return <p className="ss-reel-personal">YOU · {day?"You missed out that day.":"You missed out on these matches."}</p>;
  const goals=played.reduce((n,r)=>n+r.goals,0),assists=played.reduce((n,r)=>n+r.assists,0);
  return <p className="ss-reel-personal"><b>YOU · {outOf(played.length,list.length)} played</b><span>{plural(goals,"goal")} · {plural(assists,"assist")} {day?"that day":"in these matches"}</span></p>;
}
function MatchDetails({list,linked,day=false,label="THE MATCHDAY REEL"}) {
  return <div className="ss-match-detail"><Rule/><div className="ss-match-label">{label}</div><MatchReel list={list} linked={linked}/><ReelContribution list={list} linked={linked} day={day}/></div>;
}
function MatchScene({type,model,c,linked,beat,bigProps}) {
  const sets=model.matchSets, list=sets[type]||[];
  const maxTotal=list.reduce((n,r)=>Math.max(n,r.a+r.b),0);
  const distinctScores=[...new Set(list.map(r=>Math.max(r.a,r.b)+"–"+Math.min(r.a,r.b)))];
  const peak=type==="peak",th=type==="highest",big=type==="biggest";
  const value=peak?c.matchdays.peak.goals:th||big?distinctScores.length===1?distinctScores[0]:th?maxTotal:Math.abs(list[0]?.a-list[0]?.b):list.length;
  const label=peak?"goals on "+c.matchdays.peak.date+" · "+plural(list.length,"match","matches"):th?plural(list.length,"highest-scoring match","highest-scoring matches")+(distinctScores.length>1?" · "+maxTotal+" goals each":""):big?plural(list.length,"biggest-margin win")+(list.every(r=>Math.min(r.a,r.b)===0)?" · all shutouts":distinctScores.length>1?" · goal margin":""):type==="tight"?"additional one-goal matches":"additional shutout wins";
  return <div className="ss-match-scene"><Head kicker={peak?"THE BIG MATCHDAYS":th?"MATCHDAY THRILLERS":big?"THE MOST DECISIVE SCORELINE":"MATCHDAY RECORDS"}>{beat.headline}</Head><Big {...bigProps} label={label}>{value}</Big>
    <MatchDetails list={list} linked={linked} day={peak}/>
  </div>;
}
const questionMeta={
  attendance:["","calendar","Every time a Baller stepped onto the pitch counted."],
  days:["","calendar","Every matchday made memories."],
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
  fingerprint:["YOUR FOOTBALL FINGERPRINT","profile","Six numbers. One unique style."],
  "season-impact":["ONE SEASON. ONE COMMUNITY.","trophy","Every Baller left a mark."],
};
function Question({beat,year}) {
  const [kicker,motif,caption]=["attendance","days"].includes(beat.editorial.key)?[`GG MATCHDAY · ${year}`, ...questionMeta[beat.editorial.key].slice(1)]:questionMeta[beat.editorial.key]||[`${year} · WRAPPED`,"ball",""];
  return <div className="ss-question"><Marker>{kicker}</Marker><div className="ss-question-art" data-motif={motif} aria-hidden="true"><i/><i/><i/>
    {motif==="ball"?<Ball/>:motif==="duo"?<div className="ss-question-duo"><Jersey letter="?" label=""/><b>+</b><Jersey letter="?" label=""/></div>:motif==="score"?<span className="ss-question-score">? – ?</span>:motif==="streak"?<div className="ss-question-run">{Array.from({length:5},(_,i)=><b style={{"--n":i}} key={i}>?</b>)}</div>:<BallersIcon name={motif}/>}
    </div><h2 className="ss-headline">{beat.headline}</h2><p className="ss-question-caption">{caption}</p><div className="ss-question-signal" aria-hidden="true"><i/><i/><i/></div></div>;
}
function HonourBoard({awards,podiums,linked,Trophy,preview,year}) {
  const [current,setCurrent]=useState(0),award=awards[current], podium=podiums[award.title];
  return <><Head kicker={preview?`${year} · PROVISIONAL HONOURS`:`${year} · THE HALL OF FAME`}>One season.<br/>{awards.length===6?"Six":awards.length} honours.</Head>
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
function Identity({personal,year}) {
  const identity=personal?.archetype;
  return <div className="ss-finale"><Marker>EVERY MATCH MADE YOU</Marker><div className="ss-identity-emblem"><div/><div/><BallersIcon name={identity?"profile":"trophy"}/></div>
    <div className="ss-finale-question">{identity?"So, what kind of Baller were you?":"What's next for Matchday?"}</div><div className="ss-finale-reveal"><span>{identity?`YOUR ${year} IDENTITY`:`BALLERS · ${year+1}`}</span><h2 className="ss-headline">{identity?.title||"See you on the pitch"}</h2><Tip>{identity?.detail||"A new season begins."}</Tip><Rule/><span>{year+1} · SEE YOU ON THE PITCH</span></div>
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

function StreakDates({rows,record,winning,linked,preview,beat}) {
  const own=rows.find(row=>row.mine);
  return <div className="ss-streak-dates">
    <Head kicker={winning?"THE WINNING RUN · THE TIMELINE":"SCORING RUNS · THE TIMELINE"}>{beat.headline}</Head>
    <Tip>{winning?"Win after win.":"Goal after goal."} Every run has a beginning.</Tip>
    <Rule/>
    <div className="ss-match-label">SEASON-BEST {winning?"WINNING":"SCORING"} RUNS · {rows.length}</div>
    <div className="ss-streak-list" tabIndex={0} aria-label={winning?"Winning streak dates":"Scoring streak dates"}>
      {rows.map((row,i)=><div className="ss-streak-date-row" data-mine={row.mine||undefined} key={i} style={{"--n":Math.min(i,10)}}>
        <b>{String(row.rank).padStart(2,"0")}</b>
        <div><span>{row.name}{row.mine?" · YOU":""}</span>
          <small>{row.from===row.to?row.from:row.from+" – "+row.to}{row.active?(preview?" · Still active":" · Unbroken at season end"):""}</small></div>
        <strong>{row.n}<small>{winning?"wins":"games"}</small></strong>
      </div>)}
    </div>
    {linked&&<p className="ss-reel-personal">{own?<><b>YOU · {own.n} {winning?"consecutive wins":"scoring appearances"}</b><span>{own.from===own.to?own.from:own.from+" – "+own.to}</span></>:<>YOU · No {winning?"winning":"scoring"} run this season.</>}</p>}
    <Tip>{plural(Number(record.value),winning?"win":"scoring appearance")} in the community’s longest run. Gaps between appearances do not break a streak.</Tip>
  </div>;
}
function RivalryMatches({sets,linked,beat}) {
  const clubIds=new Set(sets.club.map(r=>r.id)),clasicoIds=new Set(sets.clasico.map(r=>r.id));
  const groups=[
    {label:"EL CLÁSICO",list:sets.clasico.filter(r=>!clubIds.has(r.id))},
    {label:"CLUB MATCHES",list:sets.club.filter(r=>!clasicoIds.has(r.id))},
    {label:"EL CLÁSICO + CLUB",list:sets.clasico.filter(r=>clubIds.has(r.id))},
  ].filter(g=>g.list.length);
  const list=groups.flatMap(g=>g.list);
  return <div className="ss-match-scene ss-rivalry-reel">
    <Head kicker="MORE THAN A MATCH">{beat.headline}</Head>
    <Tip>{plural(list.length,"recorded fixture")} · Rivalries that defined the season.</Tip>
    <div className="ss-match-detail"><Rule/>
      <div className="ss-reel" tabIndex={0} aria-label="Rivalry and club matchday reel">
        {groups.map((g,i)=><section key={g.label} className="ss-rivalry-group"><h3 className="ss-match-label">{g.label} · {g.list.length}</h3>
          <MatchRows list={g.list} linked={linked} offset={groups.slice(0,i).reduce((n,prev)=>n+prev.list.length,0)}/></section>)}
      </div><ReelContribution list={list} linked={linked}/>
    </div>
  </div>;
}

const impactDescriptions={matches:"you played",goals:"you scored",assists:"you created","clean-sheets":"you helped keep"};
function SeasonImpact({rows,linked,NumberReveal,reduced,year}) {
  const contribution=rows.filter(r=>r.key==="goals"||r.key==="assists").reduce((n,r)=>n+(r.own??0),0);
  return <div className="ss-impact-scene">
    <Head kicker={`${year} · ONE COMMUNITY`}>A season of impact</Head>
    <Tip>Everyone played a part.</Tip>
    <div className="ss-impact-rings">{rows.map((row,i)=><div className="ss-impact-stat" key={row.key} style={{"--n":i}}>
      <div className="ss-impact-circle">
        <svg viewBox="0 0 100 100" aria-hidden="true">
          <circle className="ss-impact-track" cx="50" cy="50" r="47"/>
          <circle className="ss-impact-community" cx="50" cy="50" r="47" pathLength="100"/>
          {linked&&row.own!==null&&<circle className="ss-impact-share" cx="50" cy="50" r="42" pathLength="100" style={{"--share":row.total?Math.min(100,row.own/row.total*100):0}}/>}
        </svg>
        <span className="ss-impact-label">{row.label}</span>
        <strong className="ss-impact-total"><NumberReveal value={row.total} reduced={reduced}/></strong>
        <span className="ss-impact-unit">community</span>
        {linked&&row.own!==null&&<span className="ss-impact-own"><b>{row.own}</b> {impactDescriptions[row.key]}</span>}
      </div>
    </div>)}</div>
    <div className="ss-impact-close"><Rule/>{linked?<Tip><b>{contribution} direct goal contributions</b><br/>Your part of the season.</Tip>:<Tip>One season. A whole community.</Tip>}</div>
  </div>;
}
const radarPoint=(i,ratio=1)=>{
  const angle=-Math.PI/2+i*Math.PI/3;
  return [180+90*ratio*Math.cos(angle),150+90*ratio*Math.sin(angle)];
};
const radarPoints=(ratios)=>ratios.map((v,i)=>radarPoint(i,v).map(n=>n.toFixed(2)).join(",")).join(" ");
function RadarSeries({axes,metric}) {
  const values=axes.map(a=>a[metric]===null?null:Math.min(1,Math.max(0,a[metric]/a.scale)));
  const points=values.map((v,i)=>v===null?null:radarPoint(i,v));
  return <g className={"ss-radar-series ss-radar-"+metric}>
    {values.every(v=>v!==null)?<polygon points={radarPoints(values)}/>:points.map((p,i)=>{
      const next=points[(i+1)%points.length];
      return p&&next?<line key={i} x1={p[0]} y1={p[1]} x2={next[0]} y2={next[1]}/>:null;
    })}
    {points.map((p,i)=>p?<circle key={i} cx={p[0]} cy={p[1]} r="2.8"/>:null)}
  </g>;
}
const radarValue=(a,k)=>a[k]===null?"N/A":a.unit==="percent"?Math.round(a[k])+"%":a[k].toFixed(2);
const radarLabelPoints=[[180,14],[294,80],[294,201],[180,263],[66,201],[66,80]];
function FootballFingerprint({fingerprint,personal}) {
  const {axes,edge}=fingerprint, best=axes.find(a=>a.key===edge);
  const edgeName={goals:"finishing",assists:"creating chances",offensive:"attacking",defensive:"defending",wins:"winning",attendance:"showing up"}[edge];
  const detail=edge==="wins"?personal.wins+" wins from "+personal.matches+" appearances.":best?radarValue(best,"value")+" vs "+radarValue(best,"mean")+" community mean.":null;
  return <div className="ss-fingerprint">
    <Head kicker="YOUR FOOTBALL FINGERPRINT">The shape of your game</Head>
    <Tip>Six numbers. One unique style.</Tip>
    <svg className="ss-radar" viewBox="0 0 360 300" role="img" aria-label={axes.map(a=>a.label+": you "+radarValue(a,"value")+", community mean "+radarValue(a,"mean")).join("; ")}>
      <g className="ss-radar-grid">
        {[.25,.5,.75,1].map(r=><polygon key={r} points={radarPoints(Array(6).fill(r))}/>)}
        {axes.map((a,i)=>{const [x,y]=radarPoint(i);return <line key={a.key} x1="180" y1="150" x2={x} y2={y}/>})}
      </g>
      <RadarSeries axes={axes} metric="mean"/><RadarSeries axes={axes} metric="value"/>
      {axes.map((a,i)=>{const [x,y]=radarLabelPoints[i];return <g key={a.key} className="ss-radar-axis" style={{"--n":i}}>
        <text className="ss-radar-label" x={x} y={y}>{a.label.toUpperCase()}</text>
        <text className="ss-radar-own-value" x={x} y={y+20}>{radarValue(a,"value")}</text>
        <text className="ss-radar-mean-value" x={x} y={y+33}>avg {radarValue(a,"mean")}</text>
      </g>})}
    </svg>
    <div className="ss-radar-legend"><span><i/>Community mean</span><span><i/>You</span></div>
    <div className="ss-radar-close"><Rule/>{edgeName?<><strong>Your strongest edge: {edgeName}.</strong><Tip>{detail}</Tip></>:<Tip>Every season shapes your game.</Tip>}
      <small>Goal and assist rates scaled to the season high · ratings /10 · percentages /100 · N/A if unavailable.</small></div>
  </div>;
}
function SweepPlayer({row,topCount,topTies,linked,bigProps}) {
  const record=row.count===topCount;
  return <div className="ss-match-scene ss-sweep-player">
    <Head kicker={record?(topTies>1?"JOINT COMMUNITY RECORD":"COMMUNITY RECORD HOLDER"):"THE FIVE-GOAL FEAT"}>All five. One Baller.</Head>
    <div className="ss-5balls">{Array.from({length:5},(_,i)=><Ball key={i} style={{"--n":i}}/>)}</div>
    <div className="ss-sweep-name">{row.name}{row.mine&&<span>YOU</span>}</div>
    <Big {...bigProps} label={row.count===1?"five-goal solo sweep":"five-goal solo sweeps"}>{row.count+"×"}</Big>
    <MatchDetails list={row.matches} linked={linked} label="THE FIVE-GOAL MATCHDAY REEL"/>
  </div>;
}

// Server owns all ranked totals; this component only presents the
// approved visual sequence. No live DB requests or guessed winners.
export default function WrappedEditorialBeat({beat,story,reduced,replay,communityName,HonourTrophy,NumberReveal,preview,year=2026}) {
  const model=story.model,c=story.community,p=story.personal,linked=Boolean(p);
  const r=model.rankings, top=key=>r[key].filter(x=>x.rank===1), topNames=key=>maxName(top(key)), rank=key=>r[key].find(x=>x.mine)?.rank;
  const rankText=key=>rank(key)?"Rank "+rank(key):"No recorded appearances";
  const month=model.month,scoring=model.scoring,winning=model.winning,hat=model.hat,duo=p?.bestTeammate,op=model.opponents,mine=model.ownResults;
  const key=beat.editorial.key;
  const bigProps={NumberReveal,reduced};
  // Component identity remains stable across counter paints: the timeline
  // keys each reveal independently; avoid nested component definitions.
  const big=(value,label)=><Big {...bigProps} label={label}>{value}</Big>;
  const seasonKicker=(communityName||"GG Matchday")+" · "+year;
  let body;
  if(beat.editorial.phase==="question")body=<Question beat={beat} year={year}/>;
  else switch(key) {
    case "attendance":
      body=<><Head kicker={seasonKicker}>{beat.headline}</Head><PitchMotif/>{big(c.matches,"community matches played")}<Tip>One season. One community. {plural(c.players,"Baller")}.</Tip>
        <RecordHolder names={topNames("matches")} label={(top("matches")[0]?.n??0)+" APPEARANCES · MOST ACTIVE"}/>
        {linked&&<><Rule/><Compare value={outOf(p.matches,c.matches)} label="matches you played" detail={rankText("matches")+" · "+pct(p.matches,c.matches)+"% of the season"}/></>}</>;break;
    case "days":
      body=<><Head kicker={seasonKicker}>{beat.headline}</Head>{big(c.matchdays.count,"community matchdays")}<Tip>{plural(c.matches,"match","matches")} across different days on the pitch.</Tip>{linked&&<><Rule/><Compare value={outOf(model.ownDays,c.matchdays.count)} label="matchdays you joined"/></>}</>;break;
    case "impact":
      body=<><Head kicker="THE SEASON IN NUMBERS">{beat.headline}</Head><div className="ss-split"><div><strong>{c.goals}</strong><span>community goals</span><BallersIcon name="football"/></div><div><strong>{c.recordedAssists}</strong><span>recorded assists</span><BallersIcon name="boot"/></div></div>
        <div className="ss-community-leaders"><div><b>{top("goals")[0]?.n??0}</b><span>{top("goals")[0]?.n>0?topNames("goals")+" · most goals":"No credited goals"}</span></div><div><b>{top("assists")[0]?.n??0}</b><span>{top("assists")[0]?.n>0?topNames("assists")+" · most assists":"No recorded assists"}</span></div></div>
        {linked&&<><Rule/><div className="ss-double-compare"><Compare value={String(p.goals)} label="your goals" detail={rankText("goals")}/><Compare value={String(p.assists)} label="your assists" detail={rankText("assists")}/></div><Tip><b>{p.goalContributions??p.goals+p.assists} direct contributions</b> from you.</Tip>{replay&&p.peakContributionDay&&<Tip>Personal peak day: {p.peakContributionDay.date} · {plural(p.peakContributionDay.goals,"goal")} and {plural(p.peakContributionDay.assists,"assist")}.</Tip>}</>}</>;break;
    case "rhythm": {
      const max=Math.max(1,...month.items.map(r=>Number(r.value)));
      const tied=month.items.filter(r=>Number(r.value)===max);
      body=<><Head kicker="MATCHDAY RHYTHM">{beat.headline}</Head><div className="ss-bigword">{tied.map(r=>r.detail||r.label).join(" · ")}</div>{big(max,tied.length>1?"community matches each":"community matches")}<div className="ss-chart compact" data-many={month.items.length>6||undefined} style={{"--ss-columns":Math.min(6,month.items.length)}}>{month.items.map((row,i)=><div key={row.label}><div className="ss-chart-bars" style={{"--n":i}}><div style={{"--h":Number(row.value)/max*100+"%"}}><span>{row.value}</span></div>{linked&&<div data-mine style={{"--h":Number(row.personal||0)/max*100+"%"}}><span>{row.personal||0}</span></div>}</div><span>{row.label}</span></div>)}</div>
        <p className="ss-legend"><i/> Community {linked&&<><i/> You</>}</p><Compare show={linked&&!!month.personal} value={month.personal?.value.replace("/"," out of ")} label={month.personal?.label.toLowerCase()}/></>;break;
    }
    case "matchday":case "thriller":case "margin":case "tight":case "shutouts":
      body=<MatchScene type={key==="matchday"?"peak":key==="thriller"?"highest":key==="margin"?"biggest":key} c={c} model={model} linked={linked} beat={beat} bigProps={bigProps}/>;break;
    case "rare":
      body=<><Head kicker="THE FIVE-GOAL FEAT">{beat.headline}</Head><div className="ss-5balls">{Array.from({length:5},(_,i)=><Ball key={i} style={{"--n":i}}/>)}</div>{big(c.cleanSweeps.count,"five-goal solo sweeps")}<Tip>{plural(c.cleanSweeps.playerCount,"Baller")} scored every goal in a five-goal win.</Tip><Compare show={linked&&!!model.clean?.personal} value={model.clean?.personal?.value} label="your five-goal sweeps"/>{!model.sweepPlayers&&<Ranking rows={model.clean?.groups?.[0]?.rows} label="Full clean sweep ranking"/>}</>;break;
    case "rare-player": {
      const topCount=model.sweepPlayers.at(-1).count;
      body=<SweepPlayer row={model.sweepPlayers[beat.editorial.playerIndex]} topCount={topCount} topTies={model.sweepPlayers.filter(row=>row.count===topCount).length} linked={linked} bigProps={bigProps}/>;break;
    }
    case "fingerprint": body=<FootballFingerprint fingerprint={model.fingerprint} personal={p}/>;break;
    case "season-impact": body=<SeasonImpact year={year} rows={model.seasonImpact} linked={linked} {...bigProps}/>;break;
    case "hat":
      body=<><Head kicker="THE THREE-GOAL CLUB">{beat.headline}</Head>{big(hat.groups[0].rows[0].value,"Most 3+ goal performances")}<RecordHolder names={maxName(hat.groups[0].rows.filter(x=>x.rank===1),"label")}/><div className="ss-5balls">{Array.from({length:3},(_,i)=><Ball key={i} style={{"--n":i}}/>)}</div><Tip>{plural(c.hatTricks.count,"performance")} across {plural(c.hatTricks.playerCount,"player")}.</Tip><Compare show={linked} value={p?.threeGoalMatches} label="your 3+ goal performances" detail={hat.personal?.detail}/><Ranking rows={hat.groups[0].rows} label="Full 3+ goal ranking"/></>;break;
    case "scoring-streak":case "winning-streak":
      body=<StreakRecord record={key==="scoring-streak"?scoring:winning} winning={key==="winning-streak"} linked={linked} beat={beat} bigProps={bigProps}/>;break;
    case "scoring-dates":case "winning-dates": {
      const wins=key==="winning-dates";
      body=<StreakDates rows={model.streakTimelines[wins?"winning":"scoring"]} record={wins?winning:scoring} winning={wins} linked={linked} preview={preview} beat={beat}/>;break;
    }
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
    case "rivalry-matches": body=<RivalryMatches sets={model.matchSets} linked={linked} beat={beat}/>;break;
    case "board": body=<HonourBoard year={year} awards={c.awards} podiums={model.podiums} linked={linked} Trophy={HonourTrophy} preview={preview}/>;break;
    case "identity": body=<Identity personal={p} year={year}/>;break;
    default: body=<Head kicker={`BALLERS · ${year}`}>{beat.headline}</Head>;
  }
  return <div className={"ss-main "+(key==="board"?"ss-board":key==="identity"?"ss-identity":beat.editorial.phase==="question"?"ss-question-main":"")}>{body}</div>;
}
