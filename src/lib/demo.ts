import type { SteamProfile } from "./types";

/** Fictional profile used for the demo. Images are left empty: the renderer draws placeholders. */
export const DEMO_PROFILE: SteamProfile = {
  steamid: "76561198000000000",
  friendCode: "39734272",
  url: "https://steamcommunity.com/profiles/76561198000000000/",
  name: "Luna",
  handle: "@luna.plays",
  realName: null,
  location: "Valparaíso, Chile",
  country: null,
  flag: null,
  memberSince: 2016,
  level: 42,
  bio: [{ type: "text", value: "Cazadora de logros, fan de los metroidvania y del café a las 3 am." }],
  avatar: null,
  frame: null,
  frameAnimated: null,
  background: null,
  backgroundVideo: null,
  badge: { title: "Night Owl", xp: "300 XP", icon: null },
  stats: { games: 214, screenshots: 87, badges: 61, reviews: 15, friends: 132 },
  games: [
    {
      kind: "favorite",
      appid: "0",
      name: "Starlight Odyssey",
      hours: "312",
      achievements: "58/60",
      hero: "",
      logo: "",
      capsule: null,
    },
  ],
  isPrivate: false,
  demo: true,
};
