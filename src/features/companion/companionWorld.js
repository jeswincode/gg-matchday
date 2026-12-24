const workspaceSelector = "[data-companion-world]";
const unavailableSelector = '[inert], [hidden], [aria-hidden="true"], [data-companion-surface="off"]';
const clippingOverflow = /^(auto|clip|hidden|scroll)$/;
export const clubsPeekSelector = ".clubs-view-filters, .clubs-admin-mobile-bar";
export const platformSelector = '[data-companion-surface]:not([data-companion-surface="companion-seat"])';

function attachedSurface(element) {
  if (!element?.isConnected || element.closest(unavailableSelector) ||
    element.checkVisibility?.({ visibilityProperty: true }) === false) return null;
  const rect = element.getBoundingClientRect();
  if (rect.width < 22 || rect.height < 8) return null;
  return { element, left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom,
    key: element.dataset.companionSurface || element.dataset.primaryTab || element.id };
}

function visibleTab(element, viewport, clips, fixedDock = false) {
  const rect = attachedSurface(element);
  if (!rect) return null;
  const top = rect.top;
  if (!fixedDock && (top < viewport.top || top > viewport.bottom - 8)) return null;

  let left = Math.max(viewport.left, rect.left);
  let right = Math.min(viewport.right, rect.right);
  for (let parent = element.parentElement; !fixedDock && parent && parent !== document.body; parent = parent.parentElement) {
    if (!clips.has(parent)) {
      const style = getComputedStyle(parent);
      const x = clippingOverflow.test(style.overflowX);
      const y = clippingOverflow.test(style.overflowY);
      clips.set(parent, x || y ? { x, y, rect: parent.getBoundingClientRect() } : null);
    }
    const clip = clips.get(parent);
    if (!clip) continue;
    if (clip.y && (top < clip.rect.top - 1 || top > clip.rect.bottom)) return null;
    if (clip.x) {
      left = Math.max(left, clip.rect.left);
      right = Math.min(right, clip.rect.right);
    }
  }
  return right - left >= 22 ? {
    element, left, right, top, bottom: fixedDock ? rect.bottom : Math.min(rect.bottom, viewport.bottom - 8),
    key: element.dataset.companionSurface || element.dataset.primaryTab || element.id,
  } : null;
}

