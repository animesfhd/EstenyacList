import { api } from "./api";
import type { ExternalSubtitle } from "./types";

/// Minimal client for the Stremio addon protocol (manifest, catalog search,
/// meta and stream). Only streams with a direct http(s) url are used here.

interface ManifestCatalog {
  type: string;
  id: string;
  extra?: { name: string; isRequired?: boolean }[];
}

interface Manifest {
  name: string;
  catalogs?: ManifestCatalog[];
}

export interface AddonTitle {
  id: string;
  type: string;
  name: string;
  year: string | null;
}

export interface AddonEpisode {
  id: string;
  season: number;
  episode: number;
  title: string | null;
}

export interface AddonStream {
  url: string;
  label: string;
  subtitles: ExternalSubtitle[];
}

/// Accepts stremio:// links and urls with or without /manifest.json.
export function normalizeAddonUrl(raw: string): string | null {
  let value = raw.trim().replace(/^stremio:\/\//i, "https://");
  if (value && !/^[a-z]+:\/\//i.test(value)) value = `https://${value}`;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:") return null;
    const path = url.pathname.replace(/\/(manifest\.json)?$/, "");
    return `${url.origin}${path}`;
  } catch {
    return null;
  }
}

const manifests = new Map<string, Promise<Manifest>>();

export function loadManifest(base: string): Promise<Manifest> {
  let pending = manifests.get(base);
  if (!pending) {
    pending = api.addonGet<Manifest>(`${base}/manifest.json`).then((m) => {
      if (!m || typeof m.name !== "string") throw new Error("not a Stremio addon");
      return m;
    });
    pending.catch(() => manifests.delete(base));
    manifests.set(base, pending);
  }
  return pending;
}

const SEASON = /\b(?:(\d+)(?:st|nd|rd|th)\s+season|season\s+(\d+))\b/i;

/// Season number written in an AniList title ("2nd Season", "Season 3").
export function seasonFromTitle(...titles: (string | null | undefined)[]): number {
  for (const title of titles) {
    const m = title ? SEASON.exec(title) : null;
    if (m) return Number(m[1] ?? m[2]);
  }
  return 1;
}

function key(title: string): string {
  return title
    .toLowerCase()
    .replace(SEASON, " ")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/// Searches every searchable catalog; exact title matches come first.
export async function searchAddon(
  base: string,
  titles: (string | null | undefined)[],
  movie: boolean,
): Promise<AddonTitle[]> {
  const manifest = await loadManifest(base);
  const types = movie ? ["movie", "series", "anime"] : ["series", "anime"];
  const catalogs = (manifest.catalogs ?? []).filter(
    (c) => types.includes(c.type) && c.extra?.some((e) => e.name === "search"),
  );
  const names = [...new Set(titles.filter((t): t is string => !!t?.trim()))];
  for (const name of names) {
    const lists = await Promise.all(
      catalogs.map((c) =>
        api
          .addonGet<{ metas?: { id: string; name: string; type?: string; releaseInfo?: string }[] }>(
            `${base}/catalog/${c.type}/${encodeURIComponent(c.id)}/search=${encodeURIComponent(name)}.json`,
          )
          .then((r) => (r.metas ?? []).map((m) => ({ ...m, type: m.type ?? c.type }))),
      ),
    );
    const found = new Map<string, AddonTitle>();
    for (const m of lists.flat()) {
      if (!m.id || !m.name || found.has(m.id)) continue;
      found.set(m.id, { id: m.id, type: m.type, name: m.name, year: m.releaseInfo ?? null });
    }
    if (found.size === 0) continue;
    const wanted = names.map(key);
    const rank = (t: AddonTitle) => (wanted.includes(key(t.name)) ? 0 : 1);
    return [...found.values()].sort((a, b) => rank(a) - rank(b)).slice(0, 12);
  }
  return [];
}

export async function addonEpisodes(base: string, title: AddonTitle): Promise<AddonEpisode[]> {
  if (title.type === "movie") {
    return [{ id: title.id, season: 1, episode: 1, title: title.name }];
  }
  const r = await api.addonGet<{
    meta?: {
      videos?: { id: string; season?: number; episode?: number; title?: string; name?: string }[];
    };
  }>(`${base}/meta/${title.type}/${encodeURIComponent(title.id)}.json`);
  return (r.meta?.videos ?? [])
    .filter((v) => v.id && v.episode != null)
    .map((v) => ({
      id: v.id,
      season: v.season ?? 1,
      episode: v.episode!,
      title: v.title ?? v.name ?? null,
    }))
    .sort((a, b) => a.season - b.season || a.episode - b.episode);
}

export async function addonStreams(
  base: string,
  type: string,
  videoId: string,
): Promise<AddonStream[]> {
  const r = await api.addonGet<{
    streams?: {
      url?: string;
      name?: string;
      title?: string;
      description?: string;
      subtitles?: ExternalSubtitle[];
    }[];
  }>(`${base}/stream/${type}/${encodeURIComponent(videoId)}.json`);
  return (r.streams ?? [])
    .filter((s) => /^https?:\/\//i.test(s.url ?? ""))
    .map((s, i) => ({
      url: s.url!,
      subtitles: (s.subtitles ?? [])
        .filter((t) => /^https?:\/\//i.test(t?.url ?? ""))
        .map((t) => ({ url: t.url, lang: t.lang ?? "" })),
      label:
        [s.name, s.description ?? s.title].filter(Boolean).join(" · ").replace(/\s+/g, " ") ||
        `stream ${i + 1}`,
    }));
}
