// Generates the original artwork for the "Nova" example profile into public/demo/.
// Everything is drawn here with code (black roses, petals, thorned roots), so the
// example carries no third-party art. Run: node scripts/demo-art.mjs
import fs from "node:fs";
import path from "node:path";
import { createCanvas } from "@napi-rs/canvas";

const OUT = path.resolve("public/demo");
fs.mkdirSync(OUT, { recursive: true });

function rng(seed) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ---------------- motifs ---------------- */

/**
 * A black rose seen from above: rings of cupped petals that are nearly black,
 * lit only along their edges, around a tight spiral. `crimson` warms the edges.
 */
function rose(ctx, x, y, r, rand, { crimson = false, rim = 0.5, angle = 0 } = {}) {
  const edge = crimson ? [150, 30, 52] : [70, 66, 76];
  const light = crimson ? "255,190,205" : "245,242,250";
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  // soft shadow so the bloom lifts off whatever is behind it
  const sh = ctx.createRadialGradient(0, 0, r * 0.6, 0, 0, r * 1.25);
  sh.addColorStop(0, "rgba(0,0,0,0.55)");
  sh.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = sh;
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.25, 0, Math.PI * 2);
  ctx.fill();

  // Rings of round, overlapping petals, painted outside-in: each petal is a disc
  // pushed out from the centre, so its outer lip shows as a scallop.
  const rings = [
    { n: 6, d: 0.5, pr: 0.52 },
    { n: 5, d: 0.36, pr: 0.42 },
    { n: 5, d: 0.24, pr: 0.32 },
    { n: 4, d: 0.13, pr: 0.22 },
  ];
  rings.forEach(({ n, d, pr }, ring) => {
    const off = rand() * Math.PI * 2;
    for (let i = 0; i < n; i++) {
      const a = off + (i / n) * Math.PI * 2 + (rand() - 0.5) * 0.35;
      const cx = Math.cos(a) * r * d;
      const cy = Math.sin(a) * r * d;
      const pr2 = r * pr * (0.92 + rand() * 0.16);
      ctx.beginPath();
      ctx.arc(cx, cy, pr2, 0, Math.PI * 2);
      // dark where it tucks under, lighter towards the lip
      const g = ctx.createRadialGradient(cx - Math.cos(a) * pr2 * 0.6, cy - Math.sin(a) * pr2 * 0.6, 0, cx, cy, pr2 * 1.1);
      g.addColorStop(0, "#020102");
      g.addColorStop(0.6, `rgb(${edge[0] * 0.22 | 0},${edge[1] * 0.22 | 0},${edge[2] * 0.22 | 0})`);
      g.addColorStop(1, `rgb(${edge[0]},${edge[1]},${edge[2]})`);
      ctx.fillStyle = g;
      ctx.fill();
      // the lit, rolled lip: only the outward-facing part of the rim
      ctx.beginPath();
      ctx.arc(cx, cy, pr2, a - 1.05, a + 1.05);
      ctx.strokeStyle = `rgba(${light},${rim * (1 - ring * 0.15)})`;
      ctx.lineWidth = Math.max(0.8, r * 0.028);
      ctx.lineCap = "round";
      ctx.stroke();
    }
  });
  // closed bud at the heart: two curled crescents
  ctx.fillStyle = "#030203";
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.12, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = `rgba(${light},${rim * 0.6})`;
  ctx.lineWidth = Math.max(0.7, r * 0.024);
  for (const [rr, a0] of [[0.1, 0.4], [0.06, 3.4]]) {
    ctx.beginPath();
    ctx.arc(0, 0, r * rr, a0, a0 + 2.6);
    ctx.stroke();
  }
  ctx.restore();
}

