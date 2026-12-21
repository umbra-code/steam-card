import * as cheerio from "cheerio";
import type { BioSegment, GameEntry, StatKey, SteamProfile } from "./types";

const STEAMID64_BASE = BigInt("76561197960265728");
const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";

export class ProfileError extends Error {
  constructor(
    public code: "invalid" | "not_found" | "unavailable",
    message: string,
  ) {
    super(message);
  }
}

/** Turns whatever the user typed into a steamcommunity.com profile path. */
export function resolveInput(raw: string): string {
  const input = raw.trim();
  if (!input) throw new ProfileError("invalid", "Empty profile");

  // Full URLs: steamcommunity.com/id/<vanity> or /profiles/<id64>
  const url = input.match(
    /steamcommunity\.com\/(id|profiles)\/([^/?#\s]+)/i,
  );
  if (url) {
    const kind = url[1].toLowerCase();
    const value = decodeURIComponent(url[2]);
    return kind === "profiles" ? `profiles/${value}` : `id/${value}`;
  }

  // SteamID64
  if (/^7656\d{13}$/.test(input)) return `profiles/${input}`;

  // Friend code / account id (32-bit number)
  if (/^\d{1,10}$/.test(input)) {
    return `profiles/${(STEAMID64_BASE + BigInt(input)).toString()}`;
  }

  // STEAM_0:Y:Z
  const legacy = input.match(/^STEAM_[0-5]:([01]):(\d+)$/i);
  if (legacy) {
    const id = BigInt(legacy[2]) * BigInt(2) + BigInt(legacy[1]);
    return `profiles/${(STEAMID64_BASE + id).toString()}`;
  }

  // [U:1:N]
  const steam3 = input.match(/^\[?U:1:(\d+)\]?$/i);
  if (steam3) return `profiles/${(STEAMID64_BASE + BigInt(steam3[1])).toString()}`;

  // Plain vanity name
  if (/^[\w-]{2,64}$/.test(input)) return `id/${input}`;

  throw new ProfileError("invalid", "Unrecognized profile format");
}

function num(text: string | undefined | null): number | null {
  if (!text) return null;
  const n = parseInt(text.replace(/[^\d]/g, ""), 10);
  return Number.isFinite(n) ? n : null;
}

function clean(text: string | undefined | null): string {
  return (text ?? "").replace(/\s+/g, " ").trim();
}

const STAT_LABELS: Record<string, StatKey> = {
  games: "games",
  screenshots: "screenshots",
  badges: "badges",
  reviews: "reviews",
  friends: "friends",
  groups: "groups",
  videos: "videos",
  "workshop items": "workshop",
  artwork: "artwork",
  guides: "guides",
};

function storeAsset(appid: string, file: string) {
  return `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${appid}/${file}`;
}

function achievementsFrom(text: string): string | null {
  const m = text.match(/(\d[\d,]*)\s*\/\s*(\d[\d,]*)/);
  return m ? `${m[1]}/${m[2]}` : null;
}

function parseBio($: cheerio.CheerioAPI): BioSegment[] {
  const root = $(".profile_header_summary .profile_summary").first().clone();
  if (!root.length) return [];
  root.find(".profile_summary_footer").remove();
  const segments: BioSegment[] = [];
  const pushText = (t: string) => {
    if (!t) return;
    const last = segments[segments.length - 1];
    if (last && last.type === "text") last.value += t;
    else segments.push({ type: "text", value: t });
  };
  const walk = (nodes: ReturnType<typeof root.contents>) => {
    nodes.each((_, node) => {
      if (node.type === "text") {
        pushText($(node).text().replace(/[ \t\r\n]+/g, " "));
      } else if (node.type === "tag") {
        const el = $(node);
        if (node.tagName === "br") pushText("\n");
        else if (node.tagName === "img" && el.hasClass("emoticon")) {
          segments.push({
            type: "emote",
            value: el.attr("alt") ?? "",
            src: el.attr("src") ?? "",
          });
        } else {
          walk(el.contents());
          if (node.tagName === "div" || node.tagName === "p") pushText("\n");
        }
      }
    });
  };
  walk(root.contents());
  // trim
  const out = segments
    .map((s) =>
      s.type === "text" ? { ...s, value: s.value.replace(/ *\n */g, "\n") } : s,
    )
    .filter((s) => s.type === "emote" || s.value.length > 0);
  if (out[0]?.type === "text") out[0].value = out[0].value.trimStart();
  const last = out[out.length - 1];
  if (last?.type === "text") last.value = last.value.trimEnd();
  return out.filter((s) => s.type === "emote" || s.value.length > 0);
}

function parseGames($: cheerio.CheerioAPI): GameEntry[] {
  const games: GameEntry[] = [];
  const seen = new Set<string>();

  const fav = $(".favoritegame_showcase").first();
  if (fav.length) {
    const href = fav.find(".favoritegame_showcase_game a").attr("href") ?? "";
    const appid = href.match(/\/app\/(\d+)/)?.[1];
    if (appid) {
      let hours: string | null = null;
      fav.find(".showcase_stat").each((_, el) => {
        const label = clean($(el).find(".label").text()).toLowerCase();
        if (label.startsWith("hours")) hours = clean($(el).find(".value").text());
      });
      games.push({
        kind: "favorite",
        appid,
        name: clean(fav.find(".showcase_item_detail_title").text()),
        hours,
        achievements: achievementsFrom(
          clean(fav.find(".game_info_achievement_summary").first().text()),
        ),
        hero: storeAsset(appid, "library_hero.jpg"),
        logo: storeAsset(appid, "logo.png"),
        capsule: fav.find("img.game_capsule").attr("src") ?? null,
      });
      seen.add(appid);
    }
  }

  $(".recent_game").each((_, el) => {
    const g = $(el);
    const href = g.find(".game_info_cap a").attr("href") ?? "";
    const appid = href.match(/\/app\/(\d+)/)?.[1];
    if (!appid || seen.has(appid)) return;
    seen.add(appid);
    const details = clean(g.find(".game_info_details").text());
    const hours = details.match(/([\d.,]+)\s*hrs on record/i)?.[1] ?? null;
    games.push({
      kind: "recent",
      appid,
      name: clean(g.find(".game_name").text()),
      hours,
      achievements: achievementsFrom(
        clean(g.find(".game_info_achievement_summary").first().text()),
      ),
      hero: storeAsset(appid, "library_hero.jpg"),
      logo: storeAsset(appid, "logo.png"),
      capsule: g.find("img.game_capsule").attr("src") ?? null,
    });
  });

  return games;
}

async function fetchText(url: string): Promise<{ status: number; text: string }> {
  const res = await fetch(url, {
    headers: { "User-Agent": UA, "Accept-Language": "en-US,en;q=0.9" },
    redirect: "follow",
    signal: AbortSignal.timeout(12000),
  });
  return { status: res.status, text: await res.text() };
}

export async function fetchProfile(rawInput: string): Promise<SteamProfile> {
  const path = resolveInput(rawInput);
  const base = `https://steamcommunity.com/${path}/`;

  let page: { status: number; text: string };
  let xml: { status: number; text: string } | null;
  try {
    [page, xml] = await Promise.all([
      fetchText(`${base}?l=english`),
      fetchText(`${base}?xml=1`).catch(() => null),
    ]);
  } catch {
    throw new ProfileError("unavailable", "Steam did not respond");
  }
  if (page.status >= 500 || page.status === 429) {
    throw new ProfileError("unavailable", "Steam is unavailable right now");
  }

  const $ = cheerio.load(page.text);
  const name = clean($(".actual_persona_name").first().text());
  if (!name) throw new ProfileError("not_found", "Profile not found");

  // g_rgProfileData has the canonical url + steamid
  let steamid = "";
  let profileUrl = base;
  const dataMatch = page.text.match(/g_rgProfileData\s*=\s*(\{[\s\S]*?\});\s*\n/);
  if (dataMatch) {
    try {
      const data = JSON.parse(dataMatch[1]);
      steamid = String(data.steamid ?? "");
      if (data.url) profileUrl = String(data.url);
    } catch {
      /* ignore */
    }
  }
  if (!steamid) {
    steamid = xml?.text.match(/<steamID64>(\d+)<\/steamID64>/)?.[1] ?? "";
  }
  if (!steamid) {
    const mini = $("[data-miniprofile]").first().attr("data-miniprofile");
    if (mini) steamid = (STEAMID64_BASE + BigInt(mini)).toString();
  }
  const friendCode = steamid ? (BigInt(steamid) - STEAMID64_BASE).toString() : "";

  const vanity = profileUrl.match(/\/id\/([^/]+)/)?.[1];
  const memberSince = xml?.text.match(/<memberSince>[^<]*?(\d{4})<\/memberSince>/)?.[1];

  const flagImg = $(".header_location img.profile_flag").attr("src") ?? null;
  const country = flagImg?.match(/countryflags\/(\w+)\.gif/)?.[1] ?? null;

  const avatarPictureImg = $(".playerAvatarAutoSizeInner > picture img").first();
  const avatar =
    $(".playerAvatarAutoSizeInner > picture source[media]").attr("srcset") ||
    avatarPictureImg.attr("srcset") ||
    avatarPictureImg.attr("src") ||
    $(".playerAvatarAutoSizeInner > img").last().attr("src") ||
    null;

  const frameBox = $(".profile_avatar_frame").first();
  const frameStill =
    frameBox.find("source[media]").attr("srcset") ||
    frameBox.find("img").attr("src") ||
    null;
  const frameAnimated = frameBox.find("img").attr("src") || frameStill;

  const bgStyle =
    $(".no_header.profile_page").attr("style") ||
    $(".profile_page.has_profile_background").attr("style") ||
    "";
  const background =
    bgStyle.match(/url\(\s*'?"?([^'")]+)'?"?\s*\)/)?.[1]?.trim() || null;
  const animated = $(".profile_animated_background video").first();
  const backgroundVideo =
    animated.find("source[type='video/mp4']").attr("src") ||
    animated.find("source").first().attr("src") ||
    null;
  const backgroundPoster = animated.attr("poster") || null;

  const badgeEl = $(".profile_header_badge .favorite_badge").first();
  const badge = badgeEl.length
    ? {
        title: clean(badgeEl.find(".favorite_badge_description .name").text()),
        xp: clean(badgeEl.find(".favorite_badge_description .xp").text()) || null,
        icon: badgeEl.find("img").attr("src") ?? null,
      }
    : null;

  const stats: Partial<Record<StatKey, number>> = {};
  $(".profile_count_link").each((_, el) => {
    const label = clean($(el).find(".count_link_label").text()).toLowerCase();
    const key = STAT_LABELS[label];
    const value = num($(el).find(".profile_count_link_total").text());
    if (key && value !== null && stats[key] === undefined) stats[key] = value;
  });

  return {
    steamid,
    friendCode,
    url: profileUrl,
    name,
    handle: vanity ? `@${decodeURIComponent(vanity)}` : null,
    realName: clean($(".header_real_name bdi").text()) || null,
    location: clean($(".header_location").text()) || null,
    country,
    flag: flagImg,
    memberSince: memberSince ? parseInt(memberSince, 10) : null,
    level: num($(".friendPlayerLevelNum").first().text()),
    bio: parseBio($),
    avatar,
    frame: frameStill,
    frameAnimated,
    background: background ?? backgroundPoster,
    backgroundVideo,
    badge: badge && badge.title ? badge : null,
    stats,
    games: parseGames($),
    isPrivate: $(".profile_private_info").length > 0,
  };
}
