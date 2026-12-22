"use client";

export function proxied(src: string) {
  // local files (uploads, the example profile's art) need no proxy
  if (/^(data|blob):/.test(src) || src.startsWith("/")) return src;
  return `/api/asset?src=${encodeURIComponent(src)}`;
}

const imageCache = new Map<string, Promise<HTMLImageElement | null>>();

export function loadImage(src: string | null | undefined): Promise<HTMLImageElement | null> {
  if (!src) return Promise.resolve(null);
  let p = imageCache.get(src);
  if (!p) {
    p = new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.decoding = "async";
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = proxied(src);
    });
    imageCache.set(src, p);
  }
  return p;
}

/** Tries each source in order and returns the first that loads. */
export async function loadFirst(sources: (string | null | undefined)[]) {
  for (const s of sources) {
    const img = await loadImage(s);
    if (img) return img;
  }
  return null;
}

export function loadVideo(src: string): Promise<HTMLVideoElement | null> {
  return new Promise((resolve) => {
    const v = document.createElement("video");
    if (!/^(data|blob):/.test(src)) v.crossOrigin = "anonymous";
    v.muted = true;
    v.loop = true;
    v.playsInline = true;
    v.preload = "auto";
    let settled = false;
    const done = (ok: boolean) => {
      if (settled) return;
      settled = true;
      v.oncanplay = null;
      v.onerror = null;
      if (ok) v.play().catch(() => {});
      resolve(ok ? v : null);
    };
    v.oncanplay = () => done(true);
    v.onerror = () => done(false);
    v.src = src;
    setTimeout(() => done(v.readyState >= 2), 15000);
  });
}
