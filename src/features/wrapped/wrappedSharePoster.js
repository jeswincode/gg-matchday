// The export is deliberately a whitelist of the displayed season's aggregate
// fields and the active viewer's own stats, never a dump of the recap object.
const number = value => typeof value === "number" && Number.isFinite(value) && value >= 0;
const text = value => typeof value === "string" ? value.trim().slice(0, 160) : "";
const metric = (label, value, precision) => ({
  label, value: number(value) ? precision === undefined ? String(value) : value.toFixed(precision) : "—",
});
const optionalMetric = (label, value, precision) => number(value) ? [metric(label, value, precision)] : [];

export function wrappedShareModel(data, communityName) {
  const c = data.community || {};
  const p = data.personal;
  const linked = Boolean(p && text(p.name));
  const ownPerfect = data.editorial?.model?.rankings?.perfect?.find(row => row.mine === true)?.n;
  const sweepRows=data.editorial?.model?.sweepPlayers;
  const compactSweepRows=c.cleanSweeps?.players;
  // The editorial list is complete; the compact legacy sample may be capped.
  // Never equate a missing capped player with zero, and never use clean sheets
  // in place of clean sweeps (they are different Ballers achievements).
  const ownSweeps=Array.isArray(sweepRows) ? sweepRows.find(row=>row.mine===true)?.count??0 :
    Array.isArray(compactSweepRows) ? compactSweepRows.find(row=>row.playerId===p?.playerId)?.count ??
      (compactSweepRows.length===c.cleanSweeps.playerCount?0:null) : c.cleanSweeps?.count===0 ? 0 : null;
  const own = linked ? [
    metric("Appearances", p.matches), metric("Goals", p.goals), metric("Assists", p.assists),
    metric("Wins", p.wins), metric("Draws", p.draws), metric("Losses", p.losses),
    metric("POTM awards", p.potm), metric("Clean sheets", p.cleanSheets),
    ...(number(p.ggRating) ? [metric("GG rating", p.ggRating, 2)] : [metric("Average rating", p.averageRating, 2)]),
    ...optionalMetric("Scoring streak", p.longestScoringStreak), ...optionalMetric("Winning streak", p.winningRun?.count),
    ...optionalMetric("Clean sweeps", ownSweeps), ...optionalMetric("Perfect 10s", ownPerfect),
  ] : [];
  const community = [
    metric("Matches", c.matches), metric("Goals", c.goals),
    metric("Assists", c.recordedAssists), metric("Players", c.players),
    ...(!linked ? [
      ...optionalMetric("Matchdays", c.matchdays?.count), ...optionalMetric("El Clásico", c.clasicoMatches),
      ...optionalMetric("Club matches", c.clubMatches), ...optionalMetric("Clean sweeps", c.cleanSweeps?.count),
      ...optionalMetric("Shutout wins", c.shutoutWins), ...optionalMetric("One-goal games", c.oneGoalMatches),
    ] : []),
  ];
  return {
    year: data.year, communityName: text(communityName) || "Ballers",
    linked, name: linked ? text(p.name) : text(communityName) || "Community",
    archetype: linked ? text(p.archetype?.title) : "ONE COMMUNITY. ONE SEASON.",
    own, community,
    contributions: linked && number(p.goals) && number(p.assists) ? String(p.goals+p.assists) : "—",
    honours: linked && Array.isArray(p.awards) ? p.awards.filter(a => !a.provisional).map(a => text(a.title)).filter(Boolean).slice(0, 6) : [],
  };
}

export const WRAPPED_CARD_WIDTH = 1080;
export const WRAPPED_CARD_HEIGHT = 1350;

