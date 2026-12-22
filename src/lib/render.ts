import QRCode from "qrcode";
import { CARD, type Lang } from "./i18n";
import { DEFAULT_THEME } from "./themes";
import type { BioSegment, StatKey, SteamProfile } from "./types";

/* ------------------------------------------------------------------ */
/* Options                                                             */
/* ------------------------------------------------------------------ */

export type FormatKey = "landscape" | "story" | "square" | "portrait";

export const FORMATS: Record<FormatKey, { w: number; h: number; ratio: string }> = {
  landscape: { w: 1920, h: 1080, ratio: "16:9" },
  story: { w: 1080, h: 1920, ratio: "9:16" },
  square: { w: 1080, h: 1080, ratio: "1:1" },
  portrait: { w: 1080, h: 1350, ratio: "4:5" },
};

/**
 * Layout applied when the user picks a format, so the card and the background
 * don't land on top of each other (e.g. in a story: background up, card down).
 */
export const FORMAT_PRESETS: Record<FormatKey, Pick<CardOptions, "cardX" | "cardY" | "bgY">> = {
  landscape: { cardX: 50, cardY: 50, bgY: 50 },
  story: { cardX: 50, cardY: 100, bgY: 18 },
  square: { cardX: 50, cardY: 50, bgY: 50 },
  portrait: { cardX: 50, cardY: 100, bgY: 0 },
};

/** Instagram Stories UI covers roughly these bands (px at 1080×1920). */
export const STORY_SAFE = { top: 250, bottom: 340 };

export interface CardOptions {
  format: FormatKey;
  /** card position (0–100) across the area it may occupy; 50/50 = centered */
  cardX: number;
  cardY: number;
  cardScale: number;
  base: string;
  accent: string;
  dim: number;
  /** blur: whole image centered + blurred fill; cover: crop to fill; tile: repeat as a mosaic */
  bgMode: "blur" | "cover" | "tile";
  bgBlur: number;
  tileSize: number;
  tileMirror: boolean;
  bgX: number;
  bgY: number;
  bgZoom: number;
  particles: boolean;
  particleStyle: "dust" | "petals" | "snow" | "embers" | "fireflies" | "rain" | "stars";
  particleColor: "original" | "accent" | "custom";
  particleCustom: string;
  density: "light" | "medium" | "high";
  avatarFrame: boolean;
  qr: boolean;
  showBio: boolean;
  showFriendCode: boolean;
  showBadge: boolean;
  showLogo: boolean;
  fps: 30 | 60;
  duration: 10 | 20;
  showcase: "auto" | "custom" | "none";
  showcaseGame: string;
  /** imageX/imageY frame the custom artwork (0–100), imageZoom enlarges it */
  custom: { label: string; title: string; subtitle: string; imageX: number; imageY: number; imageZoom: number };
  stats: StatKey[];
  overrides: { name: string; handle: string; bio: string; location: string };
  cardLang: Lang;
}

export const DEFAULT_BASE = DEFAULT_THEME.base;
export const DEFAULT_ACCENT = DEFAULT_THEME.accent;

export const DEFAULT_OPTIONS: CardOptions = {
  format: "landscape",
  cardX: 50,
  cardY: 50,
  cardScale: 1,
  base: DEFAULT_BASE,
  accent: DEFAULT_ACCENT,
  dim: 25,
  bgMode: "blur",
  bgBlur: 45,
  tileSize: 50,
  tileMirror: true,
  bgX: 50,
  bgY: 50,
  bgZoom: 1,
  particles: true,
  particleStyle: "dust",
  particleColor: "original",
  particleCustom: "#ffd166",
  density: "medium",
  avatarFrame: true,
  qr: true,
  showBio: true,
  showFriendCode: true,
  showBadge: true,
  showLogo: true,
  fps: 30,
  duration: 10,
  showcase: "auto",
  showcaseGame: "",
  custom: { label: "", title: "", subtitle: "", imageX: 50, imageY: 35, imageZoom: 1 },
  stats: ["games", "screenshots", "badges", "reviews"],
  overrides: { name: "", handle: "", bio: "", location: "" },
  cardLang: "es",
};

/* ------------------------------------------------------------------ */
/* Model                                                               */
/* ------------------------------------------------------------------ */

export interface CardModel {
  name: string;
  handle: string | null;
  bio: BioSegment[];
  location: string | null;
  flag: string | null;
  memberSince: number | null;
  level: number | null;
  badge: SteamProfile["badge"];
  stats: { key: StatKey; value: number }[];
  showcase: {
    label: string;
    kind: "favorite" | "recent";
    title: string;
    subtitle: string;
    art: string | null;
    artFallbacks: string[];
    logo: string | null;
    imageX: number;
    imageY: number;
    imageZoom: number;
  } | null;
  friendCode: string;
  qrText: string;
}

function parseBioText(text: string, emotes: Map<string, string>): BioSegment[] {
  const out: BioSegment[] = [];
  for (const part of text.split(/(:[\w-]+:)/g)) {
    if (!part) continue;
    const src = emotes.get(part);
    if (src) out.push({ type: "emote", value: part, src });
    else out.push({ type: "text", value: part });
  }
  return out;
}

export function buildModel(
  p: SteamProfile,
  o: CardOptions,
  uploads: { art: string | null; logo: string | null },
): CardModel {
  const strings = CARD[o.cardLang];
  const emoteMap = new Map<string, string>();
  for (const s of p.bio) if (s.type === "emote" && s.src) emoteMap.set(s.value, s.src);

  const stats = o.stats
    .filter((k) => typeof p.stats[k] === "number")
    .slice(0, 4)
    .map((k) => ({ key: k, value: p.stats[k] as number }));

  let showcase: CardModel["showcase"] = null;
  if (o.showcase !== "none") {
    const game = p.games.find((g) => g.appid === o.showcaseGame) ?? p.games[0];
    const autoSub = game
      ? [
          game.hours ? strings.hours(game.hours) : null,
          game.achievements ? strings.achievements(game.achievements) : null,
        ]
          .filter(Boolean)
          .join("  •  ")
      : "";
    const fallbacks = game?.appid && !p.demo
      ? [
          `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${game.appid}/header.jpg`,
          ...(game.capsule ? [game.capsule] : []),
        ]
      : [];
    const isCustom = o.showcase === "custom";
    const c = o.custom;
    const title = (isCustom && c.title) || game?.name || "";
    if (game || (isCustom && (c.title || uploads.art))) {
      showcase = {
        kind: game?.kind ?? "favorite",
        label:
          (isCustom && c.label.toUpperCase()) ||
          (game?.kind === "recent" ? strings.recent : strings.favorite),
        title,
        subtitle: (isCustom && c.subtitle) || autoSub,
        art: (isCustom && uploads.art) || game?.hero || null,
        artFallbacks: isCustom && uploads.art ? [] : fallbacks,
        logo: (isCustom && uploads.logo) || game?.logo || null,
        imageX: isCustom ? c.imageX : 50,
        imageY: isCustom ? c.imageY : 35,
        imageZoom: isCustom ? c.imageZoom : 1,
      };
    }
  }

  return {
    name: o.overrides.name || p.name,
    handle: o.overrides.handle || p.handle,
    bio: o.overrides.bio ? parseBioText(o.overrides.bio, emoteMap) : p.bio,
    location: o.overrides.location || p.location,
    flag: o.overrides.location ? null : p.flag,
    memberSince: p.memberSince,
    level: p.level,
    badge: p.badge,
    stats,
    showcase,
    friendCode: p.friendCode,
    qrText: p.url,
  };
}

