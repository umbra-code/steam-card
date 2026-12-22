import { LANGS } from "./i18n";
import { DEFAULT_OPTIONS, FORMAT_PRESETS, FORMATS, PARTICLE_STYLES, type CardOptions, type FormatKey } from "./render";
import { normalizeHex } from "./themes";
import { ALL_STATS, type StatKey } from "./types";

/*
 * Shareable links: /?p=<profile>&format=<format>&c=<config>
 *
 * `c` holds only what differs from the defaults for that format, as base64url
 * JSON, so a link with a theme and a couple of tweaks stays short. Everything read
 * back goes through sanitize(): links are untrusted input, and the server renders
 * them into preview images.
 */

export const SHARE_PARAMS = { profile: "p", format: "format", config: "c" } as const;

/** Defaults a link is compared against: the format's preset placement. */
export function baseOptions(format: FormatKey, cardLang: CardOptions["cardLang"] = DEFAULT_OPTIONS.cardLang): CardOptions {
  return { ...DEFAULT_OPTIONS, ...FORMAT_PRESETS[format], format, cardLang };
}

const round = (v: number) => Math.round(v * 100) / 100;

type Diff = Record<string, unknown>;

function diff(o: CardOptions, base: CardOptions): Diff {
  const out: Diff = {};
  for (const key of Object.keys(base) as (keyof CardOptions)[]) {
    if (key === "format") continue;
    const v = o[key];
    const b = base[key];
    if (key === "custom" || key === "overrides") {
      const sub: Diff = {};
      for (const [k, sv] of Object.entries(v as object)) {
        if (sv !== (b as Record<string, unknown>)[k]) sub[k] = typeof sv === "number" ? round(sv) : sv;
      }
      if (Object.keys(sub).length) out[key] = sub;
    } else if (Array.isArray(v)) {
      if (JSON.stringify(v) !== JSON.stringify(b)) out[key] = v;
    } else if (typeof v === "number") {
      if (round(v) !== round(b as number)) out[key] = round(v);
    } else if (v !== b) {
      out[key] = v;
    }
  }
  // The card language always travels, so the receiver's own language doesn't replace it.
  out.cardLang = o.cardLang;
  return out;
}

function toBase64Url(text: string) {
  const bytes = new TextEncoder().encode(text);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(s: string) {
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/"));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}

export function encodeConfig(o: CardOptions): string {
  return toBase64Url(JSON.stringify(diff(o, baseOptions(o.format))));
}

/* ---------- reading untrusted values ---------- */

const MAX_CONFIG = 4000;

const num = (v: unknown, lo: number, hi: number) =>
  typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : undefined;
const bool = (v: unknown) => (typeof v === "boolean" ? v : undefined);
const oneOf = <T>(v: unknown, list: readonly T[]) => (list.includes(v as T) ? (v as T) : undefined);
const hex = (v: unknown) => (typeof v === "string" ? (normalizeHex(v) ?? undefined) : undefined);
const text = (v: unknown, max: number) =>
  // control characters out; the canvas draws a single line anyway
  typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]/g, " ").slice(0, max) : undefined;