// The approved Floodlight Editorial poster uses large compressed, angled
// display typography instead of a dashboard of metric boxes. The artwork is
// text-free; all type and season numbers are drawn from the current model.
const DISPLAY = '800 200px "Ballers Display", "Arial Narrow", sans-serif';
const INK = "#faf5e8";
function cover(ctx, image, x, y, w, h) {
  const scale=Math.max(w/image.naturalWidth,h/image.naturalHeight);
  const sw=w/scale,sh=h/scale;
  ctx.drawImage(image,(image.naturalWidth-sw)/2,(image.naturalHeight-sh)/2,sw,sh,x,y,w,h);
}
function italic(ctx,value,x,y,width,height,{color=INK,tilt=0,stretch=false,skew=.16,weight=1.35}={}) {
  if (!value) return;
  ctx.save();
  ctx.font=DISPLAY;
  const m=ctx.measureText(value);
  const ascent=m.actualBoundingBoxAscent||144, descent=m.actualBoundingBoxDescent||0;
  const sy=height/Math.max(1,ascent+descent);
  const sx=Math.max(.05,Math.min((width-skew*height-7)/Math.max(1,m.width),stretch?sy*1.7:sy*1.02));
  ctx.translate(x,y+ascent*sy);
  ctx.rotate(tilt);
  ctx.transform(sx,0,-skew*sy,sy,0,0);
  ctx.fillStyle=color;ctx.strokeStyle=color;
  ctx.lineWidth=weight;ctx.lineJoin="round";
  ctx.fillText(value,m.actualBoundingBoxLeft||0,0);ctx.strokeText(value,m.actualBoundingBoxLeft||0,0);
  ctx.restore();
}
function slash(ctx,x,y,width,height,accent) {
  ctx.beginPath();ctx.moveTo(x,y+height);ctx.lineTo(x+width,y);
  ctx.lineTo(x+width*.84,y+height*.64);ctx.lineTo(x,y+height+7);ctx.closePath();
  ctx.fillStyle=accent;ctx.fill();
}
function nameTitle(ctx,name){
  const value=name.toUpperCase().trim();
  if(value.length>18&&value.includes(" ")){
    const words=value.split(/\s+/);
    let split=1,score=Infinity;
    for(let i=1;i<words.length;i++){
      const d=Math.abs(words.slice(0,i).join(" ").length-words.slice(i).join(" ").length);
      if(d<score){score=d;split=i;}
    }
    italic(ctx,words.slice(0,split).join(" "),53,150,735,110,{tilt:-.045,stretch:true,weight:2.4});
    italic(ctx,words.slice(split).join(" "),53,275,735,110,{tilt:-.045,stretch:true,weight:2.4});
    return;
  }
  italic(ctx,value,48,151,746,248,{tilt:-.055,stretch:true,weight:2.5});
}
const entries=rows=>Object.fromEntries(rows.map(row=>[row.label,row.value]));
const join=values=>values.filter(Boolean).join("  ·  ");
const stat=(rows,key,label=key)=>rows[key]!=null?`${rows[key]} ${label.toUpperCase()}`:null;
const shortHonour=title=>title.replace(/^Best Offensive Player$/i,"Best Offensive").replace(/^Best Defensive Player$/i,"Best Defensive");
function fallbackArtwork(ctx,art,ball,gold){
  ctx.fillStyle="#09080f";ctx.fillRect(0,0,1080,1350);
  if(art?.naturalWidth){cover(ctx,art,0,0,1080,1350);ctx.fillStyle="#09080fb0";ctx.fillRect(0,0,1080,1350);}
  if(ball?.naturalWidth){
    ctx.save();
    if(gold&&"filter" in ctx)ctx.filter="hue-rotate(135deg) saturate(.75) brightness(1.65)";
    ctx.drawImage(ball,650,235,830,830);
    ctx.restore();
  }
}

