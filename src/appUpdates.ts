const repository = "LucasMartinsVieira/rocket";
export const repositoryUrl = `https://github.com/${repository}`;
const releasesUrl = `${repositoryUrl}/releases`;
const feedUrl = `https://api.github.com/repos/${repository}/releases`;

export type AppRelease = {
  version: string;
  notes: string;
};

export function releaseUrl(version: string) {
  return `${releasesUrl}/tag/v${version}`;
}

export function isStableVersion(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(value) &&
    value.split(".").every((part) => Number.isSafeInteger(Number(part)))
  );
}

export function isNewer(version: string, installed: string) {
  const current = installed.split(".").map(Number);
  for (const [i, part] of version.split(".").entries()) {
    const difference = Number(part) - current[i];
    if (difference !== 0) return difference > 0;
  }
  return false;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function readRelease(value: unknown): AppRelease | null {
  if (
    !isRecord(value) ||
    value.draft !== false ||
    value.prerelease !== false ||
    typeof value.tag_name !== "string" ||
    !value.tag_name.startsWith("v") ||
    !Array.isArray(value.assets)
  )
    return null;

  const version = value.tag_name.slice(1);
  if (!isStableVersion(version)) return null;
  const apk = `rocket-v${version}-android.apk`;
  const available = value.assets.some(
    (asset: unknown) =>
      isRecord(asset) &&
      asset.name === apk &&
      asset.state === "uploaded" &&
      typeof asset.size === "number" &&
      asset.size > 0 &&
      asset.browser_download_url ===
        `${releasesUrl}/download/v${version}/${apk}`,
  );
  if (!available) return null;

  const body = typeof value.body === "string" ? value.body.trim() : "";
  // Keep GitHub notes readable as plain text. Only the release button opens a URL.
  const notes = body
    .replace(/^# Rocket v\d+\.\d+\.\d+\s*/i, "")
    .replace(/^#{1,6} /gm, "")
    .replace(/^- /gm, "• ")
    .replace(/\*\*([^*]+)\*\*/g, "$1");
  return { version, notes };
}

type UpdateResult = { release: AppRelease | null } | { error: string };

export async function checkForUpdate(installed: string): Promise<UpdateResult> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  const error = "Couldn’t check GitHub for updates. Try again later.";
  try {
    // /latest may have no APK. Compare versions numerically across published releases.
    let latest: AppRelease | null = null;
    for (let page = 1; ; page++) {
      const response = await fetch(`${feedUrl}?per_page=30&page=${page}`, {
        headers: {
          Accept: "application/vnd.github+json",
          "User-Agent": "Rocket-Android",
        },
        credentials: "omit",
        signal: controller.signal,
      });
      if (!response.ok) return { error };
      const releases: unknown = await response.json();
      if (!Array.isArray(releases)) return { error };
      for (const item of releases) {
        const release = readRelease(item);
        if (release && (!latest || isNewer(release.version, latest.version))) {
          latest = release;
        }
      }
      if (!response.headers.get("link")?.includes('rel="next"')) break;
    }
    if (!latest)
      return { error: "No stable Android release found. Try again later." };
    return { release: isNewer(latest.version, installed) ? latest : null };
  } catch (cause) {
    if (controller.signal.aborted)
      return { error: "The update check timed out. Try again." };
    if (cause instanceof TypeError) {
      return {
        error:
          "Can’t reach GitHub. You may be offline. Check your connection and try again.",
      };
    }
    return { error };
  } finally {
    clearTimeout(timeout);
  }
}
