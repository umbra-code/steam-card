"use client";

import Link from "next/link";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { loadFirst, loadImage, loadVideo } from "@/lib/assets";
import { DEFAULT_PROFILE } from "@/lib/config";
import { DEMO_PROFILE } from "@/lib/demo";
import { CARD, LANGS, UI, type Lang } from "@/lib/i18n";
import {
  buildModel,
  DEFAULT_OPTIONS,
  EMPTY_ASSETS,
  FORMAT_PRESETS,
  FORMATS,
  hitCard,
  panBackground,
  panCard,
  PARTICLE_STYLES,
  renderScene,
  STEAM_LOGO_URL,
  zoomBackground,
  zoomCard,
  type CardAssets,
  type CardOptions,
  type Drawable,
  type FormatKey,
} from "@/lib/render";
import { buildShareQuery, optionsFromLink, parseFormat, profileKey, SHARE_PARAMS } from "@/lib/share";
import { findTheme, normalizeHex, THEMES } from "@/lib/themes";
import { ALL_STATS, type StatKey, type SteamProfile } from "@/lib/types";
import { usePreviewGestures } from "./usePreviewGestures";

const STORAGE_KEY = "playercard:v1";
const HINT_KEY = "playercard:gesture-hint";
type Tab = "format" | "style" | "content" | "effects";
type ExportKind = "png" | "video";

interface Uploads {
  bg: { url: string; video: boolean } | null;
  art: string | null;
  logo: string | null;
  avatar: string | null;
  frame: string | null;
}

/* ------------------------------------------------------------------ */
/* Small controls                                                      */
/* ------------------------------------------------------------------ */

function Segmented<T extends string | number>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { value: T; label: React.ReactNode }[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="segmented" role="radiogroup">
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          className={o.value === value ? "active" : ""}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="toggle">
      <span>{label}</span>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="switch" aria-hidden />
    </label>
  );
}

function Field({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return (
    <div className="field">
      <div className="field-label">{label}</div>
      {children}
      {hint && <div className="hint">{hint}</div>}
    </div>
  );
}

/**
 * Range input plus an exact value field, for fine adjustments. `scale` converts
 * the stored value to what's shown (e.g. 0.85 → 85 %).
 */
function Slider({
  value,
  min,
  max,
  step = 1,
  onChange,
  suffix = "%",
  scale = 1,
  decimals = 0,
  label,
}: {
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (v: number) => void;
  suffix?: string;
  scale?: number;
  decimals?: number;
  /** accessible name for the number field */
  label?: string;
}) {
  const shown = Number((value * scale).toFixed(decimals));
  // what's being typed; applied as soon as it's a number, cleared on blur
  const [draft, setDraft] = useState<string | null>(null);
  const commit = (text: string) => {
    const n = Number(text.replace(",", "."));
    if (text.trim() !== "" && Number.isFinite(n)) onChange(Math.min(max, Math.max(min, n / scale)));
  };
  return (
    <div className="slider">
      <input type="range" min={min} max={max} step={step} value={value} aria-label={label} onChange={(e) => onChange(Number(e.target.value))} />
      <label className="slider-value">
        <input
          type="number"
          inputMode="decimal"
          aria-label={label}
          min={min * scale}
          max={max * scale}
          step={Number((step * scale).toFixed(4))}
          value={draft ?? shown}
          onChange={(e) => {
            setDraft(e.target.value);
            commit(e.target.value);
          }}
          onBlur={() => setDraft(null)}
        />
        <span>{suffix}</span>
      </label>
    </div>
  );
}

/** Hex text input with a swatch that opens the native color picker. */
function HexField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  // `draft` is what's typed; while it isn't a valid hex the last valid color stays applied
  const [draft, setDraft] = useState<string | null>(null);
  const shown = draft ?? value.toUpperCase();
  const valid = normalizeHex(shown) !== null;
  const id = useId();
  return (
    // a <div>, not a <label>: a label would send every click to the color input inside it
    <div className="hex">
      <label className="hex-label" htmlFor={id}>
        {label}
      </label>
      <span className={`hex-box ${valid ? "" : "invalid"}`}>
        <span className="hex-swatch" style={{ background: value }}>
          <input
            type="color"
            value={value}
            onChange={(e) => {
              setDraft(null);
              onChange(e.target.value);
            }}
            aria-label={label}
          />
        </span>
        <input
          id={id}
          type="text"
          value={shown}
          maxLength={7}
          spellCheck={false}
          onChange={(e) => {
            setDraft(e.target.value);
            const hex = normalizeHex(e.target.value);
            if (hex && e.target.value.replace("#", "").length === 6) onChange(hex);
          }}
          onBlur={() => {
            const hex = normalizeHex(shown);
            if (hex) onChange(hex);
            setDraft(null);
          }}
        />
      </span>
    </div>
  );
}

function FileButton({
  label,
  accept,
  onFile,
}: {
  label: string;
  accept: string;
  onFile: (f: File) => void;
}) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <>
      <button type="button" className="btn ghost" onClick={() => ref.current?.click()}>
        {label}
      </button>
      <input
        ref={ref}
        type="file"
        accept={accept}
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onFile(f);
          e.target.value = "";
        }}
      />
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