// Read only the perch and the visible destination controls in the active workspace.
export function readCompanionWorld(stage, rails, bodyHeight, origin) {
  const bounds = (origin || stage).getBoundingClientRect();
  const dialogs = [...document.querySelectorAll('[aria-modal="true"]')];
  // The full-height mobile You page is itself a navigable workspace. Other
  // modals still block the actor, including Settings and account-detail sheets.
  const passPreview = dialogs.length === 2 && dialogs[1].matches(".bl-you-pass-preview[open]") && dialogs[0].contains(dialogs[1]);
  const accountPage = !stage.hasAttribute("data-in-flow") && (dialogs.length === 1 || passPreview) &&
    dialogs[0].matches(".bl-mobile-you--profile[data-dock-swipe]") ? dialogs[0] : null;
  const workspace = accountPage || document.querySelector(workspaceSelector);
  // Mobile inbox pages replace (and hide) the underlying dock/content, but
  // keep the shared actor mounted so same-document Back restores it. The
  // composer and notification controls must never sit under an invisible dock.
  const blocked = !accountPage && (dialogs.length > 0 || Boolean(workspace?.hasAttribute("data-companion-blocked")));
  if (stage.hasAttribute("data-in-flow")) {
    const { left, right, top, bottom } = bounds;
    const floor = bottom - 18;
    const surface = { element: stage, left, right, top: floor, bottom };
    const perch = { ...surface, element: stage.querySelector(".gg-companion-home-perch"),
      top: top + 86, left: Math.max(left, right - 100), right: right - 12 };
    return { left, right, top, bottom, workspace, blocked, perch, tabs: [surface], surfaces: [surface],
      platforms: [], attachedPlatforms: [], contentTabs: [], peekTabs: [], playTop: top, playBottom: floor };
  }
  const leftRail = rails[0]?.getBoundingClientRect();
  const rightRail = rails[1]?.getBoundingClientRect();
  const railMode = (leftRail?.width ?? 0) > 0 && (rightRail?.width ?? 0) > 0;
  const viewport = {
    left: railMode ? leftRail.right : bounds.left,
    right: railMode ? rightRail.left : bounds.right,
    top: bounds.top,
    bottom: bounds.bottom,
    railMode,
  };
  const clubs = workspace?.dataset.companionWorkspace === "clubs" || (workspace?.classList.contains("clubs-app") ?? false);
  if (!workspace) return { ...viewport, workspace, tabs: [], surfaces: [], perch: null, blocked };

  // Signed-in Ballers has five floating tiles rather than the legacy dock.
  const matchdayDock = workspace.querySelector(".bl-phone-dock:not([hidden])") || workspace.querySelector(".mc-nav, .bottom-nav");
  const clubsDock = workspace.querySelector(".clubs-destination-nav");
  const dock = matchdayDock || clubsDock || workspace.querySelector(".admin-sidebar-nav, .clubs-admin-rail nav");
  const isVerticalDock = Boolean(dock && !matchdayDock && (!clubsDock || getComputedStyle(clubsDock).display !== "flex"));
  const selector = matchdayDock ? ":scope > button:not(:disabled)"
    : clubsDock && !isVerticalDock ? ".clubs-nav-main button[data-primary-tab]:not(:disabled)"
      : "button:not(:disabled)";
  const clips = new Map();
  const dockBounds = isVerticalDock ? null : dock?.getBoundingClientRect();
  const dockLayer = dock?.closest(".bl-phone-dock-layer") || dock;
  const fixedDock = Boolean(dockLayer && getComputedStyle(dockLayer).position === "fixed");
  const headerDock = Boolean(matchdayDock?.matches(".mc-nav") && !fixedDock);
  const footing = headerDock ? dockBounds.bottom + bodyHeight + 2 : dockBounds?.top ?? null;
  const tabs = dock ? [...dock.querySelectorAll(selector)]
    .map(element => visibleTab(element, viewport, clips, fixedDock))
    .filter(tab => tab && (isVerticalDock || footing >= viewport.top + bodyHeight))
    .map(tab => isVerticalDock ? tab : { ...tab, top: footing })
    .sort((a, b) => isVerticalDock ? a.top - b.top : a.left - b.left) : [];
  const vertical = isVerticalDock && tabs.length > 0;
  const dockTop = !headerDock && !vertical && tabs.length ? footing : null;
  if (clubs && !tabs.length) {
    const sections = workspace.querySelector(".clubs-admin-mobile-bar button");
    const mobileTab = sections && visibleTab(sections, viewport, clips);
    if (mobileTab && mobileTab.top >= viewport.top + bodyHeight) tabs.push(mobileTab);
  }
  const seat = workspace.querySelector('[data-companion-surface="companion-seat"]');
  const seatBounds = seat && visibleTab(seat, viewport, clips);
  const perch = seatBounds && seatBounds.top >= viewport.top + bodyHeight ? seatBounds : null;
  const currentPane = workspace.querySelector('[data-pane="current"]') || workspace;
  const header = accountPage ? accountPage.querySelector("[data-night-bar]")
    : workspace.querySelector('[data-companion-surface="companion-seat"]')?.closest(".mc-header, .account-bar");
  const playTop = Math.max(viewport.top, header?.getBoundingClientRect().bottom ?? viewport.top);
  const playBottom = Math.min(viewport.bottom, !headerDock && !vertical && footing != null && footing > playTop ? footing : viewport.bottom);
  const platformElements = [...currentPane.querySelectorAll(platformSelector)];
  // Collision candidates are visible ledges. An actor already standing on a
  // ledge stays attached to its document geometry until that element leaves the
  // active pane; scrolling it behind the dock or viewport is not a fall.
  const attachedPlatforms = platformElements.map(attachedSurface).filter(Boolean);
  const platforms = platformElements.map(element => visibleTab(element, viewport, clips))
    .filter(surface => surface && surface.top >= playTop + bodyHeight && surface.top < playBottom - 8);
  const surfaces = [...platforms, ...(vertical ? [] : tabs)].sort((a, b) => a.top - b.top);
  const contentTabs = clubs ? [...workspace.querySelectorAll(".clubs-view-filters > button:not(:disabled)")]
    .map(element => visibleTab(element, viewport, clips))
    .filter(tab => tab && tab.top >= viewport.top + bodyHeight * .65 &&
      (dockTop == null || tab.bottom <= dockTop)) : [];
  const peekTabs = [...contentTabs, ...tabs.filter(tab => tab.top >= viewport.top + bodyHeight * .65)];
  const pitch = currentPane.querySelector("[data-companion-pitch]");
  return { ...viewport, workspace, accountPage, clubs, tabs, surfaces, platforms, attachedPlatforms, contentTabs, peekTabs, dockBounds, dockTop, fixedDock: fixedDock ? dockLayer : null, perch, vertical, blocked,
    pitch: pitch?.closest(unavailableSelector) ? null : pitch, playTop, playBottom };
}

export const clamp = (value, min, max) => Math.max(min, Math.min(value, max));

export const companionGravity = 2400;

