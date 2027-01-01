import { painter } from "./paint";

export function paintProp(c, o, gold, label, earned) {
  const { kind, x, y } = o;
  const {
    r,
    slab,
    poly,
    oval,
    glow,
    tree,
    lamp,
    leaves,
    ball,
    cup,
    sign,
    flag,
    trim,
    ink,
    cream,
    windowPane,
    bunting,
  } = painter(c, gold, 128 * x + y);
  const w = o.w * 14;
  oval(3, -2, w * 0.59, 5, "#26192e55");
  switch (kind) {
    case "lamp":
    case "light":
      return lamp(0, 0, kind === "light");
    case "tree":
      return tree(0, 0, 0.94 + ((x + y) % 4) * 0.13, (x + y) % 5 === 0);
    case "flowers":
    case "plant":
      slab(-w / 2, 1, w, 6, 6);
      for (let i = 5; i < w; i += 7) {
        leaves(i - w / 2, -10, 6);
        leaves(i - w / 2, -14, 3, true);
      }
      return;
    case "bench":
      for (const i of [-16, 16]) r(i, -14, 2, 14, ink);
      for (let i = 0; i < 3; i++) slab(-19, -4 - i * 4, 38, i ? 1 : 7, 3, "#76483b", "#d7935b");
      return;
    case "exit":
      slab(-32, 1, 64, 6, 4);
      sign(0, -6, "Exit", 35);
      return;
    case "cone":
      poly("#ff893d", -5, 0, 0, -12, 5, 0);
      r(-2, -5, 5, 2, cream);
      return;
    case "machine":
      for (const i of [-18, 13]) {
        slab(i - 12, 0, 26, 17, 32, "#3d2c50", "#714286");
        slab(i - 9, -28, 24, 9, 21, "#312644", "#9357b0");
        r(i - 7, -46, 20, 15, kind === "machine" && o.id === "flick" ? "#467047" : "#a74538");
        ball(i + 3, -39, 0.72);
        r(i - 9, -51, 24, 2, trim);
        r(i - 5, -30, 4, 2, cream);
        r(i + 4, -30, 2, 2, "#f65636");
        r(i - 4, -19, 9, 3, ink);
        glow(i, -39, 15, trim);
      }
      break;
    case "case":
      slab(-19, 0, 38, 16, 10);
      slab(-16, -10, 32, 12, 22, "#8ebada66", "#fff4dd77", "#accdf766");
      r(-16, -32, 1, 22, cream);
      r(15, -32, 1, 22, cream);
      if (earned) cup(1, -13);
      break;
    case "door":
      slab(-15, 0, 31, 6, 36, "#482937");
      r(-12, -34, 25, 33, "#865440");
      r(8, -14, 3, 2, cream);
      break;
    case "bed":
      slab(-32, 0, 52, 44, 11, "#734443", flag);
      slab(-19, -44, 49, 3, 21);
      slab(-9, -40, 27, 8, 4, cream, "#fff7da");
      break;
    case "lockers":
      for (let i = -2; i <= 2; i++) {
        const u = 13 * i;
        slab(u - 6, 0, 12, 12, 33, "#462e2d");
        r(u - 5, -29, 10, 6, trim);
        r(u - 3, -26, 6, 11, flag);
        r(u - 1, -29, 2, 2, cream);
        r(u - 5, -9, 10, 1, "#ae7860");
      }
      break;
    case "tactics":
    case "board":
    case "sign":
      for (const i of [-1, 1]) r(i * w * 0.35, -21, 3, 21, ink);
      if (kind !== "sign") {
        slab(-w / 2, -8, w, 4, 29, ink);
        r(-w / 2 + 3, -34, w - 6, 22, kind === "tactics" ? "#254138" : "#785144");
        if (kind === "tactics") {
          r(0, -34, 1, 22, cream);
          oval(0, -23, 6, 6, cream);
          oval(0, -23, 5, 5, "#254138");
          for (let i = 0; i < 7; i++) oval(i * 7 - 22, -18 - (i % 3) * 5, 2, 2, trim);
        } else for (let i = -1; i <= 1; i++) r((i * w) / 4 - 4, -30 + i, 8, 12, cream);
      }
      break;
    default:
      slab(-w / 2, 0, w, 15, 14, "#674436", "#c1845b");
      for (let i = 0; i < w; i += 8) r(i - w / 2, -13, 1, 12, "#392432");
      leaves(-w / 4, -21, 4);
      if (kind === "cafe" || kind === "reception") {
        bunting(w / 3, -19);
        windowPane(-9, -34, 22, 12);
        for (let i = -1; i <= 1; i++) lamp(i * 45, -10);
      }
  }
  if (label)
    sign(
      1,
      kind === "machine" ? -63 : kind === "door" ? -38 : kind === "sign" ? -15 : -45,
      label,
      Math.min(90, label.length * 4.8 + 12),
    );
}
