import { ExternalLink, Loader2, Trash2 } from "lucide-react";
import { useState } from "react";
import animesfhdLogo from "../../assets/animesfhd.png";
import { Btn, IconBtn, Label, Panel } from "../../components/ui";
import { api } from "../../lib/api";
import { loadManifest, normalizeAddonUrl } from "../../lib/addons";
import { useStore } from "../../store";

/// Offered with one click, never enabled on its own.
const SUGGESTED = [
  {
    name: "AnimesFHD",
    description: "Anime dubbed and subtitled in Brazilian Portuguese. Only works in Brazil.",
    logo: animesfhdLogo,
    site: "https://animesfhd.org",
    url: "https://animesfhd.org/stremio",
  },
];

export function AddonsSection() {
  const urls = useStore((s) => s.settings.addonUrls) ?? [];
  const setSetting = useStore((s) => s.setSetting);
  const toast = useStore((s) => s.toast);
  const [value, setValue] = useState("");
  const [checking, setChecking] = useState(false);

  const add = async (link: string) => {
    const base = normalizeAddonUrl(link);
    if (!base) return toast("Paste an https:// or stremio:// addon link", "error");
    if (urls.includes(base)) return toast("This addon is already added", "info");
    setChecking(true);
    try {
      const manifest = await loadManifest(base);
      await setSetting("addonUrls", [...urls, base]);
      if (link === value) setValue("");
      toast(`${manifest.name} added`, "success");
    } catch (e) {
      toast(`Could not read this addon: ${e}`, "error");
    } finally {
      setChecking(false);
    }
  };

  return (
    <Panel className="p-4">
      <Label>stremio addons</Label>
      <p className="mt-2 text-[12px] text-fg-muted">
        Paste the link of a Stremio addon to watch its direct streams from an anime's
        details panel. Nothing is added by default.
      </p>
      <div className="mt-3 flex gap-2">
        <input
          className="input flex-1"
          value={value}
          placeholder="https://example.com/manifest.json"
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && void add(value)}
        />
        <Btn
          variant="primary"
          onClick={() => void add(value)}
          disabled={checking || !value.trim()}
          icon={checking ? <Loader2 size={12} className="animate-spin" /> : undefined}
        >
          Add
        </Btn>
      </div>
      {urls.length > 0 && (
        <div className="mt-3 border border-edge">
          {urls.map((u) => (
            <div key={u} className="flex items-center gap-2 border-b border-edge px-2 py-1.5 last:border-b-0">
              <span className="min-w-0 flex-1 truncate font-mono text-[11px] text-fg-muted">{u}</span>
              <IconBtn
                title="Remove addon"
                onClick={() => void setSetting("addonUrls", urls.filter((x) => x !== u))}
              >
                <Trash2 size={12} />
              </IconBtn>
            </div>
          ))}
        </div>
      )}
      <div className="mt-4 border-t border-edge pt-3">
        <Label>suggested</Label>
        {SUGGESTED.map((a) => (
          <div key={a.url} className="mt-2 flex items-center gap-3 border border-edge p-2.5">
            <img src={a.logo} alt="" width={40} height={40} className="shrink-0 rounded-[3px]" />
            <div className="min-w-0 flex-1">
              <div className="text-[13px] font-medium">{a.name}</div>
              <div className="text-[11.5px] text-fg-muted">{a.description}</div>
            </div>
            <Btn
              onClick={() => void api.openUrl(a.site)}
              icon={<ExternalLink size={12} strokeWidth={1.75} />}
            >
              Visit site
            </Btn>
            <Btn
              variant="primary"
              onClick={() => void add(a.url)}
              disabled={checking || urls.includes(a.url)}
            >
              {urls.includes(a.url) ? "Added" : "Add"}
            </Btn>
          </div>
        ))}
      </div>
      <p className="mt-3 font-mono text-[9.5px] text-fg-faint">
        addon support contributed by AnimesFHD
      </p>
    </Panel>
  );
}
