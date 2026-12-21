export type StatKey =
  | "games"
  | "screenshots"
  | "badges"
  | "reviews"
  | "friends"
  | "groups"
  | "videos"
  | "workshop"
  | "artwork"
  | "guides";

export const ALL_STATS: StatKey[] = [
  "games",
  "screenshots",
  "badges",
  "reviews",
  "friends",
  "groups",
  "videos",
  "workshop",
  "artwork",
  "guides",
];

export interface BioSegment {
  type: "text" | "emote";
  /** text content, or the emote code (":name:") */
  value: string;
  /** emote image url */
  src?: string;
}

export interface GameEntry {
  kind: "favorite" | "recent";
  appid: string;
  name: string;
  /** hours as displayed by Steam, e.g. "105" or "3,065" */
  hours: string | null;
  /** "47/47" */
  achievements: string | null;
  hero: string;
  logo: string;
  capsule: string | null;
}

export interface SteamProfile {
  steamid: string;
  friendCode: string;
  url: string;
  name: string;
  handle: string | null;
  realName: string | null;
  location: string | null;
  country: string | null;
  flag: string | null;
  memberSince: number | null;
  level: number | null;
  bio: BioSegment[];
  avatar: string | null;
  frame: string | null;
  frameAnimated: string | null;
  background: string | null;
  backgroundVideo: string | null;
  badge: { title: string; xp: string | null; icon: string | null } | null;
  stats: Partial<Record<StatKey, number>>;
  games: GameEntry[];
  isPrivate: boolean;
  /** true for the built-in fictional demo profile */
  demo?: boolean;
}
