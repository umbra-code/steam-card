import type { SteamProfile } from "./types";

/**
 * Offline placeholder, only used if the default profile can't be fetched from Steam.
 * Images are left empty: the renderer draws placeholders.
 */
export const FALLBACK_PROFILE: SteamProfile = {
  steamid: "76561198000000000",
  friendCode: "39734272",
  url: "https://steamcommunity.com/profiles/76561198000000000/",
  name: "Player One",
  handle: "@playerone",
  realName: null,
  location: null,
  country: null,
  flag: null,
  memberSince: 2016,
  level: 42,
  bio: [{ type: "text", value: "Steam no respondió. Pega tu perfil arriba para ver tu tarjeta." }],
  avatar: null,
  frame: null,
  frameAnimated: null,
  background: null,
  backgroundVideo: null,
  badge: null,
  stats: { games: 120, screenshots: 40, badges: 30, reviews: 10 },
  games: [],
  isPrivate: false,
  demo: true,
};