/* ------------------------------------------------------------------ */
/* Assets                                                              */
/* ------------------------------------------------------------------ */

export type Drawable = HTMLImageElement | HTMLVideoElement;

export interface CardAssets {
  avatar: Drawable | null;
  frame: Drawable | null;
  background: Drawable | null;
  flag: Drawable | null;
  badge: Drawable | null;
  showcaseArt: Drawable | null;
  showcaseLogo: Drawable | null;
  steamLogo: Drawable | null;
  emotes: Map<string, Drawable>;
}

/** Official logo served by Steam's own CDN. */
export const STEAM_LOGO_URL =
  "https://store.fastly.steamstatic.com/public/shared/images/header/logo_steam.svg";

export const EMPTY_ASSETS: CardAssets = {
  avatar: null,
  frame: null,
  background: null,
  flag: null,
  badge: null,
  showcaseArt: null,
  showcaseLogo: null,
  steamLogo: null,
  emotes: new Map(),
};

/**
 * What the renderer needs from its environment. The browser uses the DOM; the
 * server (link-preview images) plugs in @napi-rs/canvas via configureRenderer().
 */
interface RenderHost {
  createCanvas(w: number, h: number): HTMLCanvasElement;
  path2D(d: string): Path2D;
  /** Font family to use for a weight (the server registers one family per weight). */
  fontFamily?(family: string, weight: number): string;
}

let host: RenderHost = {
  createCanvas: (w, h) => {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    return c;
  },
  path2D: (d) => new Path2D(d),
};

export function configureRenderer(h: Partial<RenderHost>) {
  host = { ...host, ...h };
}

const isVideo = (img: Drawable): img is HTMLVideoElement =>
  typeof HTMLVideoElement !== "undefined" && img instanceof HTMLVideoElement;

function dims(img: Drawable): { w: number; h: number } {
  if (isVideo(img)) return { w: img.videoWidth, h: img.videoHeight };
  return { w: img.naturalWidth, h: img.naturalHeight };
}

function ready(img: Drawable | null | undefined): img is Drawable {
  if (!img) return false;
  const d = dims(img);
  if (isVideo(img) && img.readyState < 2) return false;
  return d.w > 0 && d.h > 0;
}

/* ------------------------------------------------------------------ */
/* Color helpers                                                       */
/* ------------------------------------------------------------------ */

type RGB = [number, number, number];

function hexToRgb(hex: string): RGB {
  let h = hex.replace("#", "");
  if (h.length === 3) h = h.split("").map((c) => c + c).join("");
  const n = parseInt(h.slice(0, 6), 16) || 0;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
const rgba = ([r, g, b]: RGB, a = 1) => `rgba(${r | 0},${g | 0},${b | 0},${a})`;
const mix = (a: RGB, b: RGB, t: number): RGB => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
function luminance([r, g, b]: RGB) {
  const f = (c: number) => {
    c /= 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}
function contrast(a: RGB, b: RGB) {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

interface Palette {
  base: RGB;
  text: RGB;
  accent: RGB;
  dark: boolean;
}

export function palette(baseHex: string, accentHex: string): Palette {
  const base = hexToRgb(baseHex);
  const dark = luminance(base) < 0.35;
  const text: RGB = dark ? [255, 255, 255] : [20, 16, 28];
  let accent = hexToRgb(accentHex);
  const target: RGB = dark ? [255, 255, 255] : [0, 0, 0];
  for (let i = 0; i < 10 && contrast(accent, base) < 3.4; i++) accent = mix(accent, target, 0.15);
  return { base, text, accent, dark };
}

const LEVEL_COLORS = [
  "#9b9b9b", "#c02942", "#d95b43", "#fecc23", "#467a3c",
  "#4e8ddb", "#7652c9", "#c252c9", "#542437", "#997c52",
];

/* ------------------------------------------------------------------ */
/* Drawing helpers                                                     */
/* ------------------------------------------------------------------ */

const ICONS: Record<string, string[]> = {
  calendar: [
    "M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z",
    "M16 2v4", "M8 2v4", "M3 10h18", "M8 14h.01", "M12 14h.01", "M16 14h.01", "M8 18h.01", "M12 18h.01",
  ],
  pin: ["M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z", "M9 10a3 3 0 1 0 6 0a3 3 0 1 0-6 0"],
  games: [
    "M6 11h4", "M8 9v4", "M15 12h.01", "M18 10h.01",
    "M17.32 5H6.68a4 4 0 0 0-3.978 3.59c-.006.052-.01.101-.017.152C2.604 9.416 2 14.456 2 16a3 3 0 0 0 3 3c1 0 1.5-.5 2-1l1.414-1.414A2 2 0 0 1 9.828 16h4.344a2 2 0 0 1 1.414.586L17 18c.5.5 1 1 2 1a3 3 0 0 0 3-3c0-1.545-.604-6.584-.685-7.258-.007-.05-.011-.1-.017-.151A4 4 0 0 0 17.32 5z",
  ],
  screenshots: [
    "M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z",
    "M9 13a3 3 0 1 0 6 0a3 3 0 1 0-6 0",
  ],
  badges: ["M6 8a6 6 0 1 0 12 0a6 6 0 1 0-12 0", "M15.477 12.89 17 22l-5-3-5 3 1.523-9.11", "M12 5.5l.9 1.8 2 .3-1.45 1.4.35 2-1.8-.95-1.8.95.35-2L9.1 7.6l2-.3z"],
  reviews: [
    "M12 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7",
    "M18.375 2.625a1 1 0 0 1 3 3l-9.013 9.014a2 2 0 0 1-.853.505l-2.873.84a.5.5 0 0 1-.62-.62l.84-2.873a2 2 0 0 1 .506-.852z",
  ],
  friends: [
    "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2", "M5 7a4 4 0 1 0 8 0a4 4 0 1 0-8 0",
    "M22 21v-2a4 4 0 0 0-3-3.87", "M16 3.13a4 4 0 0 1 0 7.75",
  ],
  groups: [
    "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2", "M5 7a4 4 0 1 0 8 0a4 4 0 1 0-8 0",
    "M22 21v-2a4 4 0 0 0-3-3.87", "M16 3.13a4 4 0 0 1 0 7.75",
  ],
  videos: ["M4 6h10a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2z", "m22 8-6 4 6 4V8z"],
  workshop: [
    "M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z",
  ],
  artwork: [
    "M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z",
    "M7 9a2 2 0 1 0 4 0a2 2 0 1 0-4 0", "m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21",
  ],
  guides: ["M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"],
  userPlus: [
    "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2", "M5 7a4 4 0 1 0 8 0a4 4 0 1 0-8 0",
    "M19 8v6", "M22 11h-6",
  ],
};
const STAR = "M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z";
const pathCache = new Map<string, Path2D>();
function path(d: string) {
  let p = pathCache.get(d);
  if (!p) {
    p = host.path2D(d);
    pathCache.set(d, p);
  }
  return p;
}

function icon(ctx: CanvasRenderingContext2D, name: string, x: number, y: number, size: number, color: string) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 24, size / 24);
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const d of ICONS[name] ?? ICONS.games) ctx.stroke(path(d));
  ctx.restore();
}

function starIcon(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, color: string) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 24, size / 24);
  ctx.fillStyle = color;
  ctx.fill(path(STAR));
  ctx.restore();
}

function setFont(ctx: CanvasRenderingContext2D, family: string, size: number, weight = 400) {
  ctx.font = `${weight} ${size}px ${host.fontFamily ? host.fontFamily(family, weight) : family}`;
}

