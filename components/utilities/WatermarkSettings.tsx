import type { UtilitySettings } from "@/lib/utilities/types";

const positions = [
  { value: "top-left", label: "Top left", fr: "en haut à gauche", position: "col-start-1 row-start-1" },
  { value: "top-right", label: "Top right", fr: "en haut à droite", position: "col-start-3 row-start-1" },
  { value: "center", label: "Center", fr: "au centre", position: "col-start-2 row-start-2" },
  { value: "bottom-left", label: "Bottom left", fr: "en bas à gauche", position: "col-start-1 row-start-3" },
  { value: "bottom-right", label: "Bottom right", fr: "en bas à droite", position: "col-start-3 row-start-3" },
] as const;

const optionClass = "min-h-11 rounded-lg border px-3 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]";

export function WatermarkSettings({ settings, setSettings, asset, setAsset, locale }: {
  locale?: string;
  settings: UtilitySettings;
  setSettings: (patch: UtilitySettings) => void;
  asset: File | null;
  setAsset: (asset: File | null) => void;
}) {
  const fr = locale === "fr";
  const text = String(settings.text ?? "");
  const position = String(settings.position ?? "bottom-right");
  const scale = Number(settings.scale ?? 10);
  const opacity = Number(settings.opacity ?? 0.65);
  const color = String(settings.color ?? "#ffffff");

  return <div className="space-y-5">
    <label className="block text-xs font-semibold text-[var(--sit-muted)]">{fr ? "Texte du filigrane" : "Watermark text"}
      <input type="text" maxLength={100} value={text} onChange={(event) => setSettings({ text: event.currentTarget.value })} placeholder={fr ? "Votre nom ou votre marque" : "Your name or brand"} className="mt-2 block min-h-11 w-full rounded-lg border border-[var(--sit-control-line)] bg-white px-3 text-sm font-normal text-[var(--sit-ink)] placeholder:text-[var(--sit-muted)]" />
    </label>
    <div>
      <label className="block text-xs font-semibold text-[var(--sit-muted)]" htmlFor="watermark-logo-input">{fr ? "Ou choisissez un logo" : "Or use a logo"}
        <input id="watermark-logo-input" type="file" accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp" onChange={(event) => { setAsset(event.currentTarget.files?.[0] ?? null); event.currentTarget.value = ""; }} className="mt-2 block min-h-11 w-full text-xs font-normal text-[var(--sit-ink)]" />
      </label>
      {asset && <p className="mt-1 flex items-center justify-between gap-2 text-xs text-[var(--sit-muted)]"><span className="min-w-0 truncate">Logo: {asset.name}</span><button type="button" onClick={() => setAsset(null)} className="min-h-9 shrink-0 px-2 underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]">{fr ? "Retirer" : "Remove"}</button></p>}
    </div>
    <fieldset><legend className="mb-2 text-xs font-semibold text-[var(--sit-muted)]">Position</legend><div className="grid w-fit grid-cols-3 gap-1" aria-label={fr ? "Position du filigrane" : "Watermark position"}>
      {positions.map((item) => <button key={item.value} type="button" aria-label={fr ? `Placer le filigrane ${item.fr}` : `Place watermark ${item.label.toLowerCase()}`} aria-pressed={position === item.value} onClick={() => setSettings({ position: item.value })} className={`${item.position} min-h-11 min-w-11 rounded-lg border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8] ${position === item.value ? "border-[var(--sit-accent)] bg-[var(--sit-wash)]" : "border-[var(--sit-line)] bg-white hover:bg-[var(--sit-paper)]"}`}><span aria-hidden="true" className="mx-auto block h-2.5 w-2.5 rounded-full bg-[var(--sit-accent)]" /></button>)}
    </div></fieldset>
    <fieldset><legend className="mb-2 text-xs font-semibold text-[var(--sit-muted)]">{fr ? "Taille" : "Size"}</legend><div className="grid grid-cols-3 gap-2">{[{ label: fr ? "Petite" : "Small", value: 6 }, { label: fr ? "Moyenne" : "Medium", value: 10 }, { label: fr ? "Grande" : "Large", value: 16 }].map((item) => <button key={item.value} type="button" aria-pressed={scale === item.value} onClick={() => setSettings({ scale: item.value })} className={`${optionClass} ${scale === item.value ? "border-[var(--sit-accent)] bg-[var(--sit-wash)] text-[var(--sit-ink)]" : "border-[var(--sit-line)] bg-white text-[var(--sit-muted)] hover:bg-[var(--sit-paper)]"}`}>{item.label}</button>)}</div></fieldset>
    <fieldset><legend className="mb-2 text-xs font-semibold text-[var(--sit-muted)]">{fr ? "Opacité" : "Opacity"}</legend><div className="grid grid-cols-3 gap-2">{[{ label: fr ? "Discret" : "Subtle", value: 0.4 }, { label: "Standard", value: 0.65 }, { label: fr ? "Marqué" : "Bold", value: 0.85 }].map((item) => <button key={item.value} type="button" aria-pressed={opacity === item.value} onClick={() => setSettings({ opacity: item.value })} className={`${optionClass} ${opacity === item.value ? "border-[var(--sit-accent)] bg-[var(--sit-wash)] text-[var(--sit-ink)]" : "border-[var(--sit-line)] bg-white text-[var(--sit-muted)] hover:bg-[var(--sit-paper)]"}`}>{item.label}</button>)}</div></fieldset>
    <label className="flex min-h-11 items-center justify-between gap-3 text-xs font-semibold text-[var(--sit-muted)]">{fr ? "Couleur du filigrane" : "Watermark color"}
      <input type="color" aria-label={fr ? "Couleur du filigrane" : "Watermark color"} value={color} onChange={(event) => setSettings({ color: event.currentTarget.value })} className="h-11 w-16 cursor-pointer rounded-lg border border-[var(--sit-line)] bg-white p-1" />
    </label>
    <label className="flex min-h-11 items-center gap-3 text-sm text-[var(--sit-ink)]"><input type="checkbox" checked={settings.tiled === true} onChange={(event) => setSettings({ tiled: event.currentTarget.checked })} className="h-4 w-4 accent-[var(--sit-accent)]" />{fr ? "Répéter le filigrane sur toute l’image" : "Tile across the image"}</label>
    <p className="rounded-lg bg-[var(--sit-paper)] p-3 text-xs leading-5 text-[var(--sit-muted)]">{fr ? "Vérifiez le résultat dans l’aperçu à chaque réglage. Le fichier téléchargé conserve le format et les dimensions de l’image d’origine." : "Watch the photo preview as you change these settings. Your download keeps the original image format and dimensions."}</p>
  </div>;
}
