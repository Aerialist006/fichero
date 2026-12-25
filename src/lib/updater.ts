export const APP_VERSION = '1.0.0';
export const GITHUB_RELEASES_LATEST_API =
  'https://api.github.com/repos/Aerialist006/fichero/releases/latest';
export const GITHUB_RELEASES_PAGE =
  'https://github.com/Aerialist006/fichero/releases';

export type UpdateCheckResult =
  | { status: 'up-to-date'; currentVersion: string; latestVersion: string }
  | {
      status: 'update-available';
      currentVersion: string;
      latestVersion: string;
      downloadUrl: string;
      releaseUrl: string;
    }
  | { status: 'none' }
  | { status: 'error' };

interface GitHubReleaseAsset {
  name?: string;
  browser_download_url?: string;
}

interface GitHubReleasePayload {
  tag_name?: string;
  html_url?: string;
  assets?: GitHubReleaseAsset[];
}

function parseSemver(raw: string): number[] {
  const cleaned = raw.trim().replace(/^v/i, '').split('-')[0];
  return cleaned.split('.').map((n) => {
    const num = parseInt(n, 10);
    return Number.isFinite(num) ? num : 0;
  });
}

export function compareSemver(a: string, b: string): number {
  const pa = parseSemver(a);
  const pb = parseSemver(b);
  const len = Math.max(pa.length, pb.length, 3);
  for (let i = 0; i < len; i++) {
    const va = pa[i] ?? 0;
    const vb = pb[i] ?? 0;
    if (va > vb) return 1;
    if (va < vb) return -1;
  }
  return 0;
}

export async function checkForAppUpdate(
  currentVersion = APP_VERSION,
): Promise<UpdateCheckResult> {
  try {
    const res = await fetch(GITHUB_RELEASES_LATEST_API, {
      headers: { Accept: 'application/vnd.github+json' },
    });

    if (res.status === 404) {
      return { status: 'none' };
    }
    if (!res.ok) {
      return { status: 'error' };
    }

    const data = (await res.json()) as GitHubReleasePayload;
    const tag = data.tag_name?.trim();
    if (!tag) {
      return { status: 'none' };
    }

    const latestVersion = tag.replace(/^v/i, '');
    if (compareSemver(latestVersion, currentVersion) > 0) {
      const apkAsset = data.assets?.find(
        (asset) =>
          typeof asset.name === 'string' &&
          asset.name.toLowerCase().endsWith('.apk') &&
          typeof asset.browser_download_url === 'string',
      );
      const releaseUrl = data.html_url ?? GITHUB_RELEASES_PAGE;
      return {
        status: 'update-available',
        currentVersion,
        latestVersion,
        downloadUrl: apkAsset?.browser_download_url ?? releaseUrl,
        releaseUrl,
      };
    }

    return {
      status: 'up-to-date',
      currentVersion,
      latestVersion,
    };
  } catch {
    return { status: 'error' };
  }
}