function spaced(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, spacing: number, draw = true) {
  let cx = x;
  for (const ch of text) {
    if (draw) ctx.fillText(ch, cx, y);
    cx += ctx.measureText(ch).width + spacing;
  }
  return cx - x - spacing;
}

function ellipsize(ctx: CanvasRenderingContext2D, text: string, maxW: number) {
  if (ctx.measureText(text).width <= maxW) return text;
  let lo = 0;
  let hi = text.length;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (ctx.measureText(text.slice(0, mid) + "…").width <= maxW) lo = mid;
    else hi = mid - 1;
  }
  return text.slice(0, lo).trimEnd() + "…";
}

function fitSize(ctx: CanvasRenderingContext2D, family: string, text: string, weight: number, max: number, min: number, maxW: number) {
  let size = max;
  while (size > min) {
    setFont(ctx, family, size, weight);
    if (ctx.measureText(text).width <= maxW) break;
    size -= 1;
  }
  setFont(ctx, family, size, weight);
  return size;
}

function drawCover(
  ctx: CanvasRenderingContext2D,
  img: Drawable,
  x: number,
  y: number,
  w: number,
  h: number,
  fx = 0.5,
  fy = 0.5,
  zoom = 1,
) {
  const d = dims(img);
  const s = Math.max(w / d.w, h / d.h) * zoom;
  const dw = d.w * s;
  const dh = d.h * s;
  ctx.drawImage(img, x + (w - dw) * fx, y + (h - dh) * fy, dw, dh);
}

function drawContain(ctx: CanvasRenderingContext2D, img: Drawable, cx: number, cy: number, maxW: number, maxH: number) {
  const d = dims(img);
  const s = Math.min(maxW / d.w, maxH / d.h);
  ctx.drawImage(img, cx - (d.w * s) / 2, cy - (d.h * s) / 2, d.w * s, d.h * s);
}

const qrCache = new Map<string, { size: number; data: Uint8Array }>();
function qrModules(text: string) {
  let q = qrCache.get(text);
  if (!q) {
    const m = QRCode.create(text, { errorCorrectionLevel: "M" }).modules;
    q = { size: m.size, data: m.data as unknown as Uint8Array };
    qrCache.set(text, q);
  }
  return q;
}

/* ------------------------------------------------------------------ */
/* Particles                                                           */
/* ------------------------------------------------------------------ */

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type ParticleStyle = CardOptions["particleStyle"];
export const PARTICLE_STYLES: ParticleStyle[] = ["dust", "petals", "snow", "embers", "fireflies", "rain", "stars"];

/** What "original" color means for each style. */
const STYLE_COLORS: Record<ParticleStyle, RGB> = {
  dust: [255, 250, 240],
  petals: [196, 52, 88],
  snow: [245, 248, 255],
  embers: [255, 138, 56],
  fireflies: [214, 255, 120],
  rain: [176, 204, 232],
  stars: [255, 252, 240],
};

/** How many of each, relative to the "dust" count for the chosen density. */
const STYLE_AMOUNT: Record<ParticleStyle, number> = {
  dust: 1,
  petals: 0.45,
  snow: 1.3,
  embers: 0.7,
  fireflies: 0.35,
  rain: 1.6,
  stars: 1.2,
};

interface Particle {
  x: number;
  y: number;
  r: number;
  /** whole number of trips across the frame per clip, so the video loops */
  loops: number;
  tw: number;
  phase: number;
  phase2: number;
  sway: number;
  sparkle: boolean;
  /** whole turns per clip (sign = direction) */
  spin: number;
  rnd: number;
}
const particleCache = new Map<string, Particle[]>();
function particlesFor(w: number, h: number, density: CardOptions["density"], style: ParticleStyle) {
  const key = `${w}x${h}:${density}:${style}`;
  let list = particleCache.get(key);
  if (!list) {
    const base = { light: 45, medium: 90, high: 160 }[density];
    const n = Math.round(base * STYLE_AMOUNT[style] * Math.sqrt((w * h) / (1920 * 1080)));
    const rnd = mulberry32(1337);
    list = Array.from({ length: n }, () => ({
      x: rnd(),
      y: rnd(),
      r: 0.8 + rnd() ** 2 * 2.4,
      loops: rnd() < 0.7 ? 0 : 1,
      tw: 1 + Math.floor(rnd() * 3),
      phase: rnd(),
      phase2: rnd(),
      sway: rnd() * 0.012,
      sparkle: rnd() < 0.18,
      spin: (rnd() < 0.5 ? -1 : 1) * (1 + Math.floor(rnd() * 2)),
      rnd: rnd(),
    }));
    particleCache.set(key, list);
  }
  return list;
}

const TAU = Math.PI * 2;
const wrap01 = (v: number) => ((v % 1) + 1) % 1;

function drawParticles(ctx: CanvasRenderingContext2D, W: number, H: number, o: CardOptions, color: RGB, t: number) {
  const style = o.particleStyle;
  const list = particlesFor(W, H, o.density, style);
  const u = Math.min(W, H) / 1080;
  const p = t / o.duration; // 0..1, loops seamlessly
  if (style !== "dust") {
    ctx.save();
    drawStyled(ctx, style, list, W, H, u, p, color);
    ctx.restore();
    return;
  }
  for (const pt of list) {
    const drift = pt.loops > 0 ? pt.loops * p : 0.04 * Math.sin(TAU * (p + pt.phase));
    let y = (pt.y - drift) % 1;
    if (y < 0) y += 1;
    const x = pt.x + pt.sway * Math.sin(TAU * (p * pt.tw + pt.phase));
    const a = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(TAU * (p * pt.tw * 2 + pt.phase)));
    const px = x * W;
    const py = y * H;
    const r = pt.r * u;
    if (pt.sparkle) {
      const s = r * 3.2;
      ctx.fillStyle = rgba(color, a * 0.9);
      ctx.beginPath();
      ctx.moveTo(px, py - s);
      ctx.quadraticCurveTo(px, py, px + s, py);
      ctx.quadraticCurveTo(px, py, px, py + s);
      ctx.quadraticCurveTo(px, py, px - s, py);
      ctx.quadraticCurveTo(px, py, px, py - s);
      ctx.fill();
    } else {
      ctx.fillStyle = rgba(color, a * 0.18);
      ctx.beginPath();
      ctx.arc(px, py, r * 3, 0, TAU);
      ctx.fill();
      ctx.fillStyle = rgba(color, a * 0.85);
      ctx.beginPath();
      ctx.arc(px, py, r, 0, TAU);
      ctx.fill();
    }
  }
}

/**
 * The other particle styles. Every motion is periodic over the clip (whole loops,
 * whole turns, whole wobbles), so the last frame flows into the first.
 */
