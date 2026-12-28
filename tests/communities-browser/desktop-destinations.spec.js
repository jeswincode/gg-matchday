import { expect,test } from "@playwright/test";
import { foundingCommunityId } from "../../shared/foundingCommunity.js";
import { COMMUNITY_WORLD_RELEASE_AT,communityWorldReleaseStatus } from "../../shared/communityWorldRelease.js";
import { WRAPPED_RELEASE_AT,WRAPPED_YEAR,wrappedReleaseStatus } from "../../shared/wrappedRelease.js";

test.skip(({isMobile})=>isMobile,"Desktop-only experiences");
const home="/?"+new URLSearchParams({community:foundingCommunityId,tab:"home",e2eRole:"viewer",e2ePlayerId:"65a000000000000000000002"});
const story={
  ...wrappedReleaseStatus(WRAPPED_RELEASE_AT),
  availableYears:[WRAPPED_YEAR],
  community:{matches:34,goals:244,players:16},
  personal:{name:"Preview player",goals:7},
  slides:[
    {id:"season",scope:"community",eyebrow:"2026 · YOUR COMMUNITY",title:"A year under the lights",value:"34",detail:"Recorded matches in 2026."},
    {id:"goals",scope:"community",eyebrow:"THE SEASON IN NUMBERS",title:"Goals on the record",value:"244",detail:"Across all recorded matches."},
    {id:"personal",scope:"personal",eyebrow:"YOUR SEASON",title:"Goals scored",value:"7",detail:"Your scoring contribution."}
  ]
};
for (const theme of ["dark","gold"]) {
  test(`desktop experiences follow authoritative release and retain Wrapped archive in ${theme}`,async({page},info)=>{
    test.slow();
    await page.setViewportSize({width:1440,height:900});
    await page.emulateMedia({reducedMotion:"reduce"});
    await page.addInitScript(value=>localStorage.setItem("gg-ballers-theme",value),theme);
    let released=false,worldRequests=0,wrappedRequests=0,worldArtRequests=0;
    page.on("request",request=>{if(request.url().includes("/floodlights/arcade-world-"))worldArtRequests++;});
    await page.route("**/api/community-world/status",route=>{
      worldRequests++;
      return route.fulfill({json:{...communityWorldReleaseStatus(released ? COMMUNITY_WORLD_RELEASE_AT : COMMUNITY_WORLD_RELEASE_AT-10000),revealed:true}});
    });
    await page.route(/\/api\/(?:workspaces\/[^/]+\/)?wrapped(?:\/archive\/\d+)?(?:\?.*)?$/,route=>{
      wrappedRequests++;
      return route.fulfill({json:released?story:{...wrappedReleaseStatus(WRAPPED_RELEASE_AT-10000),revealed:true,slides:story.slides}});
    });
    await page.goto(home);
    await expect(page.locator(".bl-launch")).toHaveCount(0,{timeout:20000});
    const section=page.getByRole("region",{name:"Beyond Matchday"});
    await expect(section).toBeVisible();
    await expect.poll(()=>worldRequests).toBeGreaterThan(0);
    await expect.poll(()=>wrappedRequests).toBeGreaterThan(0);
    await expect(section.getByRole("region",{name:"Sealed New Year gift"})).toBeVisible();
    await expect(section.getByRole("button",{name:"Open Community World"})).toHaveCount(0);
    await expect(section.getByRole("button",{name:`Open Ballers Wrapped ${WRAPPED_YEAR}`})).toHaveCount(0);
    expect(worldArtRequests).toBe(0);
    await section.scrollIntoViewIfNeeded();
    await page.screenshot({path:info.outputPath("desktop-review",theme+"-17-experiences-sealed.png"),animations:"disabled"});
    released=true;
    await page.evaluate(()=>window.dispatchEvent(new Event("online")));
    const world=section.getByRole("button",{name:"Open Community World"});
    const wrapped=section.getByRole("button",{name:`Open Ballers Wrapped ${WRAPPED_YEAR}`});
    await expect(world).toBeVisible();
    await expect(wrapped).toBeVisible();
    await section.scrollIntoViewIfNeeded();
    await page.screenshot({path:info.outputPath("desktop-review",theme+"-18-experiences-revealed.png"),animations:"disabled"});
    await world.click();
    let dialog=page.getByRole("dialog",{name:"Community World"});
    await expect(dialog.getByRole("heading",{name:"Coming soon"})).toBeVisible();
    await page.screenshot({path:info.outputPath("desktop-review",theme+"-19-world-placement.png"),animations:"disabled"});
    await dialog.getByRole("button",{name:"Close dialog"}).click();
    await expect(dialog).toHaveCount(0);
    await section.getByRole("button",{name:"Wrapped collection"}).click();
    dialog=page.getByRole("dialog",{name:"Wrapped collection"});
    await expect(dialog.getByRole("button",{name:`Open Ballers Wrapped ${WRAPPED_YEAR}`})).toBeVisible();
    await page.screenshot({path:info.outputPath("desktop-review",theme+"-20-wrapped-collection.png"),animations:"disabled"});
    await dialog.getByRole("button",{name:"Close dialog"}).click();
    await expect(dialog).toHaveCount(0);
    await expect(wrapped).toBeVisible();
    await wrapped.click();
    const recap=page.getByRole("dialog",{name:`Ballers Wrapped ${WRAPPED_YEAR}`});
    await expect(recap).toBeVisible();
    await expect(recap.getByRole("heading",{name:"A year under the lights"})).toBeVisible();
    await page.screenshot({path:info.outputPath("desktop-review",theme+"-21-wrapped-playback.png"),animations:"disabled"});
    await page.keyboard.press("Escape");
    await expect(recap).toHaveCount(0);
  });
}