function sanitize(raw: Diff): Partial<CardOptions> {
  const r = raw as Record<string, unknown>;
  const out: Partial<CardOptions> = {
    cardX: num(r.cardX, 0, 100),
    cardY: num(r.cardY, 0, 100),
    cardScale: num(r.cardScale, 0.6, 1.2),
    base: hex(r.base),
    accent: hex(r.accent),
    dim: num(r.dim, 0, 90),
    bgMode: oneOf(r.bgMode, ["blur", "cover", "tile"] as const),
    bgBlur: num(r.bgBlur, 0, 100),
    tileSize: num(r.tileSize, 10, 100),
    tileMirror: bool(r.tileMirror),
    bgX: num(r.bgX, 0, 100),
    bgY: num(r.bgY, 0, 100),
    bgZoom: num(r.bgZoom, 1, 2.5),
    particles: bool(r.particles),
    particleStyle: oneOf(r.particleStyle, PARTICLE_STYLES),
    particleColor: oneOf(r.particleColor, ["original", "accent", "custom"] as const),
    particleCustom: hex(r.particleCustom),
    density: oneOf(r.density, ["light", "medium", "high"] as const),
    avatarFrame: bool(r.avatarFrame),
    qr: bool(r.qr),
    showBio: bool(r.showBio),
    showFriendCode: bool(r.showFriendCode),
    showBadge: bool(r.showBadge),
    showLogo: bool(r.showLogo),
    fps: oneOf(r.fps, [30, 60] as const),
    duration: oneOf(r.duration, [10, 20] as const),
    showcase: oneOf(r.showcase, ["auto", "custom", "none"] as const),
    showcaseGame: typeof r.showcaseGame === "string" && /^\d{1,10}$/.test(r.showcaseGame) ? r.showcaseGame : undefined,
    cardLang: oneOf(r.cardLang, LANGS),
  };
  if (Array.isArray(r.stats)) {
    // Not cut to 4 here: choices the profile doesn't have are kept but not drawn,
    // and the card shows the first 4 it has.
    out.stats = [...new Set(r.stats.filter((k): k is StatKey => ALL_STATS.includes(k as StatKey)))];
  }
  if (r.custom && typeof r.custom === "object") {
    const c = r.custom as Record<string, unknown>;
    out.custom = {
      ...DEFAULT_OPTIONS.custom,
      ...strip({ label: text(c.label, 40), title: text(c.title, 80), subtitle: text(c.subtitle, 120), imageX: num(c.imageX, 0, 100), imageY: num(c.imageY, 0, 100), imageZoom: num(c.imageZoom, 1, 3) }),
    };
  }
  if (r.overrides && typeof r.overrides === "object") {
    const v = r.overrides as Record<string, unknown>;
    out.overrides = {
      ...DEFAULT_OPTIONS.overrides,
      ...strip({ name: text(v.name, 64), handle: text(v.handle, 64), bio: text(v.bio, 300), location: text(v.location, 64) }),
    };
  }
  return strip(out);
}

/** Drops the fields that didn't pass validation. */
function strip<T extends object>(o: T): { [K in keyof T]?: Exclude<T[K], undefined> } {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as { [K in keyof T]?: Exclude<T[K], undefined> };
}

export function decodeConfig(s: string | null | undefined): Partial<CardOptions> {
  if (!s || s.length > MAX_CONFIG) return {};
  try {
    const raw = JSON.parse(fromBase64Url(s));
    return raw && typeof raw === "object" && !Array.isArray(raw) ? sanitize(raw) : {};
  } catch {
    return {};
  }
}

export function parseFormat(v: string | null | undefined): FormatKey | null {
  return v && v in FORMATS ? (v as FormatKey) : null;
}

/** Full options for a link: the format's defaults plus what the link changes. */
export function optionsFromLink(format: FormatKey, config: string | null | undefined, cardLang?: CardOptions["cardLang"]) {
  return { ...baseOptions(format, cardLang), ...decodeConfig(config) };
}

/**
 * Short profile id for links: the custom URL name when there is one, else the
 * SteamID64. Empty for the example profile, which is what a link without one shows.
 */
export function profileKey(p: { url: string; steamid: string; demo?: boolean }) {
  if (p.demo) return "";
  return p.url.match(/\/id\/([^/]+)/)?.[1] ?? p.steamid;
}

export function buildShareQuery(profile: string, o: CardOptions) {
  const q = new URLSearchParams();
  if (profile) q.set(SHARE_PARAMS.profile, profile);
  if (o.format !== "landscape") q.set(SHARE_PARAMS.format, o.format);
  q.set(SHARE_PARAMS.config, encodeConfig(o));
  return q.toString();
}