function drawStyled(
  ctx: CanvasRenderingContext2D,
  style: Exclude<ParticleStyle, "dust">,
  list: Particle[],
  W: number,
  H: number,
  u: number,
  p: number,
  color: RGB,
) {
  // positions run a little past the edges so nothing pops in or out
  const sx = (x: number) => (x * 1.1 - 0.05) * W;
  const sy = (y: number) => (y * 1.1 - 0.05) * H;
  const wave = (k: number, ph: number) => Math.sin(TAU * (p * k + ph));

  switch (style) {
    case "petals": {
      for (const pt of list) {
        const loops = pt.rnd < 0.4 ? 2 : 1;
        const x = sx(wrap01(pt.x + 0.035 * wave(pt.tw, pt.phase)));
        const y = sy(wrap01(pt.y + loops * p));
        const s = (7 + pt.r * 4) * u;
        // tumbling: spins in the plane and flips around its long axis
        const flip = Math.cos(TAU * (p * pt.tw * 2 + pt.phase2));
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(pt.phase * TAU + pt.spin * TAU * p);
        ctx.scale(Math.max(0.18, Math.abs(flip)), 1);
        ctx.beginPath();
        ctx.moveTo(0, -s);
        ctx.bezierCurveTo(s * 0.95, -s * 0.55, s * 0.6, s * 0.85, 0, s);
        ctx.bezierCurveTo(-s * 0.6, s * 0.85, -s * 0.95, -s * 0.55, 0, -s);
        const shade = flip < 0 ? 0.72 : 1; // the back of the petal is darker
        ctx.fillStyle = rgba(mix(color, [0, 0, 0], 1 - shade), 0.9);
        ctx.fill();
        ctx.strokeStyle = rgba(mix(color, [255, 255, 255], 0.45), 0.5);
        ctx.lineWidth = 1.2 * u;
        ctx.stroke();
        ctx.restore();
      }
      return;
    }
    case "snow": {
      for (const pt of list) {
        const near = pt.rnd < 0.3; // bigger flakes fall faster
        const x = sx(wrap01(pt.x + 0.02 * wave(pt.tw, pt.phase)));
        const y = sy(wrap01(pt.y + (near ? 2 : 1) * p));
        const r = (near ? 2.6 + pt.r * 1.2 : 1 + pt.r * 0.6) * u;
        const g = ctx.createRadialGradient(x, y, 0, x, y, r * 2.2);
        g.addColorStop(0, rgba(color, near ? 0.95 : 0.75));
        g.addColorStop(0.45, rgba(color, near ? 0.6 : 0.4));
        g.addColorStop(1, rgba(color, 0));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, r * 2.2, 0, TAU);
        ctx.fill();
      }
      return;
    }
    case "embers": {
      ctx.globalCompositeOperation = "lighter";
      for (const pt of list) {
        const loops = pt.rnd < 0.5 ? 1 : 2;
        const yy = wrap01(pt.y - loops * p);
        const x = sx(wrap01(pt.x + 0.02 * wave(pt.tw, pt.phase)));
        const y = sy(yy);
        const flicker = 0.45 + 0.55 * (0.5 + 0.5 * wave(pt.tw * 3, pt.phase2));
        // they cool down as they rise
        const a = flicker * (0.25 + 0.75 * yy);
        const r = (1 + pt.r * 0.7) * u;
        const g = ctx.createRadialGradient(x, y, 0, x, y, r * 6);
        g.addColorStop(0, rgba(mix(color, [255, 240, 200], 0.5), a));
        g.addColorStop(0.2, rgba(color, a * 0.7));
        g.addColorStop(1, rgba(color, 0));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, r * 6, 0, TAU);
        ctx.fill();
      }
      return;
    }
    case "fireflies": {
      ctx.globalCompositeOperation = "lighter";
      for (const pt of list) {
        // wander around a home spot and glow on and off
        const x = (pt.x + 0.05 * wave(pt.tw, pt.phase)) * W;
        const y = (pt.y + 0.04 * Math.cos(TAU * (p * ((pt.tw % 2) + 1) + pt.phase2))) * H;
        const glow = Math.max(0, wave(pt.tw, pt.phase2)) ** 2;
        if (glow < 0.02) continue;
        const r = (2 + pt.r * 0.6) * u;
        const g = ctx.createRadialGradient(x, y, 0, x, y, r * 8);
        g.addColorStop(0, rgba(mix(color, [255, 255, 255], 0.6), glow));
        g.addColorStop(0.15, rgba(color, glow * 0.8));
        g.addColorStop(1, rgba(color, 0));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, r * 8, 0, TAU);
        ctx.fill();
      }
      return;
    }
    case "rain": {
      ctx.lineCap = "round";
      for (const pt of list) {
        const loops = 4 + Math.floor(pt.rnd * 3);
        const x = sx(pt.x);
        const y = sy(wrap01(pt.y + loops * p));
        const len = (22 + pt.r * 16) * u;
        ctx.strokeStyle = rgba(color, 0.18 + pt.rnd * 0.3);
        ctx.lineWidth = (0.8 + pt.r * 0.35) * u;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + len * 0.18, y - len);
        ctx.stroke();
      }
      return;
    }
    case "stars": {
      for (const pt of list) {
        const x = pt.x * W;
        const y = pt.y * H;
        const a = 0.15 + 0.85 * (0.5 + 0.5 * wave(pt.tw * 2, pt.phase)) ** 3;
        const r = (0.6 + pt.r * 0.5) * u;
        ctx.fillStyle = rgba(color, a);
        ctx.beginPath();
        ctx.arc(x, y, r, 0, TAU);
        ctx.fill();
        if (pt.sparkle) {
          ctx.strokeStyle = rgba(color, a * 0.7);
          ctx.lineWidth = 0.8 * u;
          const s = r * 5;
          ctx.beginPath();
          ctx.moveTo(x - s, y);
          ctx.lineTo(x + s, y);
          ctx.moveTo(x, y - s);
          ctx.lineTo(x, y + s);
          ctx.stroke();
        }
      }
      // two shooting stars per clip, each in its own time window
      for (let k = 0; k < 2; k++) {
        const start = 0.18 + k * 0.5;
        const q = (p - start) / 0.08;
        if (q < 0 || q > 1) continue;
        const rnd = mulberry32(90 + k);
        const x0 = (0.25 + rnd() * 0.6) * W;
        const y0 = rnd() * 0.35 * H;
        const dist = Math.min(W, H) * 0.45;
        const hx = x0 - dist * q;
        const hy = y0 + dist * 0.45 * q;
        const tail = Math.min(W, H) * 0.12;
        const fade = Math.sin(Math.PI * q);
        const g = ctx.createLinearGradient(hx, hy, hx + tail, hy - tail * 0.45);
        g.addColorStop(0, rgba(color, fade));
        g.addColorStop(1, rgba(color, 0));
        ctx.strokeStyle = g;
        ctx.lineWidth = 2.2 * u;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(hx, hy);
        ctx.lineTo(hx + tail, hy - tail * 0.45);
        ctx.stroke();
      }
      return;
    }
  }
}

/* ------------------------------------------------------------------ */
/* Card                                                                */
/* ------------------------------------------------------------------ */

const CW = 1000;
const PAD = 52;
const AVATAR = 200;
const GAP = 30;

interface CardLayout {
  height: number;
  headerY: number;
  profileY: number;
  statsY: number | null;
  showcaseY: number | null;
  codeY: number | null;
}

function layoutCard(m: CardModel, o: CardOptions): CardLayout {
  let y = PAD;
  const headerY = y;
  y += 44 + 34;
  const profileY = y;
  y += AVATAR;
  let statsY: number | null = null;
  if (m.stats.length) {
    y += GAP * 2;
    statsY = y;
    y += 84;
  }
  let showcaseY: number | null = null;
  if (m.showcase) {
    y += statsY !== null ? GAP * 2 : GAP + 6;
    showcaseY = y;
    y += 140;
  }
  let codeY: number | null = null;
  if ((o.showFriendCode && m.friendCode) || o.qr) {
    y += 36;
    codeY = y;
    y += 120;
  }
  return { height: y + PAD - 4, headerY, profileY, statsY, showcaseY, codeY };
}

function placeholderAvatar(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, pal: Palette, name: string, font: string) {
  const g = ctx.createLinearGradient(x, y, x + s, y + s);
  g.addColorStop(0, rgba(pal.accent));
  g.addColorStop(1, rgba(mix(pal.base, [0, 0, 0], 0.2)));
  ctx.fillStyle = g;
  ctx.fillRect(x, y, s, s);
  ctx.fillStyle = rgba([255, 255, 255], 0.92);
  setFont(ctx, font, s * 0.45, 700);
  ctx.textAlign = "center";
  ctx.fillText((name[0] ?? "?").toUpperCase(), x + s / 2, y + s * 0.66);
  ctx.textAlign = "left";
}

