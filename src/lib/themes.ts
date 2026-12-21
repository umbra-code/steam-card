export interface Theme {
  name: string;
  base: string;
  accent: string;
}

/** Card color presets. The first one is the default. */
export const THEMES: Theme[] = [
  { name: "Steam", base: "#172943", accent: "#76d6ff" },
  { name: "Sapphire", base: "#112963", accent: "#83aaff" },
  { name: "Luna", base: "#302052", accent: "#c0a1ff" },
  { name: "Orchid", base: "#481c44", accent: "#ff95d4" },
  { name: "Ruby", base: "#501828", accent: "#ff909a" },
  { name: "Obsidian", base: "#111111", accent: "#f5c542" },
  { name: "Coral", base: "#542722", accent: "#ff9f7f" },
  { name: "Amber", base: "#48301b", accent: "#ffd16e" },
  { name: "Emerald", base: "#103b33", accent: "#65e6ae" },
  { name: "Ocean", base: "#0d354a", accent: "#68ede9" },
  { name: "Graphite", base: "#252730", accent: "#e1e4ef" },
  { name: "Ivory", base: "#f4f1ea", accent: "#7c3aed" },
];

export const DEFAULT_THEME = THEMES[0];

export function findTheme(base: string, accent: string) {
  return THEMES.find(
    (t) => t.base.toLowerCase() === base.toLowerCase() && t.accent.toLowerCase() === accent.toLowerCase(),
  );
}

/** Accepts "#abc", "abc", "#aabbcc" or "aabbcc"; returns "#aabbcc" or null. */
export function normalizeHex(value: string): string | null {
  let h = value.trim().replace(/^#/, "");
  if (/^[0-9a-f]{3}$/i.test(h)) h = h.split("").map((c) => c + c).join("");
  return /^[0-9a-f]{6}$/i.test(h) ? `#${h.toLowerCase()}` : null;
}