/** A loose petal, falling. */
function petal(ctx, x, y, s, a, color, alpha) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(a);
  ctx.globalAlpha = alpha;
  ctx.beginPath();
  ctx.moveTo(0, -s);
  ctx.bezierCurveTo(s * 0.9, -s * 0.6, s * 0.7, s * 0.7, 0, s);
  ctx.bezierCurveTo(-s * 0.7, s * 0.7, -s * 0.9, -s * 0.6, 0, -s);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.strokeStyle = "rgba(255,235,240,0.25)";
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();
}

/** A root/vine: a wandering stroke that thins out, with thorns along it. */
function vine(ctx, rand, x, y, dir, len, width, color, { thorns = true, branch = 2, curl = 0.35 } = {}) {
  let a = dir;
  let px = x;
  let py = y;
  const steps = Math.max(8, Math.round(len / 14));
  const pts = [[px, py]];
  for (let i = 0; i < steps; i++) {
    a += (rand() - 0.5) * curl;
    px += Math.cos(a) * (len / steps);
    py += Math.sin(a) * (len / steps);
    pts.push([px, py]);
  }
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineCap = "round";
  for (let i = 1; i < pts.length; i++) {
    const t = i / pts.length;
    ctx.lineWidth = Math.max(0.8, width * (1 - t * 0.85));
    ctx.beginPath();
    ctx.moveTo(pts[i - 1][0], pts[i - 1][1]);
    ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.stroke();
    if (thorns && i % 2 === 0 && rand() < 0.8) {
      const [x0, y0] = pts[i - 1];
      const [x1, y1] = pts[i];
      const ang = Math.atan2(y1 - y0, x1 - x0);
      const side = i % 4 === 0 ? 1 : -1;
      const w = ctx.lineWidth;
      const tl = w * 1.6 + 3;
      const nx = Math.cos(ang + side * Math.PI / 2);
      const ny = Math.sin(ang + side * Math.PI / 2);
      ctx.beginPath();
      ctx.moveTo(x1 - Math.cos(ang) * w, y1 - Math.sin(ang) * w);
      ctx.lineTo(x1 + nx * (w / 2 + tl) + Math.cos(ang) * tl * 0.6, y1 + ny * (w / 2 + tl) + Math.sin(ang) * tl * 0.6);
      ctx.lineTo(x1 + Math.cos(ang) * w * 0.4, y1 + Math.sin(ang) * w * 0.4);
      ctx.closePath();
      ctx.fill();
    }
    if (branch > 0 && i > 3 && i < pts.length - 3 && rand() < 0.08) {
      vine(ctx, rand, pts[i][0], pts[i][1], a + (rand() < 0.5 ? -1 : 1) * (0.6 + rand() * 0.6), len * (0.25 + rand() * 0.3), ctx.lineWidth * 0.8, color, { thorns, branch: branch - 1, curl });
    }
  }
  return pts;
}

/* ---------------- background 1920×1080 ---------------- */