function drawBio(
  ctx: CanvasRenderingContext2D,
  segs: BioSegment[],
  assets: CardAssets,
  x: number,
  y: number,
  maxW: number,
  maxLines: number,
  font: string,
  color: string,
) {
  const FS = 24;
  const EM = 34;
  const LH = 38;
  setFont(ctx, font, FS, 400);
  type Tok = { kind: "word" | "space" | "emote" | "br"; text: string; w: number; img?: Drawable };
  const toks: Tok[] = [];
  for (const s of segs) {
    if (s.type === "emote") {
      toks.push({ kind: "emote", text: s.value, w: EM, img: s.src ? assets.emotes.get(s.src) : undefined });
    } else {
      for (const part of s.value.split(/(\n| +)/)) {
        if (!part) continue;
        const afterEmote = toks[toks.length - 1]?.kind === "emote";
        if (part === "\n") toks.push({ kind: "br", text: "", w: 0 });
        else if (/^ +$/.test(part)) toks.push({ kind: "space", text: " ", w: afterEmote ? 5 : ctx.measureText(" ").width });
        else toks.push({ kind: "word", text: part, w: ctx.measureText(part).width });
      }
    }
  }
  const lines: Tok[][] = [[]];
  let lw = 0;
  let truncated = false;
  for (const tk of toks) {
    let line = lines[lines.length - 1];
    if (tk.kind === "br" || (tk.kind !== "space" && lw + tk.w > maxW && line.length)) {
      if (lines.length >= maxLines) {
        truncated = true;
        break;
      }
      lines.push([]);
      line = lines[lines.length - 1];
      lw = 0;
      if (tk.kind === "br") continue;
    }
    if (tk.kind === "space" && !line.length) continue;
    if (tk.kind === "word" && tk.w > maxW) tk.text = ellipsize(ctx, tk.text, maxW);
    line.push(tk);
    lw += tk.w;
  }
  for (const line of lines) while (line.length && line[line.length - 1].kind === "space") line.pop();
  if (truncated) {
    // make room for the ellipsis on the last line
    const last = lines[lines.length - 1];
    const ell = ctx.measureText("…").width;
    let w = last.reduce((a, tk) => a + tk.w, 0);
    while (last.length && w + ell > maxW) w -= last.pop()!.w;
    while (last.length && last[last.length - 1].kind === "space") w -= last.pop()!.w;
    last.push({ kind: "word", text: "…", w: ell });
  }
  ctx.fillStyle = color;
  lines.forEach((line, i) => {
    let cx = x;
    const cy = y + i * LH;
    line.forEach((tk) => {
      if (tk.kind === "word") {
        ctx.fillText(tk.text, cx, cy + 27);
      } else if (tk.kind === "emote" && ready(tk.img)) {
        drawContain(ctx, tk.img, cx + EM / 2, cy + LH / 2 - 2, EM, EM);
      }
      cx += tk.w;
    });
  });
}

