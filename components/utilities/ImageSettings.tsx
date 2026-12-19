import { getPhysicalResizeSize } from "@/lib/utilities/physical-resize";
import type { UtilitySettings, UtilityToolId } from "@/lib/utilities/types";
import {
  DEFAULT_CIRCLE_CROP,
  getCircleCropOutputSize,
  getCircleCropValues,
  getMinimumCircleDiameterPercent,
  MAX_CIRCLE_ZOOM,
  MIN_CIRCLE_ZOOM,
} from "@/lib/circle-crop";
import { controlClass, Field } from "./controls";

const choice = "min-h-11 rounded-lg border px-3 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]";

function Choice({ label, active, onClick }: { label: string; active: boolean; onClick: () => void }) {
  return <button type="button" aria-pressed={active} onClick={onClick} className={`${choice} ${active ? "border-[var(--sit-accent)] bg-[var(--sit-wash)] text-[var(--sit-ink)]" : "border-[var(--sit-line)] bg-white text-[var(--sit-muted)] hover:bg-[var(--sit-paper)]"}`}>{label}</button>;
}

export function ImageSettings({ locale, id, settings, setSettings, sourceWidth, sourceHeight }: {
  locale?: string;
  id: UtilityToolId;
  settings: UtilitySettings;
  setSettings: (patch: UtilitySettings) => void;
  sourceWidth?: number;
  sourceHeight?: number;
}) {
  const say = (en: string, fr: string) => locale === "fr" ? fr : en;
  const setNumber = (key: string, value: string) => setSettings({ [key]: Number(value) });
  const setString = (key: string, value: string) => setSettings({ [key]: value });
  const number = (key: string, fallback: number) => Number(settings[key] ?? fallback);
  const string = (key: string, fallback: string) => String(settings[key] ?? fallback);

  if (id === "blur-face") {
    const mode = string("mode", "pixelate");
    const strengths = mode === "blur" ? [{ label: say("Light", "Faible"), value: 6 }, { label: say("Medium", "Moyenne"), value: 14 }, { label: say("Strong", "Forte"), value: 26 }] : [{ label: say("Light", "Faible"), value: 6 }, { label: say("Medium", "Moyenne"), value: 12 }, { label: say("Strong", "Forte"), value: 20 }];
    return <div className="space-y-5">
      <fieldset><legend className="mb-2 text-xs font-semibold text-[var(--sit-muted)]">{say("Privacy effect", "Effet de masquage")}</legend><div className="grid grid-cols-2 gap-2"><Choice label={say("Pixelate", "Pixelliser")} active={mode === "pixelate"} onClick={() => setSettings({ mode: "pixelate", strength: 12 })} /><Choice label={say("Blur", "Flouter")} active={mode === "blur"} onClick={() => setSettings({ mode: "blur", strength: 14 })} /></div></fieldset>
      <fieldset><legend className="mb-2 text-xs font-semibold text-[var(--sit-muted)]">{say("Effect strength", "Intensité de l’effet")}</legend><div className="grid grid-cols-3 gap-2">{strengths.map((item) => <Choice key={item.value} label={item.label} active={number("strength", 12) === item.value} onClick={() => setSettings({ strength: item.value })} />)}</div></fieldset>
      <p className="rounded-lg bg-[var(--sit-paper)] p-3 text-xs leading-5 text-[var(--sit-muted)]">{say("Move the blue selection over a face, screen, or detail. Drag its separate corner handle to resize. The download keeps the input format; PNG and WebP keep transparent pixels.", "Placez le cadre bleu sur un visage, un écran ou un détail. Faites glisser la poignée du coin pour ajuster sa taille. Le fichier conserve son format d’origine et, en PNG ou WebP, sa transparence.")}</p>
    </div>;
  }

  if (id === "resize-cm-mm") {
    const units = string("units", "cm");
    const width = number("width", 10), height = number("height", 7.5), dpi = number("dpi", 300);
    const size = getPhysicalResizeSize(settings);
    const setSize = (w: number, h: number) => setSettings({ units: "cm", width: w, height: h });
    return <div className="space-y-5">
      <p aria-live="polite" className="rounded-lg bg-[var(--sit-paper)] p-3 text-xs leading-5 text-[var(--sit-ink)]">
        {"error" in size ? say(size.error ?? "", "Vérifiez les dimensions et la résolution. Essayez une taille plus petite si nécessaire.") : <>{say("Output size","Dimensions finales")} <strong>{size.width.toLocaleString()} × {size.height.toLocaleString()} px</strong> {say("at","à")} {size.dpi} {say("DPI","PPP")}</>}
      </p>
      {sourceWidth && sourceHeight && !("error" in size) && <p className="text-sm" data-print-check="">
        {locale === "fr" ? "Taille de l’original à cette résolution" : "Original print size at this resolution"} · {sourceWidth} × {sourceHeight} px
        <strong className="block">{(["cm", "mm"] as const).map(unit => {
          const measure = (px: number) => (px * (unit === "cm" ? 2.54 : 25.4) / size.dpi).toLocaleString(locale, { maximumFractionDigits: 2 });
          return measure(sourceWidth) + " × " + measure(sourceHeight) + " " + unit;
        }).join(" · ")}</strong>
      </p>}
      <p className="text-xs leading-5">{say("Showing the whole photo can add margins. Filling the frame cuts off edges.", "Afficher toute la photo peut ajouter des marges. Remplir le cadre coupe les bords.")}</p>
      <button type="button" className={choice} onClick={() => setSettings({units:"mm", width:35, height:45})}>35 × 45 mm</button>
      <fieldset><legend className="mb-2 text-xs font-semibold text-[var(--sit-muted)]">{say("Choose a print size", "Choisir un format d’impression")}</legend><div className="grid gap-2">{[
        { label: say("Small photo", "Petite photo"), detail: "10 × 15 cm", width: 10, height: 15 },
        { label: say("Large photo", "Grande photo"), detail: "13 × 18 cm", width: 13, height: 18 },
        { label: say("A4 page", "Page A4"), detail: say("21 × 29.7 cm", "21 × 29,7 cm"), width: 21, height: 29.7 },
      ].map((size) => <button key={size.label} type="button" aria-pressed={units === "cm" && width === size.width && height === size.height} onClick={() => setSize(size.width, size.height)} className={`flex min-h-12 items-center justify-between rounded-lg border px-3 text-left ${units === "cm" && width === size.width && height === size.height ? "border-[var(--sit-accent)] bg-[var(--sit-wash)]" : "border-[var(--sit-line)] bg-white hover:bg-[var(--sit-paper)]"}`}><span className="text-xs font-semibold text-[var(--sit-ink)]">{size.label}</span><span className="text-xs text-[var(--sit-muted)]">{size.detail}</span></button>)}</div></fieldset>
      <fieldset><legend className="mb-2 text-xs font-semibold text-[var(--sit-muted)]">{say("Print resolution", "Résolution d’impression")}</legend><div className="grid grid-cols-3 gap-2">{[150, 300, 600].map((value) => <Choice key={value} label={`${value} ${say("DPI","PPP")}`} active={dpi === value} onClick={() => setSettings({ dpi: value })} />)}</div></fieldset>
      <fieldset><legend className="mb-2 text-xs font-semibold text-[var(--sit-muted)]">{say("Fit photo", "Cadrage")}</legend><div className="grid grid-cols-2 gap-2"><Choice label={say("Show whole photo", "Afficher toute la photo")} active={string("fit", "contain") === "contain"} onClick={() => setSettings({ fit: "contain" })} /><Choice label={say("Fill and crop", "Remplir et recadrer")} active={string("fit", "contain") === "cover"} onClick={() => setSettings({ fit: "cover" })} /></div></fieldset>
      <details className="rounded-lg border border-[var(--sit-line)] bg-white p-3"><summary className="min-h-8 cursor-pointer py-1 text-xs font-semibold text-[var(--sit-ink)]">{say("Custom print size", "Format personnalisé")}</summary><div className="mt-3 grid grid-cols-2 gap-3"><Field label={say("Units", "Unités")}><select className={controlClass} value={units} onChange={(event) => {
        const factor = event.target.value === "mm" ? 10 : 0.1;
        setSettings({units:event.target.value, width:Number((width*factor).toFixed(4)), height:Number((height*factor).toFixed(4))});
      }}><option value="cm">{say("Centimeters", "Centimètres")}</option><option value="mm">{say("Millimeters", "Millimètres")}</option></select></Field><Field label={say("Width", "Largeur")}><input className={controlClass} type="number" min="0.1" step="0.1" value={width} onChange={(event) => setNumber("width", event.target.value)} /></Field><Field label={say("Height", "Hauteur")}><input className={controlClass} type="number" min="0.1" step="0.1" value={height} onChange={(event) => setNumber("height", event.target.value)} /></Field><Field label={say("DPI", "PPP")}><input className={controlClass} type="number" min="72" max="1200" value={dpi} onChange={(event) => setNumber("dpi", event.target.value)} /></Field></div></details>
      <p className="text-xs leading-5 text-[var(--sit-muted)]">{say("The export keeps the source format. JPG and PNG include print resolution metadata. WebP uses DPI to calculate pixels and exports without embedded print resolution.", "Le format d’origine est conservé. La résolution d’impression est enregistrée en JPG et PNG. En WebP, elle sert uniquement au calcul des pixels.")}</p>
    </div>;
  }

  if (id === "resize-pixels-kb") {
    const width = number("width", 600), height = number("height", 600), maxKb = number("maxKb", 500);
    const maxBytes = number("maxBytes", 0);
    return <div className="space-y-5">
      <button type="button" className={choice}
        aria-pressed={width===200 && height===230 && maxBytes===49999 && settings.outputFormat==="jpeg"}
        onClick={() => setSettings({width:200,height:230,maxBytes:49999,outputFormat:"jpeg"})}>
        {locale==="fr" ? "JPG de 200 × 230 px sous 50 Ko" : "200 × 230 px JPG under 50 KB"}
      </button>
      <fieldset><legend className="mb-2 text-xs font-semibold text-[var(--sit-muted)]">{say("Choose output dimensions", "Choisir les dimensions")}</legend><div className="grid grid-cols-2 gap-2">{[
        { label: say("Square", "Carré"), detail: "600 × 600", width: 600, height: 600 },
        { label: say("Landscape", "Paysage"), detail: "1280 × 720", width: 1280, height: 720 },
        { label: "Portrait", detail: "1080 × 1350", width: 1080, height: 1350 },
        { label: say("Small", "Petit"), detail: "640 × 480", width: 640, height: 480 },
      ].map((size) => <button key={size.label} type="button" aria-pressed={width === size.width && height === size.height} onClick={() => setSettings({ width: size.width, height: size.height })} className={`min-h-14 rounded-lg border px-3 text-left ${width === size.width && height === size.height ? "border-[var(--sit-accent)] bg-[var(--sit-wash)]" : "border-[var(--sit-line)] bg-white hover:bg-[var(--sit-paper)]"}`}><span className="block text-xs font-semibold text-[var(--sit-ink)]">{size.label}</span><span className="mt-1 block text-[11px] text-[var(--sit-muted)]">{size.detail} px</span></button>)}</div></fieldset>
      <Field label={say("Output format", "Format de sortie")}><select className={controlClass} value={string("outputFormat", "auto")} onChange={(event) => setString("outputFormat", event.target.value)}><option value="auto">{say("Keep source format", "Conserver le format d’origine")}</option><option value="jpeg">JPG</option></select></Field>
      <Field label={say("Exact byte ceiling", "Limite exacte en octets")}><input className={controlClass} type="number" min="1" max="10240000" step="1" placeholder={say("Optional", "Facultatif")} value={maxBytes || ""} onChange={(event) => setNumber("maxBytes", event.target.value)} /></Field>
      <fieldset disabled={maxBytes !== 0} className="disabled:opacity-50"><legend className="mb-2 text-xs font-semibold text-[var(--sit-muted)]">{say("Maximum file size", "Poids maximal")}</legend><div className="grid grid-cols-3 gap-2">{[100, 250, 500].map((value) => <Choice key={value} label={`${value} ${say("KB","Ko")}`} active={maxKb === value} onClick={() => setSettings({ maxKb: value })} />)}</div></fieldset>
      <details className="rounded-lg border border-[var(--sit-line)] bg-white p-3"><summary className="min-h-8 cursor-pointer py-1 text-xs font-semibold text-[var(--sit-ink)]">{say("Custom dimensions and file size", "Dimensions et poids personnalisés")}</summary><div className="mt-3 grid grid-cols-2 gap-3"><Field label={say("Width (pixels)", "Largeur (pixels)")}><input className={controlClass} type="number" min="1" max="4000" value={width} onChange={(event) => setNumber("width", event.target.value)} /></Field><Field label={say("Height (pixels)", "Hauteur (pixels)")}><input className={controlClass} type="number" min="1" max="4000" value={height} onChange={(event) => setNumber("height", event.target.value)} /></Field><Field label={say("Maximum size (KB)", "Poids maximal (Ko)")}><input className={controlClass} type="number" min="1" max="10000" disabled={maxBytes !== 0} value={maxKb} onChange={(event) => setNumber("maxKb", event.target.value)} /></Field></div></details>
      <p className="rounded-lg bg-[var(--sit-paper)] p-3 text-xs leading-5 text-[var(--sit-muted)]">{say("An exact byte ceiling overrides the KB range. The tool keeps the chosen pixel dimensions and reports the actual file size if it cannot meet the limit.", "La limite en octets prime sur celle en Ko. Les dimensions sont conservées. Si le fichier dépasse la limite, vérifiez son poids avant l’envoi.")}</p>
    </div>;
  }

  if (id === "signature-resizer") {
    const target = number("targetKb", 20);
    return <div className="space-y-4"><fieldset><legend className="mb-2 text-xs font-semibold text-[var(--sit-muted)]">{say("Maximum file size", "Poids maximal")}</legend><div className="grid grid-cols-4 gap-2">{[10, 20, 50, 100].map((value) => <Choice key={value} label={`${value} ${say("KB", "Ko")}`} active={target === value} onClick={() => setSettings({ targetKb: value })} />)}</div></fieldset><details className="rounded-lg border border-[var(--sit-line)] bg-white p-3"><summary className="min-h-8 cursor-pointer py-1 text-xs font-semibold text-[var(--sit-ink)]">{say("Enter another size", "Saisir un autre poids")}</summary><Field label={say("Maximum file size (KB)", "Poids maximal (Ko)")}><input className={controlClass} type="number" min="1" max="10000" value={target} onChange={(event) => setNumber("targetKb", event.target.value)} /></Field></details><p className="text-xs leading-5 text-[var(--sit-muted)]">{say("The dimensions and format stay the same. You can download the file only if it fits the limit (1 KB = 1,000 bytes).", "Les dimensions et le format restent identiques. Vous pouvez télécharger le fichier uniquement s’il respecte la limite (1 Ko = 1 000 octets).")}</p></div>;
  }

  if (id === "circle-crop") {
    const hasSource = Boolean(sourceWidth && sourceHeight && sourceWidth > 0 && sourceHeight > 0);
    const width = sourceWidth ?? 0;
    const height = sourceHeight ?? 0;
    const values = hasSource
      ? getCircleCropValues(settings, width, height)
      : DEFAULT_CIRCLE_CROP;
    const outputSize = hasSource ? getCircleCropOutputSize(values, width, height) : null;
    const minimumDiameter = hasSource
      ? getMinimumCircleDiameterPercent(width, height)
      : 10;
    const update = (patch: Partial<typeof values>) => {
      if (!hasSource) {
        setSettings(patch);
        return;
      }
      setSettings({ ...getCircleCropValues({ ...settings, ...patch }, width, height) });
    };

    return <div className="space-y-5">
      <fieldset>
        <legend className="mb-2 text-xs font-semibold text-[var(--sit-muted)]">{say("Circle diameter", "Diamètre du cercle")}</legend>
        <div className="flex items-center gap-3">
          <input
            aria-label={say("Circle diameter", "Diamètre du cercle")}
            className="h-11 min-w-0 flex-1 accent-[var(--sit-accent)]"
            type="range"
            min={Math.round(minimumDiameter)}
            max="100"
            step="1"
            value={Math.round(values.diameter)}
            onChange={(event) => update({ diameter: Number(event.target.value) })}
          />
          <output className="w-14 text-right text-xs font-semibold tabular-nums text-[var(--sit-ink)]">{Math.round(values.diameter)}%</output>
        </div>
        {outputSize && <p className="mt-1 text-xs text-[var(--sit-muted)]">{say("Output:", "Dimensions finales")} {outputSize} × {outputSize} px</p>}
      </fieldset>
      <fieldset>
        <legend className="mb-2 text-xs font-semibold text-[var(--sit-muted)]">Zoom</legend>
        <div className="flex items-center gap-3">
          <input
            aria-label="Zoom"
            className="h-11 min-w-0 flex-1 accent-[var(--sit-accent)]"
            type="range"
            min={MIN_CIRCLE_ZOOM}
            max={MAX_CIRCLE_ZOOM}
            step="0.05"
            value={values.zoom}
            onChange={(event) => update({ zoom: Number(event.target.value) })}
          />
          <output className="w-14 text-right text-xs font-semibold tabular-nums text-[var(--sit-ink)]">{locale === "fr" ? values.zoom.toFixed(2).replace(".", ",") : values.zoom.toFixed(2)}×</output>
        </div>
      </fieldset>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => update({ zoom: 1 })} className={`${choice} min-h-10`}>Zoom 1×</button>
        <button type="button" onClick={() => update({ ...DEFAULT_CIRCLE_CROP })} className={`${choice} min-h-10`}>{say("Reset crop", "Réinitialiser le cadrage")}</button>
      </div>
      <p className="rounded-lg bg-[var(--sit-paper)] p-3 text-xs leading-5 text-[var(--sit-muted)]">{say("Drag the circle over the photo to reposition it, or drag its handle to resize. The shaded corners are cropped away. PNG and WebP keep their formats; JPG downloads as PNG because the circle needs transparency.", "Déplacez le cercle sur la photo et faites glisser sa poignée pour ajuster sa taille. Les coins ombrés disparaîtront. Les fichiers PNG et WebP gardent leur format. Les JPG sont enregistrés en PNG pour rendre les coins transparents.")}</p>
    </div>;
  }
  return null;
}
