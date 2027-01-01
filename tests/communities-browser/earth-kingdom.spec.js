import { randomUUID } from "node:crypto";
import { test, expect } from "@playwright/test";
import { communityWorldReleaseStatus, COMMUNITY_WORLD_RELEASE_AT } from "../../shared/communityWorldRelease.js";

const api="http://127.0.0.1:5000/api";
const ownerId="65a000000000000000000700";
const memberId="65a000000000000000000701";
const headers=id=>({"X-E2E-Test-Token":"gg-matchday-e2e-only-secret","X-E2E-Test-Role":"viewer","X-E2E-Test-Player-Id":id});
test("An actual kingdom is founded only after a second approved member joins",async({page,request,isMobile})=>{
  test.setTimeout(120_000);
  const key=randomUUID();
  const owner=headers(ownerId),member=headers(memberId);
  for(const [label,id,auth] of [["Owner",ownerId,owner],["Member",memberId,member]]){
    const response=await request.patch(api+"/communities/me",{headers:auth,data:{username:"earth_"+id,displayName:"Earth "+label}});
    expect(response.ok()).toBe(true);
  }
  const created=await request.post(api+"/communities/",{headers:{...owner,"Idempotency-Key":key},data:{name:"Kingdom "+key.slice(0,8)}});
  expect(created.status()).toBe(201);
  const {id,brand}=await created.json();
  const workspace=api+"/workspaces/"+id+"/world";
  const href="/?"+new URLSearchParams({community:id,tab:"home",e2eRole:"viewer",e2ePlayerId:ownerId});
  if(isMobile)await page.setViewportSize({width:320,height:480});
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.route("**/api/community-world/status",route=>route.fulfill({json:communityWorldReleaseStatus(COMMUNITY_WORLD_RELEASE_AT)}));
  async function open(){
    await page.goto(href);
    await page.getByRole("button",{name:/Open Community World/}).first().click();
    return page.getByRole("dialog",{name:"Ballers Earth"});
  }
  const locked=await open();
  await expect(locked.getByText(/Invite at least 2 community members/)).toBeVisible();
  await expect(locked.getByRole("button",{name:"Found your kingdom"})).toHaveCount(0);
  expect((await request.post(workspace+"/room",{headers:owner,data:{}})).status()).toBe(403);

  const invitation=await request.post(api+"/communities/"+id+"/invitation",{headers:owner,data:{}});
  expect(invitation.status()).toBe(201);
  const {token}=await invitation.json();
  const joined=await request.post(api+"/communities/"+id+"/redeem",{headers:member,data:{token}});
  expect(joined.ok()).toBe(true);
  const world=await open();
  await world.getByRole("button",{name:"Found your kingdom"}).click();
  await world.getByLabel("Choose region").selectOption("0");
  const sites=world.getByLabel("Choose available territory");
  await expect(sites.locator("option")).not.toHaveCount(1);
  const available=await sites.locator("option").nth(1).getAttribute("value");
  await sites.selectOption(available);
  await expect(world.locator(".be-claim-ring")).toBeVisible();
  await world.getByRole("button",{name:/^Found .* kingdom$/}).click();
  await expect(world.getByRole("button",{name:brand.name,exact:true}).last()).toBeVisible();
  const atlas=(await(await request.get(workspace+"/atlas?region=0",{headers:member})).json());
  expect(atlas.home.slot).toBe(Number(available));
  expect(atlas.kingdoms.some(k=>k.id===id&&k.accessible)).toBe(true);
  expect(atlas.canFound).toBe(false);
  await world.getByRole("button",{name:brand.name,exact:true}).last().click();
  await expect(world).toHaveAttribute("data-zone","world");
  await expect(world.locator("[data-prop=hq] canvas")).toBeVisible();
  await world.getByRole("button",{name:"Facility navigator"}).click();
  await expect(world.getByRole("button",{name:new RegExp(brand.name+" HQ")})).toBeVisible();
  await world.getByRole("button",{name:"Close panel"}).click();
  await world.getByRole("button",{name:"Close Ballers Earth"}).click();
  await expect(world).toHaveCount(0);
  const revisited=await open();
  await expect(revisited.getByRole("button",{name:"Found your kingdom"})).toHaveCount(0);
  await expect(revisited.getByRole("button",{name:brand.name,exact:true}).last()).toBeVisible();
});