function steamLogo(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, fg: string, bg: string) {
  ctx.fillStyle = fg;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = bg;
  ctx.fillStyle = bg;
  ctx.lineCap = "round";
  const bx = cx + r * 0.3;
  const by = cy - r * 0.22;
  const sx = cx - r * 0.42;
  const sy = cy + r * 0.35;
  ctx.lineWidth = r * 0.22;
  ctx.beginPath();
  ctx.moveTo(sx, sy);
  ctx.lineTo(bx, by);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(bx, by, r * 0.34, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = fg;
  ctx.beginPath();
  ctx.arc(bx, by, r * 0.17, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.arc(sx, sy, r * 0.2, 0, Math.PI * 2);
  ctx.fill();
}

function drawCard(
  ctx: CanvasRenderingContext2D,
  m: CardModel,
  o: CardOptions,
  assets: CardAssets,
  L: CardLayout,
  pal: Palette,
  font: string,
) {
  const H = L.height;
  const text = rgba(pal.text);
  const muted = rgba(pal.text, 0.72);
  const faint = rgba(pal.text, 0.14);
  const accent = rgba(pal.accent);
  const strings = CARD[o.cardLang];

  // Body
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.55)";
  ctx.shadowBlur = 70;
  ctx.shadowOffsetY = 24;
  const g = ctx.createLinearGradient(0, 0, CW, H);
  g.addColorStop(0, rgba(mix(pal.base, [255, 255, 255], 0.09), 0.96));
  g.addColorStop(0.55, rgba(pal.base, 0.95));
  g.addColorStop(1, rgba(mix(pal.base, [0, 0, 0], 0.22), 0.96));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.roundRect(0, 0, CW, H, 22);
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = rgba(pal.accent, 0.38);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(1, 1, CW - 2, H - 2, 21);
  ctx.stroke();

  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";

  /* Header */
  const hy = L.headerY + 22;
  let lineStart = PAD;
  if (o.showLogo && ready(assets.steamLogo)) {
    // official logo (icon + wordmark), tinted to the card's text color
    const lh = 44;
    const d = dims(assets.steamLogo);
    const lw = (lh * d.w) / d.h;
    ctx.drawImage(tinted(assets.steamLogo, text, lw, lh), PAD, hy - lh / 2, lw, lh);
    lineStart = PAD + lw + 26;
  } else if (o.showLogo) {
    steamLogo(ctx, PAD + 21, hy, 21, text, rgba(mix(pal.base, [0, 0, 0], 0.1)));
    setFont(ctx, font, 25, 800);
    ctx.fillStyle = text;
    const w = spaced(ctx, "STEAM", PAD + 56, hy + 9, 2.2);
    lineStart = PAD + 56 + w + 26;
  }
  setFont(ctx, font, 22, 500);
  const metas: { icon?: string; img?: Drawable | null; label: string }[] = [];
  if (m.memberSince) metas.push({ icon: "calendar", label: strings.memberSince(m.memberSince) });
  if (m.location) metas.push({ img: ready(assets.flag) ? assets.flag : null, icon: ready(assets.flag) ? undefined : "pin", label: m.location });
  let mx = CW - PAD;
  for (let i = metas.length - 1; i >= 0; i--) {
    const it = metas[i];
    const maxLabel = i === metas.length - 1 && metas.length > 1 ? 210 : 300;
    const label = ellipsize(ctx, it.label, maxLabel);
    const lw = ctx.measureText(label).width;
    mx -= lw;
    ctx.fillStyle = rgba(pal.text, 0.88);
    ctx.fillText(label, mx, hy + 8);
    mx -= 12;
    if (it.img) {
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(it.img, mx - 30, hy - 10, 30, 20);
      mx -= 30;
    } else {
      icon(ctx, it.icon!, mx - 25, hy - 12, 25, rgba(pal.text, 0.88));
      mx -= 25;
    }
    if (i > 0) {
      mx -= 22;
      ctx.fillStyle = rgba(pal.text, 0.22);
      ctx.fillRect(mx, hy - 14, 1.5, 28);
      mx -= 22;
    }
  }
  if (mx - 26 > lineStart + 20) {
    ctx.fillStyle = faint;
    ctx.fillRect(lineStart, hy, mx - 26 - lineStart, 1.5);
  }

  /* Profile row */
  const py = L.profileY;
  const hasFrame = o.avatarFrame && ready(assets.frame);
  const av = hasFrame ? 176 : AVATAR;
  const ax = PAD + (AVATAR - av) / 2;
  const ay = py + (AVATAR - av) / 2;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(ax, ay, av, av, hasFrame ? 2 : 10);
  ctx.clip();
  if (ready(assets.avatar)) ctx.drawImage(assets.avatar, ax, ay, av, av);
  else placeholderAvatar(ctx, ax, ay, av, pal, m.name, font);
  ctx.restore();
  if (hasFrame) {
    const fs = av * 1.22;
    ctx.drawImage(assets.frame!, ax + av / 2 - fs / 2, ay + av / 2 - fs / 2, fs, fs);
  } else {
    ctx.strokeStyle = rgba(pal.accent, 0.5);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(ax, ay, av, av, 10);
    ctx.stroke();
  }

  const RW = 280;
  const rx = CW - PAD - RW;
  const tx = PAD + AVATAR + 40;
  const showLevel = m.level !== null;
  const showBadge = o.showBadge && !!m.badge;
  const textW = (showLevel || showBadge ? rx - 24 : CW - PAD) - tx;

  let ty = py + 8;
  fitSize(ctx, font, m.name, 800, 52, 28, textW);
  ctx.fillStyle = text;
  ctx.fillText(ellipsize(ctx, m.name, textW), tx, ty + 48);
  ty += 66;
  if (m.handle) {
    setFont(ctx, font, 29, 500);
    ctx.fillStyle = accent;
    ctx.fillText(ellipsize(ctx, m.handle, textW), tx, ty + 30);
    ty += 50;
  }
  if (o.showBio && m.bio.length) {
    const lines = Math.max(1, Math.min(2, Math.floor((py + AVATAR + 6 - ty) / 38)));
    drawBio(ctx, m.bio, assets, tx, ty, textW, lines, font, muted);
  }

  if (showLevel) {
    const lv = m.level!;
    const r = 38;
    const cx = CW - PAD - r - 2;
    const cy = py + (showBadge ? 40 : 100);
    ctx.strokeStyle = LEVEL_COLORS[Math.floor((lv % 100) / 10)];
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
    fitSize(ctx, font, String(lv), 700, 34, 18, r * 1.6);
    ctx.fillStyle = text;
    ctx.textAlign = "center";
    ctx.fillText(String(lv), cx, cy + 12);
    setFont(ctx, font, 31, 500);
    ctx.textAlign = "right";
    ctx.fillText(strings.level, cx - r - 16, cy + 11);
    ctx.textAlign = "left";
  }
  if (showBadge) {
    const b = m.badge!;
    const by = py + 96;
    const bh = 104;
    ctx.fillStyle = rgba([0, 0, 0], pal.dark ? 0.28 : 0.1);
    ctx.beginPath();
    ctx.roundRect(rx, by, RW, bh, 8);
    ctx.fill();
    const ic = 64;
    if (ready(assets.badge)) drawContain(ctx, assets.badge, rx + 20 + ic / 2, by + bh / 2, ic, ic);
    else {
      ctx.fillStyle = rgba(pal.accent, 0.85);
      ctx.beginPath();
      ctx.arc(rx + 20 + ic / 2, by + bh / 2, ic / 2.3, 0, Math.PI * 2);
      ctx.fill();
      starIcon(ctx, rx + 20 + ic / 2 - 14, by + bh / 2 - 14, 28, rgba(pal.base));
    }
    const bx = rx + 20 + ic + 18;
    const bw = rx + RW - 16 - bx;
    setFont(ctx, font, 21, 700);
    ctx.fillStyle = text;
    ctx.fillText(ellipsize(ctx, b.title, bw), bx, by + (b.xp ? 46 : 60));
    if (b.xp) {
      setFont(ctx, font, 19, 400);
      ctx.fillStyle = muted;
      ctx.fillText(ellipsize(ctx, b.xp, bw), bx, by + 74);
    }
  }

  /* Stats */
  if (L.statsY !== null) {
    const sy = L.statsY;
    ctx.fillStyle = faint;
    ctx.fillRect(PAD, sy - GAP, CW - PAD * 2, 1.5);
    if (L.showcaseY !== null) ctx.fillRect(PAD, sy + 84 + GAP, CW - PAD * 2, 1.5);
    const n = m.stats.length;
    const colW = (CW - PAD * 2) / n;
    m.stats.forEach((s, i) => {
      const value = s.value.toLocaleString(o.cardLang === "en" ? "en-US" : o.cardLang === "pt" ? "pt-BR" : "es-CL");
      const label = strings.stats[s.key];
      setFont(ctx, font, 40, 700);
      const vw = ctx.measureText(value).width;
      setFont(ctx, font, 22, 400);
      const lw = Math.min(ctx.measureText(label).width, colW - 70);
      const gw = 40 + 16 + Math.max(vw, lw);
      const colX = PAD + colW * i;
      let gx = colX + (colW - gw) / 2;
      if (n > 1 && i === 0) gx = colX;
      if (n > 1 && i === n - 1) gx = colX + colW - gw;
      icon(ctx, s.key, gx, sy + 22, 38, rgba(pal.text, 0.85));
      setFont(ctx, font, 40, 700);
      ctx.fillStyle = text;
      ctx.fillText(value, gx + 56, sy + 40);
      setFont(ctx, font, 22, 400);
      ctx.fillStyle = rgba(pal.text, 0.85);
      ctx.fillText(ellipsize(ctx, label, colW - 70), gx + 56, sy + 76);
      if (i > 0) {
        ctx.fillStyle = faint;
        ctx.fillRect(colX, sy + 12, 1.5, 60);
      }
    });
  }

  /* Showcase */
  if (L.showcaseY !== null && m.showcase) {
    const s = m.showcase;
    const x = PAD;
    const y = L.showcaseY;
    const w = CW - PAD * 2;
    const h = 140;
    // always dark, since the title over the artwork is white (also on light themes)
    const fill = pal.dark ? mix(pal.base, [0, 0, 0], 0.3) : mix(pal.base, [18, 14, 26], 0.85);
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 12);
    ctx.clip();
    ctx.fillStyle = rgba(fill);
    ctx.fillRect(x, y, w, h);
    const artX = x + w * 0.36;
    if (ready(assets.showcaseArt)) {
      drawCover(ctx, assets.showcaseArt, artX, y, w - (artX - x), h, s.imageX / 100, s.imageY / 100, s.imageZoom);
    } else {
      const ag = ctx.createLinearGradient(artX, y, x + w, y + h);
      ag.addColorStop(0, rgba(pal.accent, 0.15));
      ag.addColorStop(1, rgba(pal.accent, 0.55));
      ctx.fillStyle = ag;
      ctx.fillRect(artX, y, w, h);
    }
    const fade = ctx.createLinearGradient(artX, 0, artX + w * 0.28, 0);
    fade.addColorStop(0, rgba(fill, 1));
    fade.addColorStop(1, rgba(fill, 0));
    ctx.fillStyle = fade;
    ctx.fillRect(artX - 1, y, w * 0.28 + 2, h);
    if (ready(assets.showcaseLogo)) {
      ctx.shadowColor = "rgba(0,0,0,0.6)";
      ctx.shadowBlur = 14;
      drawContain(ctx, assets.showcaseLogo, x + w - 175, y + h / 2, 250, 96);
      ctx.shadowBlur = 0;
    }
    ctx.restore();
    ctx.strokeStyle = rgba(pal.accent, 0.3);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 12);
    ctx.stroke();

    const textMax = w * 0.52;
    starIcon(ctx, x + 24, y + 19, 20, accent);
    setFont(ctx, font, 17, 700);
    ctx.fillStyle = accent;
    spaced(ctx, ellipsize(ctx, s.label, textMax - 40), x + 52, y + 36, 2);
    fitSize(ctx, font, s.title, 700, 33, 24, textMax);
    ctx.fillStyle = "#fff";
    ctx.fillText(ellipsize(ctx, s.title, textMax), x + 24, y + 80);
    if (s.subtitle) {
      setFont(ctx, font, 21, 500);
      ctx.fillStyle = "rgba(255,255,255,0.86)";
      ctx.fillText(ellipsize(ctx, s.subtitle, textMax), x + 24, y + 116);
    }
  }

  /* Friend code + QR */
  if (L.codeY !== null) {
    const y = L.codeY;
    const qs = 128;
    const showQr = o.qr && !!m.qrText;
    if (o.showFriendCode && m.friendCode) {
      icon(ctx, "userPlus", PAD, y + 2, 28, accent);
      setFont(ctx, font, 21, 700);
      ctx.fillStyle = accent;
      spaced(ctx, strings.friendCode, PAD + 40, y + 24, 3);
      fitSize(ctx, font, m.friendCode, 800, 88, 40, CW - PAD * 2 - (showQr ? qs + 30 : 0));
      ctx.fillStyle = text;
      ctx.fillText(m.friendCode, PAD - 3, y + 118);
    }
    if (showQr) {
      const q = qrModules(m.qrText);
      const qx = CW - PAD - qs;
      const qy = y - 6;
      ctx.fillStyle = "#fff";
      ctx.beginPath();
      ctx.roundRect(qx, qy, qs, qs, 10);
      ctx.fill();
      const inner = qs - 16;
      const cell = inner / q.size;
      ctx.fillStyle = "#111";
      for (let r = 0; r < q.size; r++) {
        for (let c = 0; c < q.size; c++) {
          if (q.data[r * q.size + c]) {
            ctx.fillRect(qx + 8 + c * cell, qy + 8 + r * cell, cell + 0.4, cell + 0.4);
          }
        }
      }
    }
  }
}