function background() {
  const W = 1920;
  const H = 1080;
  const rand = rng(7);
  const c = createCanvas(W, H);
  const ctx = c.getContext("2d");

  // night: charcoal with a cold, pale centre
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, "#0d0c10");
  bg.addColorStop(0.55, "#16141a");
  bg.addColorStop(1, "#060508");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // moon
  const mx = W * 0.5;
  const my = H * 0.36;
  const glow = ctx.createRadialGradient(mx, my, 60, mx, my, 620);
  glow.addColorStop(0, "rgba(235,232,240,0.35)");
  glow.addColorStop(0.4, "rgba(200,196,210,0.08)");
  glow.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);
  const moon = ctx.createRadialGradient(mx - 40, my - 40, 10, mx, my, 230);
  moon.addColorStop(0, "#f4f2f6");
  moon.addColorStop(0.7, "#cfcbd6");
  moon.addColorStop(1, "#9e98a8");
  ctx.fillStyle = moon;
  ctx.beginPath();
  ctx.arc(mx, my, 230, 0, Math.PI * 2);
  ctx.fill();
  // faint craters
  for (let i = 0; i < 14; i++) {
    const a = rand() * Math.PI * 2;
    const d = rand() * 170;
    ctx.fillStyle = `rgba(120,112,130,${0.08 + rand() * 0.1})`;
    ctx.beginPath();
    ctx.arc(mx + Math.cos(a) * d, my + Math.sin(a) * d, 8 + rand() * 30, 0, Math.PI * 2);
    ctx.fill();
  }

  // distant thorned silhouettes against the moon
  for (let i = 0; i < 9; i++) {
    vine(ctx, rand, W * (0.2 + rand() * 0.6), H + 20, -Math.PI / 2 + (rand() - 0.5) * 0.9, 380 + rand() * 360, 10 + rand() * 8, "rgba(28,24,32,0.9)", { branch: 2, curl: 0.3 });
  }

  // mist
  for (let i = 0; i < 6; i++) {
    const fy = H * (0.55 + i * 0.08);
    const f = ctx.createLinearGradient(0, fy - 120, 0, fy + 120);
    f.addColorStop(0, "rgba(180,175,190,0)");
    f.addColorStop(0.5, `rgba(180,175,190,${0.05 + i * 0.012})`);
    f.addColorStop(1, "rgba(180,175,190,0)");
    ctx.fillStyle = f;
    ctx.fillRect(0, fy - 120, W, 240);
  }

  // roots creeping in from the corners and the bottom edge
  const near = "#050406";
  const roots = [
    [-20, H * 0.15, 0.25], [-20, H * 0.55, -0.1], [-20, H * 0.9, -0.45],
    [W + 20, H * 0.2, Math.PI - 0.25], [W + 20, H * 0.6, Math.PI + 0.1], [W + 20, H * 0.95, Math.PI + 0.45],
    [W * 0.12, H + 20, -1.2], [W * 0.88, H + 20, -1.95], [W * 0.3, H + 20, -1.4], [W * 0.7, H + 20, -1.75],
  ];
  const tips = [];
  for (const [x, y, a] of roots) {
    const pts = vine(ctx, rand, x, y, a, 420 + rand() * 380, 22 + rand() * 12, near, { branch: 3, curl: 0.42 });
    tips.push(pts[Math.floor(pts.length * (0.55 + rand() * 0.3))]);
  }

  // black roses on the roots, the big ones low and on the sides
  const blooms = [
    [W * 0.08, H * 0.86, 120], [W * 0.92, H * 0.84, 130], [W * 0.2, H * 0.97, 80], [W * 0.79, H * 0.98, 90],
    [W * 0.04, H * 0.3, 70], [W * 0.96, H * 0.35, 75],
    ...tips.slice(0, 6).map(([x, y]) => [x, y, 34 + rand() * 26]),
  ];
  blooms.forEach(([x, y, r], i) => rose(ctx, x, y, r, rand, { angle: rand() * Math.PI, crimson: i === 1 || i === 6 }));

  // falling petals: mostly black, a few deep crimson
  for (let i = 0; i < 90; i++) {
    const x = rand() * W;
    const y = rand() * H;
    const s = 5 + rand() * 11;
    const crimson = rand() < 0.3;
    petal(ctx, x, y, s, rand() * Math.PI * 2, crimson ? "#4a0d1c" : "#0b090d", 0.55 + rand() * 0.4);
  }

  // vignette
  const v = ctx.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, W * 0.75);
  v.addColorStop(0, "rgba(0,0,0,0)");
  v.addColorStop(1, "rgba(0,0,0,0.6)");
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, W, H);
  return c;
}

/* ---------------- avatar 184×184 ---------------- */

