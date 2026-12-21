// Images are only ever fetched server-side from Steam's own CDNs.
const ALLOWED_HOSTS = [
  "steamstatic.com",
  "steamcommunity.com",
  "steampowered.com",
  "steamusercontent.com",
  "akamaihd.net",
];

export const MAX_IMAGE_BYTES = 15 * 1024 * 1024;

export function isSteamAsset(url: URL) {
  if (url.protocol !== "https:") return false;
  return ALLOWED_HOSTS.some((h) => url.hostname === h || url.hostname.endsWith(`.${h}`));
}
