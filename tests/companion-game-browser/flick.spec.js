import { test, expect } from "@playwright/test";
import { newFlickMatch, advanceFlick, validShot } from "../../shared/flickFootball.js";

async function openArcade(page, gold=false) {
  await page.setViewportSize({width:390,height:844});
  await page.goto("/tests/companion-game-browser/fixture.html"+(gold?"?theme=gold":""));
  const actor=page.locator(".gg-companion-token");
  await expect(actor).toBeVisible();
  const rect=await actor.boundingBox(),client=await page.context().newCDPSession(page);
  await client.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x:Math.round(rect.x+rect.width/2),y:Math.round(rect.y+rect.height/2)}]});
  await expect(actor).toHaveAttribute("aria-expanded","true");
  const icon=await page.locator('.gg-companion-touch-menu [data-companion-action="games"] circle').boundingBox();
  await client.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{x:Math.round(icon.x+icon.width/2),y:Math.round(icon.y+icon.height/2)}]});
  await expect(actor.locator("..")).toHaveAttribute("data-menu-direction","games");
  await client.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
  const chooser=page.getByRole("dialog",{name:"Companion games"});
  await expect(chooser.getByRole("button",{name:/INFERNO KEEP-UP/})).toBeVisible();
  await expect(chooser.getByRole("button",{name:/FLICK FOOTBALL/})).toBeVisible();
  return {chooser,actor,client};
}
for(const gold of [false,true]){
 test(`Flick chooser, touch shot, completed record, return ${gold?"gold":"dark"}`,async({page},info)=>{
  await page.emulateMedia({reducedMotion:"reduce"});
  const id="fixture-flick",state=newFlickMatch();state.scores=[2,0];
  state.ball={x:160,y:52};state.pieces[0]={...state.pieces[0],x:160,y:90};
  let current=null,shots=0;
  const snapshot=()=>({...current,serverNow:Date.now()});
  await page.route("**/api/**",r=>{
    const path=new URL(r.request().url()).pathname;
    if(path.endsWith("/flick/lobby"))return r.fulfill({json:{players:[],matches:[]}});
    if(path.endsWith("/flick/solo")){
      current={id,mode:"solo",status:"active",practice:false,names:["You","CPU"],side:0,state,events:[],seq:0,readyAt:Date.now()-100,deadline:Date.now()+15_000,saved:false};
      return r.fulfill({json:snapshot()});
    }
    if(path.endsWith("/shot")){
      const body=r.request().postDataJSON();assertValid(body);
      const result=advanceFlick(current.state,body.shot);shots++;
      current={...current,state:result.state,seq:1,status:"complete",saved:true,events:[{...result.event,seq:1,duration:result.duration}]};
      return r.fulfill({json:snapshot()});
    }
    if(path.endsWith("/flick/match/"+id))return r.fulfill({json:snapshot()});
    if(path.endsWith("/flick/leaderboard"))return r.fulfill({json:{own:{wins:18,losses:4,rank:1},entries:[{rank:1,name:"You",wins:18,losses:4,isYou:true}]}});
    return r.fulfill({json:[]});
  });
  function assertValid(body){expect(body.seq).toBe(0);expect(validShot(body.shot,current.state)).toBe(true);}
  const {chooser,actor,client}=await openArcade(page,gold);
  await page.screenshot({path:info.outputPath("flick-chooser.png")});
  await chooser.getByRole("button",{name:/FLICK FOOTBALL/}).click();
  const game=page.getByRole("dialog",{name:"Flick Football"});
  await expect(game.getByRole("button",{name:"SOLO ›"})).toBeVisible();
  await expect(game).toHaveAttribute("data-gold",String(gold));
  await game.getByRole("button",{name:"SOLO ›"}).click();
  await expect(game.locator(".gg-flick-disc")).toHaveCount(6);
  await expect(game.locator(".gg-flick-score strong")).toHaveText("2 : 0");
  await page.screenshot({path:info.outputPath("flick-active.png")});
  const piece=await game.locator('[data-disc="0"]').boundingBox(),x=Math.round(piece.x+piece.width/2),y=Math.round(piece.y+piece.height/2);
  // Pull downward to shoot upward.
  await client.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x,y}]});
  await client.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{x,y:y+110}]});
  await client.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
  await expect(game.getByRole("table",{name:"Solo standings"})).toBeVisible({timeout:10000});
  await expect(game.getByText("18–4",{exact:true}).first()).toBeVisible();
  expect(shots).toBe(1);
  await page.screenshot({path:info.outputPath("flick-results.png")});
  await game.getByRole("button",{name:"RETURN TO BALLERS",exact:true}).click();
  await expect(game).toHaveCount(0);await expect(actor).toBeVisible();
  await expect.poll(()=>page.evaluate(()=>document.getElementById("root").inert)).toBe(false);
  await client.detach();
 });
}

