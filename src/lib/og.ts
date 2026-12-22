import { readFile } from "node:fs/promises";
import path from "node:path";
import { createCanvas, GlobalFonts, loadImage, Path2D } from "@napi-rs/canvas";
import {
  buildModel,
  configureRenderer,
  FORMAT_PRESETS,
  FORMATS,
  renderScene,
  STEAM_LOGO_URL,
  type CardAssets,
  type CardOptions,
  type Drawable,
  type FormatKey,
} from "./render";
import { DEMO_PROFILE } from "./demo";
import { OG_SIZE } from "./og-size";
import { optionsFromLink } from "./share";
import { fetchProfile } from "./steam";
import { isSteamAsset, MAX_IMAGE_BYTES } from "./steamHosts";

/*
 * Link-preview image (Open Graph): the same renderer the browser uses, drawn with
 * @napi-rs/canvas. Always landscape, because chat apps crop tall images.
 */

const FONT_DIR = path.join(process.cwd(), "src/assets/fonts");
const WEIGHTS = { 400: "Regular", 500: "Medium", 700: "Bold", 800: "ExtraBold" } as const;

let setUp = false;
function setUpRenderer() {
  if (setUp) return;
  setUp = true;
  // One family per weight: this canvas ignores the weight in `ctx.font` when a
  // family has several faces.
  for (const [w, name] of Object.entries(WEIGHTS)) {
    GlobalFonts.registerFromPath(path.join(FONT_DIR, `Inter-${name}.ttf`), `Inter${w}`);
  }
  configureRenderer({
    createCanvas: (w, h) => createCanvas(w, h) as unknown as HTMLCanvasElement,
    path2D: (d) => new Path2D(d) as unknown as globalThis.Path2D,
    fontFamily: (_family, weight) => `Inter${weight in WEIGHTS ? weight : 400}`,
  });
}

const PUBLIC_DIR = path.join(process.cwd(), "public");

async function fetchImage(src: string | null | undefined): Promise<Drawable | null> {
  if (!src) return null;
  // the example profile's art ships with the site
  if (src.startsWith("/demo/")) {
    const file = path.join(PUBLIC_DIR, path.normalize(src));
    if (!file.startsWith(path.join(PUBLIC_DIR, "demo"))) return null;
    try {
      return (await loadImage(await readFile(file))) as unknown as Drawable;
    } catch {
      return null;
    }
  }
  let url: URL;
  try {
    url = new URL(src);
  } catch {
    return null;
  }
  if (!isSteamAsset(url)) return null;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!res.ok || !isSteamAsset(new URL(res.url))) return null;
    if (Number(res.headers.get("content-length") ?? 0) > MAX_IMAGE_BYTES) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length > MAX_IMAGE_BYTES) return null;
    return (await loadImage(buf)) as unknown as Drawable;
  } catch {
    return null;
  }
}

async function fetchFirst(sources: (string | null | undefined)[]) {
  for (const s of sources) {
    const img = await fetchImage(s);
    if (img) return img;
  }
  return null;
}

/** The link's design, moved to landscape when it was made for another format. */
function previewOptions(format: FormatKey, config: string | null): CardOptions {
  const o = optionsFromLink(format, config);
  if (o.format === "landscape") return o;
  return { ...o, format: "landscape", ...FORMAT_PRESETS.landscape, bgX: 50, bgZoom: 1, cardScale: 1 };
}

/**
 * An empty profile means the example one. Throws ProfileError when a Steam
 * profile can't be read.
 */
export async function renderPreview(profileInput: string, format: FormatKey, config: string | null) {
  setUpRenderer();
  const profile = profileInput ? await fetchProfile(profileInput) : DEMO_PROFILE;
  const o = previewOptions(format, config);
  // Uploaded images never reach a link, so the showcase falls back to the game's art.
  const model = buildModel(profile, o, { art: null, logo: null });

  const emoteSrcs = [...new Set(model.bio.filter((s) => s.type === "emote" && s.src).map((s) => s.src!))];
  const [avatar, frame, flag, badge, background, showcaseArt, showcaseLogo, steamLogo, emoteImgs] = await Promise.all([
    fetchImage(profile.avatar),
    fetchImage(profile.frame),
    fetchImage(model.flag),
    fetchImage(profile.badge?.icon),
    fetchImage(profile.background),
    fetchFirst([model.showcase?.art, ...(model.showcase?.artFallbacks ?? [])]),
    fetchImage(model.showcase?.logo),
    fetchImage(STEAM_LOGO_URL),
    Promise.all(emoteSrcs.map(async (s) => [s, await fetchImage(s)] as const)),
  ]);
  const emotes = new Map<string, Drawable>();
  for (const [s, img] of emoteImgs) if (img) emotes.set(s, img);
  const assets: CardAssets = { avatar, frame, flag, badge, background, showcaseArt, showcaseLogo, steamLogo, emotes };

  const { w: W, h: H } = FORMATS.landscape;
  const scene = createCanvas(W, H);
  renderScene(scene.getContext("2d") as unknown as CanvasRenderingContext2D, model, o, assets, 0, "Inter");

  // 16:9 → 1.91:1: full width, a thin crop off the top and bottom.
  const out = createCanvas(OG_SIZE.width, OG_SIZE.height);
  const ctx = out.getContext("2d");
  ctx.imageSmoothingQuality = "high";
  const srcH = (OG_SIZE.height * W) / OG_SIZE.width;
  ctx.drawImage(scene, 0, (H - srcH) / 2, W, srcH, 0, 0, OG_SIZE.width, OG_SIZE.height);
  // JPEG keeps it small: WhatsApp drops previews that are too heavy.
  return out.encode("jpeg", 86);
}