/* ------------------------------------------------------------------ */
/* Background                                                          */
/* ------------------------------------------------------------------ */

// Offscreen results for still images, so the expensive work runs once, not every frame.
const bgCache = new WeakMap<Drawable, Map<string, HTMLCanvasElement>>();
function cached(img: Drawable, key: string, make: () => HTMLCanvasElement) {
  if (isVideo(img)) return make();
  let m = bgCache.get(img);
  if (!m) {
    m = new Map();
    bgCache.set(img, m);
  }
  let c = m.get(key);
  if (!c) {
    if (m.size > 12) m.clear();
    c = make();
    m.set(key, c);
  }
  return c;
}

function canvas(w: number, h: number) {
  return host.createCanvas(Math.max(1, Math.round(w)), Math.max(1, Math.round(h)));
}

/** Single-color copy of an image (keeps its alpha), rendered at 2× for crisp text. */
function tinted(img: Drawable, color: string, w: number, h: number) {
  return cached(img, `tint:${color}:${Math.round(w)}x${Math.round(h)}`, () => {
    const c = canvas(w * 2, h * 2);
    const cx = c.getContext("2d")!;
    cx.drawImage(img, 0, 0, c.width, c.height);
    cx.globalCompositeOperation = "source-in";
    cx.fillStyle = color;
    cx.fillRect(0, 0, c.width, c.height);
    return c;
  });
}

let filterSupport: boolean | null = null;
function supportsFilter() {
  if (filterSupport === null) {
    const c = canvas(1, 1).getContext("2d")!;
    c.filter = "blur(2px)";
    filterSupport = c.filter === "blur(2px)";
  }
  return filterSupport;
}

/** Zoomed, blurred copy of the image covering the whole frame (quarter resolution). */
function blurredFill(img: Drawable, W: number, H: number, strength: number) {
  return cached(img, `fill:${W}x${H}:${strength}`, () => {
    const q = 4;
    const c = canvas(W / q, H / q);
    const cx = c.getContext("2d")!;
    const radius = (4 + strength * 0.6) / q;
    if (supportsFilter()) {
      cx.filter = `blur(${radius}px)`;
      // overscan so the blur doesn't fade to transparent at the edges
      const o = radius * 3;
      drawCover(cx, img, -o, -o, c.width + o * 2, c.height + o * 2, 0.5, 0.5, 1.1);
    } else {
      // Safari fallback: downscale hard, then scale back up (bilinear = soft)
      const k = 2 + strength / 12;
      const tiny = canvas(c.width / k, c.height / k);
      drawCover(tiny.getContext("2d")!, img, 0, 0, tiny.width, tiny.height, 0.5, 0.5, 1.1);
      cx.imageSmoothingQuality = "high";
      cx.drawImage(tiny, 0, 0, c.width, c.height);
    }
    return c;
  });
}

