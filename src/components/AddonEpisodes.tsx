import { Loader2, Play } from "lucide-react";
import { useEffect, useState } from "react";
import {
  addonEpisodes,
  addonStreams,
  loadManifest,
  searchAddon,
  seasonFromTitle,
} from "../lib/addons";
import type { AddonEpisode, AddonStream, AddonTitle } from "../lib/addons";
import type { EntryView } from "../lib/types";
import { useStore } from "../store";
import { IconBtn } from "./ui";

/// Episodes one Stremio addon offers for a list entry. AniList and addons do
/// not share ids, so the title is matched by name and can be changed by hand.
export function AddonEpisodes({
  base,
  entry,
  onPlay,
}: {
  base: string;
  entry: EntryView;
  onPlay: (stream: AddonStream, episode: number | null) => Promise<void>;
}) {
  const toast = useStore((s) => s.toast);
  const [name, setName] = useState(base);
  const [titles, setTitles] = useState<AddonTitle[] | null>(null);
  const [titleId, setTitleId] = useState<string | null>(null);
  const [episodes, setEpisodes] = useState<AddonEpisode[] | null>(null);
  const [season, setSeason] = useState(1);
  const [opened, setOpened] = useState<string | null>(null);
  const [streams, setStreams] = useState<AddonStream[] | null>(null);
  const [starting, setStarting] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const { anilistId, title: romaji, titleEnglish, format } = entry;
  const wantedSeason = seasonFromTitle(romaji, titleEnglish);

  useEffect(() => {
    let live = true;
    setTitles(null);
    setTitleId(null);
    setError(null);
    loadManifest(base)
      .then((m) => {
        if (live) setName(m.name);
        return searchAddon(base, [romaji, titleEnglish], format === "MOVIE");
      })
      .then((found) => {
        if (!live) return;
        setTitles(found);
        setTitleId(found[0]?.id ?? null);
      })
      .catch((e) => live && setError(String(e)));
    return () => {
      live = false;
    };
  }, [base, anilistId, romaji, titleEnglish, format]);

  const current = titles?.find((t) => t.id === titleId) ?? null;

  useEffect(() => {
    if (!current) return;
    let live = true;
    setEpisodes(null);
    setOpened(null);
    addonEpisodes(base, current)
      .then((list) => {
        if (!live) return;
        setEpisodes(list);
        setSeason(
          list.some((e) => e.season === wantedSeason)
            ? wantedSeason
            : (list.find((e) => e.season > 0)?.season ?? list[0]?.season ?? 1),
        );
      })
      .catch((e) => live && setError(String(e)));
    return () => {
      live = false;
    };
  }, [base, current, wantedSeason]);

  const toggle = async (ep: AddonEpisode) => {
    if (opened === ep.id) return setOpened(null);
    setOpened(ep.id);
    setStreams(null);
    try {
      const list = await addonStreams(base, current!.type, ep.id);
      setStreams(list);
    } catch (e) {
      setStreams([]);
      toast(String(e), "error");
    }
  };

  const play = async (ep: AddonEpisode, stream: AddonStream) => {
    setStarting(stream.url);
    // only record progress when the numbering is this entry's own: another
    // season, or a split one numbered past the total, must not be counted
    const counts =
      ep.season === wantedSeason && (entry.total == null || ep.episode <= entry.total);
    try {
      await onPlay(stream, counts ? ep.episode : null);
    } finally {
      setStarting(null);
    }
  };

  const seasons = [...new Set((episodes ?? []).map((e) => e.season))];
  const shown = (episodes ?? []).filter((e) => e.season === season);
  const otherSeason = shown.length > 0 && season !== wantedSeason;
  const busy = !error && (titles == null || (current != null && episodes == null));

  return (
    <div className="mb-3 border border-edge last:mb-0">
      <div className="flex items-center gap-2 border-b border-edge px-2 py-1.5">
        <span className="min-w-0 flex-1 truncate text-[11.5px] font-semibold">{name}</span>
        {busy && <Loader2 size={12} className="animate-spin text-accent" />}
        {titles && titles.length > 0 && (
          <select
            className="input h-7 max-w-[190px] px-1 text-[11px]"
            title="Matched title"
            value={titleId ?? ""}
            onChange={(e) => setTitleId(e.target.value)}
          >
            {titles.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
                {t.year ? ` (${t.year})` : ""}
              </option>
            ))}
          </select>
        )}
        {seasons.length > 1 && (
          <select
            className="input h-7 w-[78px] px-1 text-[11px]"
            title="Season"
            value={season}
            onChange={(e) => setSeason(Number(e.target.value))}
          >
            {seasons.map((s) => (
              <option key={s} value={s}>
                {s === 0 ? "Extras" : `S${s}`}
              </option>
            ))}
          </select>
        )}
      </div>
      {error && <div className="px-2 py-3 font-mono text-[10px] text-danger">{error}</div>}
      {!busy && !error && shown.length === 0 && (
        <div className="px-2 py-3 text-center font-mono text-[10.5px] text-fg-faint">
          nothing found on this addon
        </div>
      )}
      {otherSeason && (
        <div className="border-b border-edge px-2 py-1.5 font-mono text-[9.5px] leading-relaxed text-ochre">
          season {wantedSeason} is not listed separately here; playing these episodes
          won't change your progress
        </div>
      )}
      <div className="max-h-[260px] overflow-y-auto">
        {shown.map((ep) => (
          <div key={ep.id} className="border-b border-edge last:border-b-0">
            <button
              className="flex w-full items-center gap-2 px-2 py-1.5 text-left hover:bg-surface-2/70"
              aria-expanded={opened === ep.id}
              onClick={() => void toggle(ep)}
            >
              <span
                className={`w-10 shrink-0 font-mono text-[10px] tnum ${
                  ep.episode === entry.progress + 1 ? "text-accent" : "text-fg-faint"
                }`}
              >
                ep {ep.episode}
              </span>
              <span className="min-w-0 flex-1 truncate text-[11.5px] font-medium">
                {ep.title ?? `Episode ${ep.episode}`}
              </span>
            </button>
            {opened === ep.id && (
              <div className="bg-surface-2/50 px-2 pb-1.5">
                {streams == null && (
                  <Loader2 size={12} className="my-1.5 animate-spin text-accent" />
                )}
                {streams?.length === 0 && (
                  <div className="py-1.5 font-mono text-[10px] text-fg-faint">
                    no direct streams for this episode
                  </div>
                )}
                {streams?.map((s) => (
                  <div key={s.url} className="flex items-center gap-2 py-1">
                    <span className="min-w-0 flex-1 truncate font-mono text-[10px] text-fg-muted" title={s.label}>
                      {s.label}
                    </span>
                    <IconBtn
                      title="Play"
                      onClick={() => void play(ep, s)}
                      className="!h-6 !w-6 bg-accent text-white hover:!bg-accent hover:!text-white"
                    >
                      {starting === s.url ? (
                        <Loader2 size={12} className="animate-spin" />
                      ) : (
                        <Play size={12} strokeWidth={1.75} />
                      )}
                    </IconBtn>
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