function pickVideoMime() {
  if (typeof MediaRecorder === "undefined") return null;
  const candidates = [
    "video/mp4;codecs=avc1.640033",
    "video/mp4;codecs=avc1.640028",
    "video/mp4;codecs=avc1",
    "video/mp4",
    "video/webm;codecs=vp9",
    "video/webm;codecs=vp8",
    "video/webm",
  ];
  return candidates.find((m) => MediaRecorder.isTypeSupported(m)) ?? null;
}

function slug(s: string) {
  return (
    s
      .normalize("NFKD")
      .replace(/[^\w-]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .toLowerCase() || "card"
  );
}

function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

async function shareBlob(blob: Blob, name: string) {
  const file = new File([blob], name, { type: blob.type });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return true;
    } catch (e) {
      if ((e as Error).name === "AbortError") return true;
    }
  }
  return false;
}

function LinkIcon({ done }: { done: boolean }) {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {done ? (
        <path d="M20 6 9 17l-5-5" />
      ) : (
        <>
          <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
          <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
        </>
      )}
    </svg>
  );
}

function FormatThumb({ format }: { format: FormatKey }) {
  const { w, h } = FORMATS[format];
  const s = 34 / Math.max(w, h);
  return <span className="format-thumb" style={{ width: w * s, height: h * s }} />;
}

/* ------------------------------------------------------------------ */
/* Studio                                                              */
/* ------------------------------------------------------------------ */

interface Saved {
  lang: Lang;
  input: string;
  opts: CardOptions;
}

function readSaved(): Saved {
  let saved: Partial<Saved> | null = null;
  try {
    saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null");
  } catch {
    /* ignore */
  }
  const navLang = navigator.language.slice(0, 2) as Lang;
  const lang: Lang = saved?.lang && LANGS.includes(saved.lang) ? saved.lang : LANGS.includes(navLang) ? navLang : "en";
  const o = saved?.opts;
  let opts: CardOptions = o
    ? {
        ...DEFAULT_OPTIONS,
        ...o,
        custom: { ...DEFAULT_OPTIONS.custom, ...o.custom },
        overrides: { ...DEFAULT_OPTIONS.overrides, ...o.overrides },
      }
    : { ...DEFAULT_OPTIONS, cardLang: lang };
  // Links override what was saved: /?p=<profile>&format=story, and shared cards
  // (&c=<config>) bring their whole design.
  const params = new URLSearchParams(location.search);
  const format = parseFormat(params.get(SHARE_PARAMS.format));
  const config = params.get(SHARE_PARAMS.config);
  if (config) opts = optionsFromLink(format ?? "landscape", config, lang);
  else if (format) Object.assign(opts, { format, ...FORMAT_PRESETS[format] });
  return { lang, input: params.get(SHARE_PARAMS.profile) ?? saved?.input ?? "", opts };
}

async function requestProfile(value: string): Promise<{ profile: SteamProfile } | { error: string }> {
  try {
    const res = await fetch(`/api/profile?profile=${encodeURIComponent(value.trim())}`);
    const data = await res.json();
    if (!res.ok) return { error: data.error ?? "unavailable" };
    return { profile: data as SteamProfile };
  } catch {
    return { error: "unavailable" };
  }
}

function detectFileShare() {
  try {
    const f = new File([new Blob(["x"], { type: "image/png" })], "x.png", { type: "image/png" });
    return !!navigator.canShare?.({ files: [f] });
  } catch {
    return false;
  }
}

