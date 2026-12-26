import { Loader2, Trash2 } from "lucide-react";
import { useState } from "react";
import { Btn, IconBtn, Label, Panel } from "../../components/ui";
import { loadManifest, normalizeAddonUrl } from "../../lib/addons";
import { useStore } from "../../store";

export function AddonsSection() {
  const urls = useStore((s) => s.settings.addonUrls) ?? [];
  const setSetting = useStore((s) => s.setSetting);
  const toast = useStore((s) => s.toast);
  const [value, setValue] = useState("");
  const [checking, setChecking] = useState(false);

  const add = async () => {
    const base = normalizeAddonUrl(value);
    if (!base) return toast("Paste an https:// or stremio:// addon link", "error");
    if (urls.includes(base)) return toast("This addon is already added", "info");
    setChecking(true);
    try {
      const manifest = await loadManifest(base);
      await setSetting("addonUrls", [...urls, base]);
      setValue("");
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
          onKeyDown={(e) => e.key === "Enter" && void add()}
        />
        <Btn
          variant="primary"
          onClick={() => void add()}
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
    </Panel>
  );
}