/** The image scaled to fit, with feathered edges where it doesn't touch the frame. */
function featheredImage(img: Drawable, dw: number, dh: number, fadeX: boolean, fadeY: boolean) {
  return cached(img, `feather:${Math.round(dw)}x${Math.round(dh)}:${fadeX}:${fadeY}`, () => {
    const c = canvas(dw, dh);
    const cx = c.getContext("2d")!;
    cx.imageSmoothingQuality = "high";
    cx.drawImage(img, 0, 0, c.width, c.height);
    cx.globalCompositeOperation = "destination-in";
    const mask = (x0: number, y0: number, x1: number, y1: number, f: number) => {
      const g = cx.createLinearGradient(x0, y0, x1, y1);
      g.addColorStop(0, "rgba(0,0,0,0)");
      g.addColorStop(f, "rgba(0,0,0,1)");
      g.addColorStop(1 - f, "rgba(0,0,0,1)");
      g.addColorStop(1, "rgba(0,0,0,0)");
      cx.fillStyle = g;
      cx.fillRect(0, 0, c.width, c.height);
    };
    if (fadeX) mask(0, 0, c.width, 0, 0.08);
    if (fadeY) mask(0, 0, 0, c.height, 0.1);
    return c;
  });
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/**
 * New framing after dragging the background by (dx, dy) canvas pixels,
 * so the image follows the finger/mouse 1:1 in every fit mode.
 */
export function panBackground(o: CardOptions, img: Drawable, dx: number, dy: number): Pick<CardOptions, "bgX" | "bgY"> {
  const { w: W, h: H } = FORMATS[o.format];
  const d = dims(img);
  if (!d.w || !d.h) return { bgX: o.bgX, bgY: o.bgY };
  if (o.bgMode === "tile") {
    // the pattern repeats every 2 tiles (mirrored), so framing wraps around
    const th = Math.max(24, H * (o.tileSize / 100));
    const tw = (th * d.w) / d.h;
    const wrap = (v: number) => ((v % 100) + 100) % 100;
    return { bgX: wrap(o.bgX - (dx / (2 * tw)) * 100), bgY: wrap(o.bgY - (dy / (2 * th)) * 100) };
  }
  const s = (o.bgMode === "cover" ? Math.max(W / d.w, H / d.h) : Math.min(W / d.w, H / d.h)) * o.bgZoom;
  // image position is (W - dw) * fx, so a drag of dx changes fx by dx / (W - dw)
  const move = (value: number, delta: number, free: number) =>
    Math.abs(free) < 1 ? value : clamp(value + (delta / free) * 100, 0, 100);
  return { bgX: move(o.bgX, dx, W - d.w * s), bgY: move(o.bgY, dy, H - d.h * s) };
}

/** Pinch/ctrl-wheel zoom: scales the background (or the tiles in mosaic mode). */
export function zoomBackground(o: CardOptions, factor: number): Pick<CardOptions, "bgZoom" | "tileSize"> {
  return o.bgMode === "tile"
    ? { bgZoom: o.bgZoom, tileSize: clamp(o.tileSize * factor, 10, 100) }
    : { bgZoom: clamp(o.bgZoom * factor, 1, 2.5), tileSize: o.tileSize };
}

function drawBackground(ctx: CanvasRenderingContext2D, img: Drawable, o: CardOptions, W: number, H: number) {
  const d = dims(img);
  const fx = o.bgX / 100;
  const fy = o.bgY / 100;

  if (o.bgMode === "cover") {
    drawCover(ctx, img, 0, 0, W, H, fx, fy, o.bgZoom);
    return;
  }

  if (o.bgMode === "tile") {
    const th = Math.max(24, H * (o.tileSize / 100));
    const tw = (th * d.w) / d.h;
    // offset by framing so the user can slide the pattern around
    const ox = -((fx * tw * 2) % (tw * 2));
    const oy = -((fy * th * 2) % (th * 2));
    for (let j = 0, y = oy; y < H; j++, y += th) {
      for (let i = 0, x = ox; x < W; i++, x += tw) {
        const flipX = o.tileMirror && i % 2 === 1;
        const flipY = o.tileMirror && j % 2 === 1;
        if (!flipX && !flipY) {
          ctx.drawImage(img, x, y, tw + 0.5, th + 0.5);
          continue;
        }
        ctx.save();
        ctx.translate(x + (flipX ? tw : 0), y + (flipY ? th : 0));
        ctx.scale(flipX ? -1 : 1, flipY ? -1 : 1);
        ctx.drawImage(img, 0, 0, tw + 0.5, th + 0.5);
        ctx.restore();
      }
    }
    return;
  }

  // blur: blurred fill + whole image centered on top
  ctx.drawImage(blurredFill(img, W, H, o.bgBlur), 0, 0, W, H);
  ctx.fillStyle = "rgba(0,0,0,0.12)";
  ctx.fillRect(0, 0, W, H);
  const s = Math.min(W / d.w, H / d.h) * o.bgZoom;
  const dw = d.w * s;
  const dh = d.h * s;
  const fadeX = dw < W - 1 || o.bgZoom > 1;
  const fadeY = dh < H - 1 || o.bgZoom > 1;
  ctx.drawImage(featheredImage(img, dw, dh, fadeX, fadeY), (W - dw) * fx, (H - dh) * fy, dw, dh);
}

/* ------------------------------------------------------------------ */
/* Scene                                                               */
/* ------------------------------------------------------------------ */

/**
 * Where the card sits on the canvas. cardX/cardY (0–100) slide it across the area
 * it may occupy: inside small margins, and in a story, between the bands that
 * Instagram's own UI covers.
 */
export function cardPlacement(m: CardModel, o: CardOptions, L = layoutCard(m, o)) {
  const { w: W, h: H } = FORMATS[o.format];
  const horizontal = W > H;
  const fit = horizontal
    ? Math.min((0.54 * W) / CW, (0.82 * H) / L.height)
    : Math.min((0.9 * W) / CW, (0.8 * H) / L.height);
  const maxFit = Math.min((0.96 * W) / CW, (0.96 * H) / L.height);
  const s = Math.min(fit * o.cardScale, maxFit);
  const w = CW * s;
  const h = L.height * s;
  const story = o.format === "story";
  const mx = horizontal ? W * 0.05 : W * 0.03;
  const top = story ? STORY_SAFE.top + 20 : H * 0.04;
  const bottom = story ? STORY_SAFE.bottom + 20 : H * 0.04;
  const along = (lo: number, hi: number, p: number, size: number, total: number) =>
    hi > lo ? lo + (hi - lo) * (p / 100) : (total - size) / 2;
  const x = along(mx, W - mx - w, o.cardX, w, W);
  const y = along(top, H - bottom - h, o.cardY, h, H);
  return { x, y, w, h, s, rangeX: W - 2 * mx - w, rangeY: H - top - bottom - h };
}

export function hitCard(m: CardModel, o: CardOptions, px: number, py: number) {
  const r = cardPlacement(m, o);
  return px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h;
}

/** New card position after dragging it by (dx, dy) canvas pixels. */
export function panCard(m: CardModel, o: CardOptions, dx: number, dy: number): Pick<CardOptions, "cardX" | "cardY"> {
  const r = cardPlacement(m, o);
  const move = (v: number, d: number, range: number) => (range > 1 ? clamp(v + (d / range) * 100, 0, 100) : v);
  return { cardX: move(o.cardX, dx, r.rangeX), cardY: move(o.cardY, dy, r.rangeY) };
}

/** Pinch on the card: resize it. */
export function zoomCard(o: CardOptions, factor: number): Pick<CardOptions, "cardScale"> {
  return { cardScale: clamp(o.cardScale * factor, 0.6, 1.2) };
}

export interface RenderExtras {
  safeZone?: boolean;
}

export function renderScene(
  ctx: CanvasRenderingContext2D,
  m: CardModel,
  o: CardOptions,
  assets: CardAssets,
  t: number,
  font: string,
  extras: RenderExtras = {},
) {
  const { w: W, h: H } = FORMATS[o.format];
  const pal = palette(o.base, o.accent);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";

  // Background
  ctx.fillStyle = "#07060b";
  ctx.fillRect(0, 0, W, H);
  if (ready(assets.background)) {
    drawBackground(ctx, assets.background, o, W, H);
  } else {
    const g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, rgba(mix(pal.base, [0, 0, 0], 0.55)));
    g.addColorStop(1, rgba(mix(pal.base, [0, 0, 0], 0.85)));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    const glow = (cx: number, cy: number, r: number, c: RGB, a: number) => {
      const rg = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
      rg.addColorStop(0, rgba(c, a));
      rg.addColorStop(1, rgba(c, 0));
      ctx.fillStyle = rg;
      ctx.fillRect(0, 0, W, H);
    };
    glow(W * 0.15, H * 0.2, Math.max(W, H) * 0.6, pal.accent, 0.35);
    glow(W * 0.9, H * 0.85, Math.max(W, H) * 0.55, mix(pal.accent, [80, 180, 255], 0.5), 0.25);
  }
  if (o.dim > 0) {
    ctx.fillStyle = `rgba(0,0,0,${o.dim / 100})`;
    ctx.fillRect(0, 0, W, H);
  }
  const vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.75);
  vg.addColorStop(0, "rgba(0,0,0,0)");
  vg.addColorStop(1, "rgba(0,0,0,0.45)");
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, W, H);

  // Particles
  if (o.particles) {
    const color: RGB =
      o.particleColor === "accent"
        ? pal.accent
        : o.particleColor === "custom"
          ? hexToRgb(o.particleCustom)
          : STYLE_COLORS[o.particleStyle];
    drawParticles(ctx, W, H, o, color, t);
  }

  const L = layoutCard(m, o);
  const { x, y, s } = cardPlacement(m, o, L);

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  drawCard(ctx, m, o, assets, L, pal, font);
  ctx.restore();

  if (extras.safeZone && o.format === "story") {
    ctx.save();
    ctx.strokeStyle = "rgba(255,255,255,0.55)";
    ctx.setLineDash([14, 12]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, STORY_SAFE.top);
    ctx.lineTo(W, STORY_SAFE.top);
    ctx.moveTo(0, H - STORY_SAFE.bottom);
    ctx.lineTo(W, H - STORY_SAFE.bottom);
    ctx.stroke();
    ctx.restore();
  }
}