export default function Studio({ fontFamily }: { fontFamily: string }) {
  const [initial] = useState(readSaved);
  const [lang, setLang] = useState<Lang>(initial.lang);
  const t = UI[lang];

  const [input, setInput] = useState(initial.input);
  const [profile, setProfile] = useState<SteamProfile>(DEMO_PROFILE);
  // Steam profile to fetch on start: the last one used, or a configured default.
  // With neither, the example profile is already there.
  const [startProfile] = useState(() => initial.input || DEFAULT_PROFILE);
  const [loading, setLoading] = useState(!!startProfile);
  const [error, setError] = useState<string | null>(null);
  const [opts, setOpts] = useState<CardOptions>(initial.opts);
  const [tab, setTab] = useState<Tab>("format");
  const [uploads, setUploads] = useState<Uploads>({ bg: null, art: null, logo: null, avatar: null, frame: null });
  const [assets, setAssets] = useState<CardAssets>(EMPTY_ASSETS);
  const [safeZone, setSafeZone] = useState(false);
  const [hintSeen, setHintSeen] = useState(() => localStorage.getItem(HINT_KEY) === "1");
  const [exportKind, setExportKind] = useState<ExportKind>("png");
  const [recording, setRecording] = useState<{ progress: number } | null>(null);
  const [busy, setBusy] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef({ model: buildModel(DEMO_PROFILE, DEFAULT_OPTIONS, { art: null, logo: null }), opts, assets, safeZone });
  const timeOrigin = useRef(0);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const cancelledRef = useRef(false);

  const set = useCallback(<K extends keyof CardOptions>(key: K, value: CardOptions[K]) => {
    setOpts((o) => ({ ...o, [key]: value }));
  }, []);

  /* ---------- persistence ---------- */
  const applyResult = useCallback((r: Awaited<ReturnType<typeof requestProfile>>, resetShowcase: boolean) => {
    setLoading(false);
    if ("error" in r) {
      setError(r.error);
      return;
    }
    setError(null);
    setProfile(r.profile);
    if (resetShowcase) setOpts((o) => ({ ...o, showcaseGame: "" }));
  }, []);

  const loadProfile = useCallback(
    async (value: string) => {
      const v = value.trim();
      if (!v) return;
      setLoading(true);
      setError(null);
      applyResult(await requestProfile(v), true);
    },
    [applyResult],
  );

  // On start: the last profile (keeping the saved showcase choice), or the default one.
  const restored = useRef(false);
  useEffect(() => {
    if (restored.current) return;
    restored.current = true;
    if (startProfile) requestProfile(startProfile).then((r) => applyResult(r, false));
    // What the link carried now lives in the saved state; a clean URL means a reload
    // won't bring the shared design back over later edits.
    if (location.search) history.replaceState(history.state, "", location.pathname + location.hash);
  }, [startProfile, applyResult]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ lang, opts, input }));
  }, [lang, opts, input]);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  /* ---------- model + assets ---------- */
  const model = useMemo(
    () => buildModel(profile, opts, { art: uploads.art, logo: uploads.logo }),
    [profile, opts, uploads.art, uploads.logo],
  );

  const showcaseArt = model.showcase?.art ?? null;
  const showcaseFallbacks = model.showcase?.artFallbacks.join("|") ?? "";
  const showcaseLogo = model.showcase?.logo ?? null;

  useEffect(() => {
    let alive = true;
    (async () => {
      const bgSrc = uploads.bg ?? (profile.backgroundVideo ? { url: profile.backgroundVideo, video: true } : profile.background ? { url: profile.background, video: false } : null);
      const emoteSrcs = profile.bio.filter((s) => s.type === "emote" && s.src).map((s) => s.src!);
      const [avatar, frame, flag, badge, background, art, logo, emoteImgs, steamLogo] = await Promise.all([
        loadImage(uploads.avatar ?? profile.avatar),
        loadImage(uploads.frame ?? profile.frame),
        loadImage(profile.flag),
        loadImage(profile.badge?.icon),
        bgSrc
          ? bgSrc.video
            ? loadVideo(bgSrc.url).then<Drawable | null>((v) => v ?? loadImage(profile.background))
            : loadImage(bgSrc.url)
          : Promise.resolve(null),
        loadFirst([showcaseArt, ...(showcaseFallbacks ? showcaseFallbacks.split("|") : [])]),
        loadImage(showcaseLogo),
        Promise.all(emoteSrcs.map((s) => loadImage(s).then((img) => [s, img] as const))),
        loadImage(STEAM_LOGO_URL),
      ]);
      if (!alive) return;
      const emotes = new Map<string, HTMLImageElement>();
      for (const [s, img] of emoteImgs) if (img) emotes.set(s, img);
      setAssets({ avatar, frame, flag, badge, background, showcaseArt: art, showcaseLogo: logo, steamLogo, emotes });
    })();
    return () => {
      alive = false;
    };
  }, [profile, uploads.bg, uploads.avatar, uploads.frame, showcaseArt, showcaseFallbacks, showcaseLogo]);

  // Pause video backgrounds that are no longer used.
  useEffect(() => {
    const bg = assets.background;
    return () => {
      if (bg instanceof HTMLVideoElement) bg.pause();
    };
  }, [assets.background]);

  useEffect(() => {
    stateRef.current = { model, opts, assets, safeZone };
  }, [model, opts, assets, safeZone]);

  /* ---------- gestures on the preview ---------- */
  // The card is drawn over the background: a gesture that starts on the card moves
  // the card, anywhere else it moves the background.
  usePreviewGestures(canvasRef, {
    enabled: () => !recorderRef.current,
    hitCard: (px, py) => hitCard(stateRef.current.model, stateRef.current.opts, px, py),
    hasBackground: () => !!stateRef.current.assets.background,
    pan: (target, dx, dy) => {
      const { model, assets } = stateRef.current;
      const bg = assets.background;
      setOpts((o) =>
        target === "card"
          ? { ...o, ...panCard(model, o, dx, dy) }
          : bg
            ? { ...o, ...panBackground(o, bg, dx, dy) }
            : o,
      );
    },
    zoom: (target, factor) =>
      setOpts((o) => ({ ...o, ...(target === "card" ? zoomCard(o, factor) : zoomBackground(o, factor)) })),
    reset: (target) =>
      setOpts((o) =>
        target === "card"
          ? { ...o, cardX: FORMAT_PRESETS[o.format].cardX, cardY: FORMAT_PRESETS[o.format].cardY, cardScale: 1 }
          : { ...o, bgX: 50, bgY: FORMAT_PRESETS[o.format].bgY, bgZoom: 1, tileSize: DEFAULT_OPTIONS.tileSize },
      ),
    onInteract: () => {
      if (hintSeen) return;
      setHintSeen(true);
      localStorage.setItem(HINT_KEY, "1");
    },
  });

  /* ---------- preview loop ---------- */
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    let raf = 0;
    timeOrigin.current = performance.now();
    const loop = (now: number) => {
      const s = stateRef.current;
      const { w, h } = FORMATS[s.opts.format];
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      const elapsed = ((now - timeOrigin.current) / 1000) % s.opts.duration;
      renderScene(ctx, s.model, s.opts, s.assets, elapsed, fontFamily, {
        safeZone: s.safeZone && !recorderRef.current,
      });
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [fontFamily]);

  useEffect(() => {
    // make sure every weight is ready for canvas text
    const fam = fontFamily.split(",")[0];
    Promise.all([400, 500, 700, 800].map((w) => document.fonts.load(`${w} 20px ${fam}`))).catch(() => {});
  }, [fontFamily]);

  /* ---------- export ---------- */
  const baseName = `${slug(model.name)}-${opts.format}`;

  const makePng = useCallback(async () => {
    const s = stateRef.current;
    const { w, h } = FORMATS[s.opts.format];
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const ctx = c.getContext("2d")!;
    renderScene(ctx, s.model, s.opts, s.assets, s.opts.duration * 0.25, fontFamily);
    return new Promise<Blob>((resolve, reject) =>
      c.toBlob((b) => (b ? resolve(b) : reject(new Error("toBlob failed"))), "image/png"),
    );
  }, [fontFamily]);

  const recordVideo = useCallback(async (): Promise<Blob | null> => {
    const canvas = canvasRef.current;
    const mime = pickVideoMime();
    if (!canvas || !mime) {
      alert(t.videoUnsupported);
      return null;
    }
    const s = stateRef.current;
    const { w, h } = FORMATS[s.opts.format];
    const stream = canvas.captureStream(s.opts.fps);
    const rec = new MediaRecorder(stream, {
      mimeType: mime,
      videoBitsPerSecond: Math.round(((w * h) / (1920 * 1080)) * (s.opts.fps === 60 ? 16e6 : 10e6)),
    });
    const chunks: Blob[] = [];
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    cancelledRef.current = false;
    recorderRef.current = rec;
    const duration = s.opts.duration * 1000;
    // restart the loop clock so the clip starts at t=0 and loops seamlessly
    timeOrigin.current = performance.now();
    const bg = s.assets.background;
    if (bg instanceof HTMLVideoElement) bg.currentTime = 0;
    setRecording({ progress: 0 });
    const done = new Promise<void>((resolve) => (rec.onstop = () => resolve()));
    rec.start(250);
    const started = performance.now();
    const tick = setInterval(() => {
      const p = Math.min(1, (performance.now() - started) / duration);
      setRecording({ progress: p });
      if (p >= 1 && rec.state === "recording") rec.stop();
    }, 100);
    await done;
    clearInterval(tick);
    stream.getTracks().forEach((tr) => tr.stop());
    recorderRef.current = null;
    setRecording(null);
    if (cancelledRef.current) return null;
    return new Blob(chunks, { type: mime.split(";")[0] });
  }, [t.videoUnsupported]);

  const cancelRecording = () => {
    cancelledRef.current = true;
    recorderRef.current?.stop();
  };

  const runExport = async (mode: "download" | "share") => {
    if (busy) return;
    setBusy(true);
    try {
      const blob = exportKind === "png" ? await makePng() : await recordVideo();
      if (!blob) return;
      const ext = blob.type.includes("mp4") ? "mp4" : blob.type.includes("webm") ? "webm" : "png";
      const name = `${baseName}.${ext}`;
      if (mode === "share" && (await shareBlob(blob, name))) return;
      downloadBlob(blob, name);
    } finally {
      setBusy(false);
    }
  };

  const [canShare] = useState(detectFileShare);

  /* ---------- link to this card ---------- */
  const [linkCopied, setLinkCopied] = useState(false);
  const copiedTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(copiedTimer.current), []);
  // Uploads are local files: links can't carry them.
  const hasUploads = !!(uploads.bg || uploads.art || uploads.logo || uploads.avatar || uploads.frame);
  const copyLink = async () => {
    const url = `${location.origin}/?${buildShareQuery(profileKey(profile), opts)}`;
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      window.prompt(t.copyLink, url);
      return;
    }
    setLinkCopied(true);
    clearTimeout(copiedTimer.current);
    copiedTimer.current = setTimeout(() => setLinkCopied(false), 2000);
  };

  /* ---------- uploads ---------- */
  const replaceUpload = (key: keyof Uploads, value: Uploads[keyof Uploads]) => {
    setUploads((u) => {
      const prev = u[key];
      const prevUrl = typeof prev === "string" ? prev : prev?.url;
      if (prevUrl?.startsWith("blob:")) URL.revokeObjectURL(prevUrl);
      return { ...u, [key]: value };
    });
  };

  /* ---------- derived UI ---------- */
  const activeTheme = findTheme(opts.base, opts.accent);
  const fmt = FORMATS[opts.format];
  const horizontal = fmt.w > fmt.h;
  // the position buttons are shortcuts; after a free drag none of them is active
  const mainAxis = horizontal ? opts.cardX : opts.cardY;
  const crossAxis = horizontal ? opts.cardY : opts.cardX;
  const snappedPosition =
    crossAxis !== 50 ? "" : mainAxis === 0 ? "start" : mainAxis === 50 ? "center" : mainAxis === 100 ? "end" : "";
  const availableStats = ALL_STATS.filter((k) => typeof profile.stats[k] === "number");
  const toggleStat = (k: StatKey) => {
    setOpts((o) => {
      // Only stats this profile has count towards the 4: a choice saved from another
      // profile (or the defaults) would otherwise fill slots that can't be seen or
      // unselected. Hidden choices are kept, in case that profile comes back.
      const has = o.stats.includes(k);
      if (has) return { ...o, stats: o.stats.filter((s) => s !== k) };
      const shown = o.stats.filter((s) => availableStats.includes(s));
      if (shown.length >= 4) return o;
      return { ...o, stats: [...o.stats, k] };
    });
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    loadProfile(input);
  };

  const showExample = () => {
    setInput("");
    if (DEFAULT_PROFILE) {
      loadProfile(DEFAULT_PROFILE);
    } else {
      setError(null);
      setProfile(DEMO_PROFILE);
      setOpts((o) => ({ ...o, showcaseGame: "" }));
    }
    document.getElementById("studio")?.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <div className="page">
      <header className="topbar">
        <Link className="brand" href="/">
          <span className="brand-mark" aria-hidden />
          Playercard
        </Link>
        <nav>
          <button type="button" className="link" onClick={showExample}>
            {t.demo}
          </button>
          <a className="link" href="#how">
            {t.how}
          </a>
          <div className="lang">
            {LANGS.map((l) => (
              <button key={l} type="button" className={l === lang ? "active" : ""} onClick={() => setLang(l)}>
                {l.toUpperCase()}
              </button>
            ))}
          </div>
        </nav>
      </header>

      <section className="hero">
        <h1>{t.heroTitle}</h1>
        <p>{t.tagline}</p>
        <form className="load" onSubmit={submit}>
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={t.inputPlaceholder}
            aria-label={t.inputPlaceholder}
            spellCheck={false}
            autoComplete="off"
          />
          <button className="btn primary" type="submit" disabled={loading || !input.trim()}>
            {loading ? t.loading : t.load}
          </button>
        </form>
        {error && <div className="alert error">{t.errors[error as keyof typeof t.errors] ?? t.errors.unavailable}</div>}
        {profile.isPrivate && <div className="alert warn">{t.privateWarning}</div>}
      </section>

      <main className="studio" id="studio" style={{ ["--ar" as string]: fmt.h / fmt.w }}>
        <section className="preview-col">
          <div className="preview-head">
            <h2>{t.preview}</h2>
            {profile.demo && <span className="chip">{t.demoBadge}</span>}
            <span className="chip mono">
              {fmt.w} × {fmt.h} · {fmt.ratio} · {opts.fps} FPS
            </span>
          </div>
          <div className={`stage ${horizontal ? "wide" : "tall"} ${loading ? "loading" : ""}`}>
            <canvas
              ref={canvasRef}
              width={fmt.w}
              height={fmt.h}
              className={loading ? "" : "draggable"}
              style={{ aspectRatio: `${fmt.w} / ${fmt.h}` }}
            />
            {!loading && !hintSeen && <div className="gesture-hint">{t.gestureHint}</div>}
            {loading && (
              <div className="stage-overlay">
                <span className="spinner" aria-hidden />
                {t.loading}
              </div>
            )}
          </div>

          <div className="export">
            <div className="export-row">
              <Segmented<ExportKind>
                value={exportKind}
                onChange={setExportKind}
                options={[
                  {
                    value: "png",
                    label: (
                      <>
                        <span className="hide-sm">{t.png}</span>
                        <span className="show-sm">PNG</span>
                      </>
                    ),
                  },
                  {
                    value: "video",
                    label: (
                      <>
                        {t.video}
                        <span className="hide-sm"> · {opts.duration}s</span>
                      </>
                    ),
                  },
                ]}
              />
              <div className="export-actions">
                {recording ? (
                  <>
                    <div className="progress" aria-label={t.exporting}>
                      <div style={{ width: `${recording.progress * 100}%` }} />
                      <span>
                        {t.exporting} {Math.round(recording.progress * 100)}%
                      </span>
                    </div>
                    <button type="button" className="btn ghost" onClick={cancelRecording}>
                      {t.cancel}
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      className="btn ghost link-btn"
                      disabled={loading}
                      onClick={copyLink}
                      title={t.copyLink}
                      aria-label={linkCopied ? t.linkCopied : t.copyLink}
                    >
                      <LinkIcon done={linkCopied} />
                      <span className="hide-sm">{linkCopied ? t.linkCopied : t.copyLink}</span>
                    </button>
                    {canShare && (
                      <button type="button" className="btn ghost" disabled={busy} onClick={() => runExport("share")}>
                        {t.share}
                      </button>
                    )}
                    <button type="button" className="btn primary" disabled={busy} onClick={() => runExport("download")}>
                      {t.download}
                      <span className="hide-sm"> {exportKind === "png" ? "PNG" : "MP4"}</span>
                    </button>
                  </>
                )}
              </div>
            </div>
            {exportKind === "video" && <p className="hint">{t.videoNote}</p>}
            {hasUploads && <p className="hint">{t.linkUploadsNote}</p>}
          </div>
        </section>

        <aside className="panel">
          <div className="tabs" role="tablist">
            {(
              [
                ["format", t.tabFormat],
                ["style", t.tabStyle],
                ["content", t.tabContent],
                ["effects", t.tabEffects],
              ] as [Tab, string][]
            ).map(([k, label]) => (
              <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? "active" : ""} onClick={() => setTab(k)}>
                {label}
              </button>
            ))}
          </div>

          <div className="panel-body">
            {tab === "format" && (
              <>
                <Field label={t.format}>
                  <div className="formats">
                    {(Object.keys(FORMATS) as FormatKey[]).map((f) => (
                      <button
                        key={f}
                        type="button"
                        className={`format ${opts.format === f ? "active" : ""}`}
                        onClick={() => setOpts((o) => ({ ...o, format: f, ...FORMAT_PRESETS[f] }))}
                      >
                        <FormatThumb format={f} />
                        <span className="format-name">
                          {t.formats[f]} <em>{FORMATS[f].ratio}</em>
                        </span>
                        <span className="format-hint">{t.formatHints[f]}</span>
                      </button>
                    ))}
                  </div>
                </Field>
                <Field label={t.position}>
                  <Segmented
                    value={snappedPosition}
                    onChange={(v) => {
                      const p = { start: 0, center: 50, end: 100 }[v as "start" | "center" | "end"];
                      setOpts((o) => ({ ...o, ...(horizontal ? { cardX: p, cardY: 50 } : { cardX: 50, cardY: p }) }));
                    }}
                    options={[
                      { value: "start", label: horizontal ? t.posStart.h : t.posStart.v },
                      { value: "center", label: t.posCenter },
                      { value: "end", label: horizontal ? t.posEnd.h : t.posEnd.v },
                    ]}
                  />
                </Field>
                <Field label={t.cardX}>
                  <Slider value={opts.cardX} min={0} max={100} step={0.5} decimals={1} onChange={(v) => set("cardX", v)} label={t.cardX} />
                </Field>
                <Field label={t.cardY}>
                  <Slider value={opts.cardY} min={0} max={100} step={0.5} decimals={1} onChange={(v) => set("cardY", v)} label={t.cardY} />
                </Field>
                <div className="center-row">
                  <button type="button" className="btn ghost small" onClick={() => set("cardX", 50)}>
                    {t.centerH}
                  </button>
                  <button type="button" className="btn ghost small" onClick={() => set("cardY", 50)}>
                    {t.centerV}
                  </button>
                </div>
                <Field label={t.cardSize}>
                  <Slider value={opts.cardScale} min={0.6} max={1.2} step={0.01} onChange={(v) => set("cardScale", v)} scale={100} label={t.cardSize} />
                </Field>
                {opts.format === "story" && (
                  <Toggle label={t.safeZone} checked={safeZone} onChange={setSafeZone} />
                )}
                {opts.format === "story" && <p className="hint">{t.safeZoneHint}</p>}
              </>
            )}

            {tab === "style" && (
              <>
                <div className="field">
                  <div className="field-head">
                    <div className="field-label">{t.colors}</div>
                    <span className="theme-name">{activeTheme?.name ?? t.customTheme}</span>
                  </div>
                  <div className="themes" role="radiogroup" aria-label={t.colors}>
                    {THEMES.map((th) => {
                      const active = activeTheme === th;
                      return (
                        <button
                          key={th.name}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          title={th.name}
                          aria-label={th.name}
                          className={`theme ${active ? "active" : ""}`}
                          style={{
                            background: `linear-gradient(115deg, ${th.accent} 0 30%, color-mix(in srgb, ${th.base} 70%, white) 30%, ${th.base} 100%)`,
                            ["--ring" as string]: th.accent,
                          }}
                          onClick={() => setOpts((o) => ({ ...o, base: th.base, accent: th.accent }))}
                        />
                      );
                    })}
                  </div>
                  <div className="hexes">
                    <HexField label={t.base} value={opts.base} onChange={(v) => set("base", v)} />
                    <HexField label={t.accent} value={opts.accent} onChange={(v) => set("accent", v)} />
                  </div>
                  <div className="hint">{t.contrastNote}</div>
                </div>
                <Field label={t.dim}>
                  <Segmented
                    value={opts.dim}
                    onChange={(v) => set("dim", v)}
                    options={[0, 25, 50, 75].map((v) => ({ value: v, label: `${v}%` }))}
                  />
                </Field>
                <Field label={t.background}>
                  <div className="row">
                    <FileButton
                      label={t.upload}
                      accept="image/*,video/mp4,video/webm"
                      onFile={(f) => replaceUpload("bg", { url: URL.createObjectURL(f), video: f.type.startsWith("video/") })}
                    />
                    {uploads.bg && (
                      <button type="button" className="btn ghost small" onClick={() => replaceUpload("bg", null)}>
                        {t.remove}
                      </button>
                    )}
                  </div>
                  {!uploads.bg && (profile.background || profile.backgroundVideo) && <div className="hint">✓ {t.bgSteam}</div>}
                </Field>
                <Field label={t.bgMode} hint={t.bgModeHints[opts.bgMode]}>
                  <Segmented
                    value={opts.bgMode}
                    onChange={(v) => set("bgMode", v)}
                    options={[
                      { value: "blur", label: t.bgModes.blur },
                      { value: "tile", label: t.bgModes.tile },
                      { value: "cover", label: t.bgModes.cover },
                    ]}
                  />
                </Field>
                {opts.bgMode === "blur" && (
                  <Field label={t.bgBlur}>
                    <Slider value={opts.bgBlur} min={0} max={100} onChange={(v) => set("bgBlur", v)} label={t.bgBlur} />
                  </Field>
                )}
                {opts.bgMode === "tile" && (
                  <>
                    <Field label={t.tileSize}>
                      <Slider value={opts.tileSize} min={10} max={100} onChange={(v) => set("tileSize", v)} label={t.tileSize} />
                    </Field>
                    <Toggle label={t.tileMirror} checked={opts.tileMirror} onChange={(v) => set("tileMirror", v)} />
                  </>
                )}
                <Field label={t.bgPosition}>
                  <Slider value={opts.bgX} min={0} max={100} step={0.5} decimals={1} onChange={(v) => set("bgX", v)} label={t.bgPosition} />
                </Field>
                <Field label={t.bgPositionY}>
                  <Slider value={opts.bgY} min={0} max={100} step={0.5} decimals={1} onChange={(v) => set("bgY", v)} label={t.bgPositionY} />
                </Field>
                <div className="center-row">
                  <button type="button" className="btn ghost small" onClick={() => set("bgX", 50)}>
                    {t.centerH}
                  </button>
                  <button type="button" className="btn ghost small" onClick={() => set("bgY", 50)}>
                    {t.centerV}
                  </button>
                </div>
                {opts.bgMode !== "tile" && (
                  <Field label={t.bgZoom}>
                    <Slider value={opts.bgZoom} min={1} max={2.5} step={0.05} onChange={(v) => set("bgZoom", v)} suffix="×" decimals={2} label={t.bgZoom} />
                  </Field>
                )}
              </>
            )}

            {tab === "content" && (
              <>
                <Field label={t.showcase}>
                  <Segmented
                    value={opts.showcase}
                    onChange={(v) => set("showcase", v)}
                    options={[
                      { value: "auto", label: t.showcaseAuto },
                      { value: "custom", label: t.showcaseCustom },
                      { value: "none", label: t.showcaseNone },
                    ]}
                  />
                </Field>
                {opts.showcase !== "none" && profile.games.length > 1 && (
                  <Field label={t.showcaseGame}>
                    <select value={opts.showcaseGame || profile.games[0].appid} onChange={(e) => set("showcaseGame", e.target.value)}>
                      {profile.games.map((g) => (
                        <option key={g.appid} value={g.appid}>
                          {g.kind === "favorite" ? "★ " : ""}
                          {g.name}
                        </option>
                      ))}
                    </select>
                  </Field>
                )}
                {opts.showcase === "custom" && (
                  <div className="subpanel">
                    <div className="row">
                      <FileButton label={t.changeArtwork} accept="image/*" onFile={(f) => replaceUpload("art", URL.createObjectURL(f))} />
                      {uploads.art && (
                        <button type="button" className="btn ghost small" onClick={() => replaceUpload("art", null)}>
                          {t.remove}
                        </button>
                      )}
                    </div>
                    <Field label={t.label}>
                      <input value={opts.custom.label} onChange={(e) => set("custom", { ...opts.custom, label: e.target.value })} />
                    </Field>
                    <Field label={t.title}>
                      <input value={opts.custom.title} onChange={(e) => set("custom", { ...opts.custom, title: e.target.value })} />
                    </Field>
                    <Field label={t.subtitle}>
                      <input value={opts.custom.subtitle} onChange={(e) => set("custom", { ...opts.custom, subtitle: e.target.value })} />
                    </Field>
                    <Field label={t.logo} hint={t.logoHint}>
                      <div className="row">
                        <FileButton label={t.logo} accept="image/png,image/webp,image/svg+xml" onFile={(f) => replaceUpload("logo", URL.createObjectURL(f))} />
                        {uploads.logo && (
                          <button type="button" className="btn ghost small" onClick={() => replaceUpload("logo", null)}>
                            {t.remove}
                          </button>
                        )}
                      </div>
                    </Field>
                    <Field label={t.imagePosition}>
                      <Slider value={opts.custom.imageX} min={0} max={100} onChange={(v) => set("custom", { ...opts.custom, imageX: v })} label={t.imagePosition} />
                    </Field>
                    <Field label={t.imagePositionY}>
                      <Slider value={opts.custom.imageY} min={0} max={100} onChange={(v) => set("custom", { ...opts.custom, imageY: v })} label={t.imagePositionY} />
                    </Field>
                    <Field label={t.imageZoom}>
                      <Slider value={opts.custom.imageZoom} min={1} max={3} step={0.05} onChange={(v) => set("custom", { ...opts.custom, imageZoom: v })} suffix="×" decimals={2} label={t.imageZoom} />
                    </Field>
                    <p className="hint">{t.optional}</p>
                  </div>
                )}

                <Field label={t.stats}>
                  <div className="chips">
                    {availableStats.map((k) => (
                      <button
                        key={k}
                        type="button"
                        className={`chip-btn ${opts.stats.includes(k) ? "active" : ""}`}
                        onClick={() => toggleStat(k)}
                      >
                        {CARD[opts.cardLang].stats[k]}
                        <em>{profile.stats[k]?.toLocaleString()}</em>
                      </button>
                    ))}
                  </div>
                </Field>

                <Field label={t.avatarImage}>
                  <div className="row">
                    <FileButton label={t.changeAvatar} accept="image/*" onFile={(f) => replaceUpload("avatar", URL.createObjectURL(f))} />
                    {uploads.avatar && (
                      <button type="button" className="btn ghost small" onClick={() => replaceUpload("avatar", null)}>
                        {t.remove}
                      </button>
                    )}
                  </div>
                  <div className="row">
                    <FileButton label={t.changeFrame} accept="image/png,image/webp,image/gif,image/svg+xml" onFile={(f) => replaceUpload("frame", URL.createObjectURL(f))} />
                    {uploads.frame && (
                      <button type="button" className="btn ghost small" onClick={() => replaceUpload("frame", null)}>
                        {t.remove}
                      </button>
                    )}
                  </div>
                  <div className="hint">{t.frameHint}</div>
                </Field>
                <Field label={t.profileFields}>
                  <div className="grid2">
                    <input placeholder={`${t.displayName} · ${profile.name}`} value={opts.overrides.name} onChange={(e) => set("overrides", { ...opts.overrides, name: e.target.value })} />
                    <input placeholder={`${t.username} · ${profile.handle ?? ""}`} value={opts.overrides.handle} onChange={(e) => set("overrides", { ...opts.overrides, handle: e.target.value })} />
                    <input placeholder={`${t.location} · ${profile.location ?? ""}`} value={opts.overrides.location} onChange={(e) => set("overrides", { ...opts.overrides, location: e.target.value })} />
                  </div>
                  <textarea
                    rows={2}
                    placeholder={t.bio}
                    value={opts.overrides.bio}
                    onChange={(e) => set("overrides", { ...opts.overrides, bio: e.target.value })}
                  />
                </Field>

                <Field label={t.cardLanguage}>
                  <Segmented
                    value={opts.cardLang}
                    onChange={(v) => set("cardLang", v)}
                    options={[
                      { value: "es", label: "Español" },
                      { value: "en", label: "English" },
                      { value: "pt", label: "Português" },
                    ]}
                  />
                </Field>
              </>
            )}

            {tab === "effects" && (
              <>
                <Toggle label={t.particles} checked={opts.particles} onChange={(v) => set("particles", v)} />
                {opts.particles && (
                  <>
                    <Field label={t.particleStyle}>
                      <div className="chips">
                        {PARTICLE_STYLES.map((s) => (
                          <button
                            key={s}
                            type="button"
                            className={`chip-btn ${opts.particleStyle === s ? "active" : ""}`}
                            aria-pressed={opts.particleStyle === s}
                            onClick={() => set("particleStyle", s)}
                          >
                            {t.particleStyles[s]}
                          </button>
                        ))}
                      </div>
                    </Field>
                    <Field label={t.particleColor}>
                      <div className="row">
                        <Segmented
                          value={opts.particleColor}
                          onChange={(v) => set("particleColor", v)}
                          options={[
                            { value: "original", label: t.pcOriginal },
                            { value: "accent", label: t.pcAccent },
                            { value: "custom", label: t.pcCustom },
                          ]}
                        />
                        {opts.particleColor === "custom" && (
                          <input type="color" className="inline-color" value={opts.particleCustom} onChange={(e) => set("particleCustom", e.target.value)} />
                        )}
                      </div>
                    </Field>
                    <Field label={t.density}>
                      <Segmented
                        value={opts.density}
                        onChange={(v) => set("density", v)}
                        options={(["light", "medium", "high"] as const).map((d) => ({ value: d, label: t.densities[d] }))}
                      />
                    </Field>
                  </>
                )}
                <div className="toggles">
                  <Toggle label={t.avatarFrame} checked={opts.avatarFrame} onChange={(v) => set("avatarFrame", v)} />
                  <Toggle label={t.showBio} checked={opts.showBio} onChange={(v) => set("showBio", v)} />
                  <Toggle label={t.showBadge} checked={opts.showBadge} onChange={(v) => set("showBadge", v)} />
                  <Toggle label={t.showFriendCode} checked={opts.showFriendCode} onChange={(v) => set("showFriendCode", v)} />
                  <Toggle label={t.qr} checked={opts.qr} onChange={(v) => set("qr", v)} />
                  <Toggle label={t.showLogo} checked={opts.showLogo} onChange={(v) => set("showLogo", v)} />
                </div>
                <Field label={t.fps}>
                  <Segmented value={opts.fps} onChange={(v) => set("fps", v)} options={[{ value: 30, label: "30" }, { value: 60, label: "60" }]} />
                </Field>
                <Field label={t.duration}>
                  <Segmented value={opts.duration} onChange={(v) => set("duration", v)} options={[{ value: 10, label: "10 s" }, { value: 20, label: "20 s" }]} />
                </Field>
              </>
            )}
          </div>
        </aside>
      </main>

      <section className="how" id="how">
        <h2>{t.how}</h2>
        <ol>
          {t.howSteps.map((s, i) => (
            <li key={i}>
              <span>{i + 1}</span>
              {s}
            </li>
          ))}
        </ol>
      </section>

      <footer className="footer">{t.disclaimer}</footer>
    </div>
  );
}