test("Flick 1v1 lobby receives a challenge and opens the opponent's own end of the table",async({page},info)=>{
  await page.emulateMedia({reducedMotion:"reduce"});
  const state=newFlickMatch();
  let match={id:"fixture-duel",mode:"duel",status:"invited",practice:false,names:["Richu","You"],side:1,
    opponentId:"fixture-other",state,events:[],seq:0,readyAt:Date.now(),deadline:Date.now()+90_000,saved:false};
  const snap=()=>({...match,serverNow:Date.now()});
  await page.route("**/api/**",r=>{
    const path=new URL(r.request().url()).pathname;
    if(path.endsWith("/flick/lobby"))return r.fulfill({json:{players:[{id:"fixture-other",name:"Richu"}],matches:[snap()]}});
    if(path.endsWith("/accept")){match={...match,status:"active",seq:1,readyAt:Date.now()-10,deadline:Date.now()+15_000};return r.fulfill({json:snap()});}
    if(path.endsWith("/flick/match/fixture-duel"))return r.fulfill({json:snap()});
    if(path.endsWith("/leave")){match={...match,status:"cancelled",seq:2};return r.fulfill({json:snap()});}
    return r.fulfill({json:[]});
  });
  const {chooser,client}=await openArcade(page);
  await chooser.getByRole("button",{name:/FLICK FOOTBALL/}).click();
  const game=page.getByRole("dialog",{name:"Flick Football"});
  await game.getByRole("button",{name:"1V1 ›"}).click();
  await expect(game.getByText("Challenge received")).toBeVisible();
  await page.screenshot({path:info.outputPath("flick-lobby.png")});
  await game.getByRole("button",{name:"ACCEPT"}).click();
  await expect(game.getByText("OPPONENT TURN")).toBeVisible();
  const own=await game.locator('[data-disc="3"]').boundingBox(),other=await game.locator('[data-disc="0"]').boundingBox();
  expect(own.y).toBeGreaterThan(other.y);
  await game.getByRole("button",{name:"LEAVE MATCH"}).click();
  await expect(game.getByRole("button",{name:"SOLO ›"})).toBeVisible();
  await client.detach();
});

test("Flick practice pass locks receiving coin, fixes board geometry and rankings are empty",async({page},info)=>{
  await page.emulateMedia({reducedMotion:"no-preference"});
  const state=newFlickMatch();
  state.pieces=state.pieces.map((p,i)=>({...p,x:[160,160,250,40,40,40][i],y:[350,220,380,70,150,230][i]}));
  state.ball={x:160,y:310};
  let current,shots=0;
  const snapshot=()=>({...current,serverNow:Date.now()});
  await page.route("**/api/**",r=>{
    const path=new URL(r.request().url()).pathname;
    if(path.endsWith("/flick/solo")){
      current={id:"practice-pass",mode:"solo",status:"active",practice:true,names:["You","CPU"],side:0,state,events:[],seq:0,readyAt:Date.now()-100,deadline:Date.now()+15_000,saved:false};
      return r.fulfill({json:snapshot()});
    }
    if(path.endsWith("/shot")){
      const body=r.request().postDataJSON();
      expect(body.seq).toBe(shots);expect(validShot(body.shot,current.state)).toBe(true);
      const result=advanceFlick(current.state,body.shot);shots++;
      if(shots===1){expect(result.event.passTo).toBe(1);expect(result.state.turn).toBe(0);}
      current={...current,state:result.state,seq:shots,readyAt:Date.now()-10,deadline:Date.now()+15_000,events:[{...result.event,seq:shots,duration:result.duration}]};
      return r.fulfill({json:snapshot()});
    }
    if(path.endsWith("/flick/match/practice-pass"))return r.fulfill({json:snapshot()});
    if(path.endsWith("/leave"))return r.fulfill({json:{...snapshot(),status:"cancelled"}});
    if(path.endsWith("/flick/leaderboard"))return r.fulfill({json:{own:null,entries:[],rankingEnabled:false}});
    return r.fulfill({json:[]});
  });
  const {chooser,client}=await openArcade(page);
  await chooser.getByRole("button",{name:/FLICK FOOTBALL/}).click();
  const game=page.getByRole("dialog",{name:"Flick Football"});
  await expect(game.getByText("TESTING MODE · SCORES NOT SAVED")).toBeVisible();
  await game.getByRole("button",{name:"COMMUNITY LEADERBOARD"}).click();
  await expect(game.getByText("Rankings paused for testing.")).toBeVisible();
  await game.getByRole("button",{name:"BACK TO GAME ›"}).click();
  await game.getByRole("button",{name:"SOLO ›"}).click();
  async function flick(id,delta){
    await expect(game.getByText(/Pull back to aim|Flick the highlighted coin/)).toBeVisible();
    const p=await game.locator('[data-disc="'+id+'"]').boundingBox(),x=Math.round(p.x+p.width/2),y=Math.round(p.y+p.height/2);
    await client.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x,y}]});
    await client.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{x,y:y+delta}]});
    await client.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
  }
  const board=game.locator(".gg-flick-board");
  const rectBefore=await board.boundingBox();
  const checkBoard=async()=>{ const next=await board.boundingBox();for(const axis of ["x","y","width","height"])expect(Math.abs(next[axis]-rectBefore[axis])).toBeLessThan(.55); };
  await flick(0,55);
  await expect.poll(()=>shots).toBe(1);
  await checkBoard();
  await expect(game.locator('[data-disc="1"]')).toHaveAttribute("data-receiver","true");
  await expect(game.getByText("Flick the highlighted coin.")).toBeVisible();
  await checkBoard();
  await page.screenshot({path:info.outputPath("flick-pass-receiver.png")});
  await flick(0,45);
  await page.waitForTimeout(200);
  expect(shots).toBe(1);
  await flick(1,45);
  await checkBoard();
  await expect.poll(()=>shots).toBe(2);
  await game.getByRole("button",{name:"LEAVE MATCH"}).click();
  await expect(game.getByRole("button",{name:"SOLO ›"})).toBeVisible();
  await client.detach();
});