function avatar() {
  const S = 184;
  const rand = rng(21);
  const c = createCanvas(S, S);
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(S * 0.5, S * 0.42, 10, S * 0.5, S * 0.5, S * 0.75);
  g.addColorStop(0, "#e9e6ee");
  g.addColorStop(0.55, "#9b95a5");
  g.addColorStop(1, "#2a2630");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  for (let i = 0; i < 4; i++) {
    vine(ctx, rand, i % 2 ? S + 4 : -4, S * (0.6 + rand() * 0.4), i % 2 ? Math.PI + 0.7 : -0.7, 120, 6, "#0a080c", { branch: 1, curl: 0.5 });
  }
  rose(ctx, S * 0.5, S * 0.5, 64, rand, { rim: 0.7 });
  for (let i = 0; i < 6; i++) petal(ctx, rand() * S, rand() * S * 0.5, 4 + rand() * 4, rand() * 6, i % 3 ? "#0b090d" : "#5a1022", 0.85);
  return c;
}

/* ---------------- avatar frame (1.22× the avatar, transparent centre) ---------------- */

function frame() {
  const S = 450; // drawn at 2×: the avatar square is S / 1.22 wide
  const inner = S / 1.22;
  const o = (S - inner) / 2;
  const rand = rng(33);
  const c = createCanvas(S, S);
  const ctx = c.getContext("2d");
  // thorned stems hugging each side
  const edges = [
    [o - 4, o - 8, 0], [S - o + 8, o - 4, Math.PI / 2], [S - o + 4, S - o + 8, Math.PI], [o - 8, S - o + 4, -Math.PI / 2],
  ];
  for (const [x, y, a] of edges) vine(ctx, rand, x, y, a, inner + 10, 9, "#08070a", { branch: 0, curl: 0.12 });
  ctx.strokeStyle = "rgba(235,230,240,0.55)";
  ctx.lineWidth = 2;
  ctx.strokeRect(o - 1, o - 1, inner + 2, inner + 2);
  // roses on two corners, buds on the others
  rose(ctx, o + 6, o + 6, 50, rand, { rim: 0.7 });
  rose(ctx, S - o - 6, S - o - 6, 58, rand, { rim: 0.7, crimson: true });
  rose(ctx, S - o, o, 24, rand, { rim: 0.7 });
  rose(ctx, o, S - o, 28, rand, { rim: 0.7 });
  for (let i = 0; i < 8; i++) petal(ctx, rand() * S, S - o + rand() * o, 6 + rand() * 6, rand() * 6, i % 3 ? "#0b090d" : "#5a1022", 0.9);
  // keep the avatar area clear
  ctx.clearRect(o + 1, o + 1, inner - 2, inner - 2);
  return c;
}

/* ---------------- badge 128×128 ---------------- */

function badge() {
  const S = 128;
  const rand = rng(48);
  const c = createCanvas(S, S);
  const ctx = c.getContext("2d");
  ctx.save();
  ctx.translate(S / 2, S / 2);
  ctx.rotate(Math.PI / 4);
  const g = ctx.createLinearGradient(-44, -44, 44, 44);
  g.addColorStop(0, "#f1eef4");
  g.addColorStop(1, "#8d8698");
  ctx.fillStyle = g;
  ctx.fillRect(-42, -42, 84, 84);
  ctx.strokeStyle = "#0a080c";
  ctx.lineWidth = 4;
  ctx.strokeRect(-36, -36, 72, 72);
  ctx.restore();
  vine(ctx, rand, 20, 108, -0.9, 110, 5, "#0a080c", { branch: 0, curl: 0.2 });
  rose(ctx, S / 2, S / 2, 32, rand, { rim: 0.8, crimson: true });
  return c;
}

const save = (name, canvas, type, q) => {
  const buf = type === "png" ? canvas.encode("png") : canvas.encode(type, q);
  return buf.then((b) => {
    fs.writeFileSync(path.join(OUT, name), b);
    console.log(name, `${canvas.width}×${canvas.height}`, `${Math.round(b.length / 1024)} KB`);
  });
};

await save("background.jpg", background(), "jpeg", 86);
await save("avatar.jpg", avatar(), "jpeg", 92);
await save("frame.png", frame(), "png");
await save("badge.png", badge(), "png");
