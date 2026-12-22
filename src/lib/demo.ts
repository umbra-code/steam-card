import type { SteamProfile } from "./types";

/**
 * "Nova", the example profile: what the site shows until someone loads their own
 * (or when Steam doesn't answer). The avatar, frame, badge and background are
 * original artwork from scripts/demo-art.mjs, served from public/demo; the
 * showcase uses the game's own Steam store art, like any real card.
 */
export const DEMO_PROFILE: SteamProfile = {
  steamid: "76561198000000000",
  friendCode: "314159265",
  // the QR code on the example card leads to the project
  url: "https://github.com/umbra-code/steam-card",
  name: "Nova",
  handle: "@nova",
  realName: null,
  location: "Chile",
  country: "cl",
  flag: "https://community.fastly.steamstatic.com/public/images/countryflags/cl.gif",
  memberSince: 2016,
  level: 42,
  bio: [{ type: "text", value: "Entre espinas y pétalos negros." }],
  avatar: "/demo/avatar.jpg",
  frame: "/demo/frame.png",
  frameAnimated: null,
  background: "/demo/background.jpg",
  backgroundVideo: null,
  badge: { title: "Black Rose", xp: "500 XP", icon: "/demo/badge.png" },
  stats: { games: 287, screenshots: 64, badges: 58, reviews: 17, friends: 93 },
  games: [
    {
      kind: "favorite",
      appid: "524220",
      name: "NieR:Automata™",
      hours: "112",
      achievements: "47/47",
      hero: "https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/524220/library_hero.jpg",
      logo: "https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/524220/logo.png",
      capsule: "https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/524220/capsule_184x69.jpg",
    },
  ],
  isPrivate: false,
  demo: true,
};