export function drawWrappedShareCard(canvas,model,{gold=false,art,ball,poster}={}){
  canvas.width=WRAPPED_CARD_WIDTH;canvas.height=WRAPPED_CARD_HEIGHT;
  const ctx=canvas.getContext("2d");
  if(!ctx)throw new Error("Canvas couldn't be created.");
  const accent=gold?"#e9b54d":"#ab3dff";
  if(poster?.naturalWidth)cover(ctx,poster,0,0,1080,1350);
  else fallbackArtwork(ctx,art,ball,gold);
  // A slight left ink scrim maintains legibility of unusually long names and
  // large season values without obscuring the floodlights or carbon-fibre ball.
  if(!poster?.naturalWidth){
    const shade=ctx.createLinearGradient(0,0,890,0);
    shade.addColorStop(0,"#09070b6a");shade.addColorStop(.59,"#09070b38");shade.addColorStop(1,"#09070b00");
    ctx.fillStyle=shade;ctx.fillRect(0,0,1080,1350);
  }

  italic(ctx,"BALLERS.",73,32,290,48,{stretch:true,weight:2.2});
  if(!poster?.naturalWidth) slash(ctx,69,119,130,8,accent);
  nameTitle(ctx,model.name);
  italic(ctx,`${model.year} WRAPPED`,54,426,650,112,{tilt:-.075,stretch:true,weight:1.8});
  if(!poster?.naturalWidth) slash(ctx,-6,489,665,75,accent);

  const own=entries(model.own),community=entries(model.community);
  const mainValue=model.linked?model.contributions:community.Matches;
  italic(ctx,mainValue??"—",47,588,308,278,{stretch:true,weight:2.8});
  if(model.linked){
    italic(ctx,"GOAL",359,641,280,82,{stretch:false,weight:1.5});
    italic(ctx,"CONTRIBUTIONS",342,746,420,77,{stretch:true,weight:1.5});
  }else{
    italic(ctx,"MATCHES",345,641,405,85,{stretch:true,weight:1.5});
    italic(ctx,"ON THE RECORD",345,746,420,70,{stretch:true,weight:1.5});
  }
  if(!poster?.naturalWidth) slash(ctx,345,822,365,24,accent);

  const goals=model.linked?own.Goals:community.Goals,assists=model.linked?own.Assists:community.Assists;
  italic(ctx,goals??"—",50,894,162,122,{stretch:true,weight:2});
  italic(ctx,"GOALS",222,934,136,50,{stretch:true});
  ctx.strokeStyle=accent;ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(359,1020);ctx.lineTo(395,892);ctx.stroke();
  italic(ctx,assists??"—",393,894,165,122,{stretch:true,weight:2});
  italic(ctx,"ASSISTS",563,934,172,50,{stretch:true});

  const rows=model.linked?[
    join([stat(own,"Appearances","matches"),stat(own,"Wins"),stat(own,"Draws"),stat(own,"Losses")]),
    join([stat(own,"POTM awards","POTM"),stat(own,"GG rating")||stat(own,"Average rating"),stat(own,"Clean sheets"),stat(own,"Perfect 10s")]),
    join([stat(own,"Winning streak","win streak"),stat(own,"Scoring streak"),stat(own,"Clean sweeps")]),
  ]:[
    join([stat(community,"Players"),stat(community,"Matchdays"),stat(community,"Club matches")]),
    join([stat(community,"El Clásico","El Clásico matches"),stat(community,"Clean sweeps"),stat(community,"Shutout wins")]),
    stat(community,"One-goal games"),
  ];
  rows.forEach((row,i)=>italic(ctx,row,57,1039+i*39,953,27,{weight:1.2,skew:.12}));
  const honours=model.honours.map(shortHonour).join("  ·  ").toUpperCase();
  if(honours) italic(ctx,honours,53,1173,965,39,{color:"#eacb81",weight:1.5,skew:.12});
  else italic(ctx,"SEE YOU ON THE PITCH.",53,1173,965,39,{color:"#eacb81",weight:1.5});
  ctx.fillStyle=accent;ctx.fillRect(55,1238,970,5);
  const footerName=model.communityName.toUpperCase();
  italic(ctx,footerName,53,1268,238,27,{stretch:false,weight:1.4});
  ctx.strokeStyle=accent;ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(276,1306);ctx.lineTo(300,1263);ctx.stroke();
  const footer=join([stat(community,"Matches"),stat(community,"Goals"),stat(community,"Assists"),stat(community,"Players")]);
  italic(ctx,footer,315,1272,704,23,{skew:.11,weight:1.2});
  return canvas;
}