export function jumpDuration(from, to, ceiling, distance) {
  const headroom = Math.max(0, Math.min(from, to) - ceiling);
  const rise = Math.min(headroom, clamp(34 + distance * .045, 40, 65));
  const time = height => Math.sqrt(2 * height / companionGravity);
  return (time(from - Math.min(from, to) + rise) + time(to - Math.min(from, to) + rise)) * 1000;
}

export function projectileY(from, to, elapsed, duration) {
  const launchVelocity = (to - from) / duration - companionGravity * duration / 2;
  return from + launchVelocity * elapsed + companionGravity * elapsed * elapsed / 2;
}

function gripRail(actor, world, edge, radius) {
  const reach = radius * .54;
  actor.rail = edge;
  actor.edge = edge + "-rail";
  actor.x = edge === "left" ? world.left + reach : world.right - reach;
  actor.cling = .13;
  actor.vx = 0;
  actor.vy = clamp(actor.vy, 85, 235);
  actor.pose = "slide";
}

export function gripReleasedCompanion(actor, world, pointerX, radius) {
  if (!world.railMode || world.clubs || actor.y >= world.bottom - radius) return;
  const reach = radius * .72;
  if (pointerX <= world.left + reach) gripRail(actor, world, "left", radius);
  else if (pointerX >= world.right - reach) gripRail(actor, world, "right", radius);
}

function stepFlight(actor, world, dt, radius) {
  const left = world.left + radius;
  const right = world.right - radius;
  const ceiling = world.top + radius * 2;
  const dockTop = !world.railMode ? world.dockTop : null;
  const floor = world.clubs && world.railMode ? world.bottom + radius * 2 : dockTop ?? world.bottom - 8;
  const reach = radius * .54;

  if (actor.rail && world.railMode) {
    actor.x = actor.rail === "left" ? world.left + reach : world.right - reach;
    actor.cling = Math.max(0, (actor.cling ?? 0) - dt);
    if (actor.cling > 0) return;
    actor.vy = Math.min(475, actor.vy + 680 * dt);
    actor.y = Math.min(floor, actor.y + actor.vy * dt);
    if (actor.y < floor) return;
    actor.rail = "";
    actor.edge = "";
    actor.impact = actor.vy;
    actor.vy = 0;
    actor.pose = "stand";
    return;
  }
  if (actor.rail) {
    actor.rail = "";
    actor.pose = "air";
  }

  const previousX = actor.x;
  const previousY = actor.y;
  actor.vy += companionGravity * dt;
  actor.vx *= Math.exp(-.23 * dt);
  actor.x += actor.vx * dt;
  actor.y += actor.vy * dt;
  if (actor.x < left || actor.x > right) {
    const edge = actor.x < left ? "left" : "right";
    actor.x = clamp(actor.x, left, right);
    const grip = world.railMode;
    actor.edge = grip ? edge + "-rail" : edge + "-bounce";
    if (grip && actor.y < floor - 4 && Math.abs(actor.vx) > 145) {
      gripRail(actor, world, edge, radius);
      return;
    }
    actor.vx *= -.64;
  }
  if (actor.y < ceiling) {
    actor.y = ceiling;
    actor.vy = Math.max(0, actor.vy);
  }

  const crossingX = top => previousX + (actor.x - previousX) * ((top - previousY) / (actor.y - previousY));
  let landing = actor.y > previousY && world.surfaces.find(surface => {
    if (surface.top < previousY - .5 || surface.top > actor.y) return false;
    const x = crossingX(surface.top);
    const inset = Math.min(radius * .36, (surface.right - surface.left) / 4);
    return x >= surface.left + inset && x <= surface.right - inset;
  });
  if (landing || actor.y >= floor) {
    if (landing) actor.x = crossingX(landing.top);
    else if (dockTop != null) {
      // Gaps between mobile dock buttons are still part of the same platform.
      const x = actor.x;
      const distance = tab => Math.abs(clamp(x, tab.left, tab.right) - x);
      const dock = world.surfaces.filter(tab => tab.top === dockTop);
      landing = dock.reduce((nearest, tab) => distance(tab) < distance(nearest) ? tab : nearest, dock[0]);
      if (landing) {
        const inset = Math.min(radius * .36, (landing.right - landing.left) / 4);
        actor.x = clamp(x, landing.left + inset, landing.right - inset);
      }
    }
    actor.surface = landing ? landing.element : null;
    actor.y = landing ? landing.top : floor;
    actor.impact = actor.vy;
    actor.vx = actor.vy = 0;
    actor.edge = "";
    actor.pose = "stand";
  }
}

export function stepCompanion(actor, world, dt, radius) {
  // Keep contact checks stable during slow frames and high-speed throws.
  const steps = Math.max(1, Math.ceil(dt * 120));
  for (let index = 0; index < steps && (actor.pose === "air" || actor.rail); index += 1) {
    stepFlight(actor, world, dt / steps, radius);
  }
}
