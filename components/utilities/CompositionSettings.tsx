import type { UtilityImageFormat, UtilitySettings, UtilityToolId } from "@/lib/utilities/types";
import { controlClass, Field } from "./controls";

const choiceClass = "min-h-11 rounded-lg border px-3 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]";

export function CompositionSettings({ locale, id, settings, setSettings, sourceFormats = null, sourceCount = 0 }: {
  locale?: string;
  id: UtilityToolId;
  settings: UtilitySettings;
  setSettings: (patch: UtilitySettings) => void;
  sourceFormats?: UtilityImageFormat[] | null;
  sourceCount?: number;
}) {
  const say = (en: string, fr: string) => locale === "fr" ? fr : en;
  const setString = (key: string, value: string) => setSettings({ [key]: value });
  const string = (key: string, fallback: string) => String(settings[key] ?? fallback);

  if (id === "photo-collage") {
    const requestedFormat = string("outputFormat", "auto");
    const formatsReady = sourceFormats !== null && sourceFormats.length === sourceCount;
    const matchingFormat = formatsReady && sourceFormats.length > 0 && sourceFormats.every((format) => format === sourceFormats[0]) ? sourceFormats[0] : null;
    const mixedInputs = formatsReady && sourceCount > 1 && matchingFormat === null;
    const outputFormat = requestedFormat === "auto" ? matchingFormat : requestedFormat;
    const backgroundMode = string("backgroundMode", "solid");
    const setOutputFormat = (format: string) => setSettings({
      outputFormat: format,
      ...(format === "jpeg" ? { backgroundMode: "solid" } : {}),
    });
    return <div className="space-y-5">
      <fieldset><legend className="mb-2 text-xs font-semibold text-[var(--sit-muted)]">{say("Fit photos inside their frames", "Cadrage des photos")}</legend><div className="grid gap-2"><button type="button" aria-pressed={string("fit", "crop") === "crop"} onClick={() => setString("fit", "crop")} className={`${choiceClass} ${string("fit", "crop") === "crop" ? "border-[var(--sit-accent)] bg-[var(--sit-wash)]" : "border-[var(--sit-line)] bg-white"}`}>{say("Fill frame · crop edges", "Remplir le cadre en coupant les bords")}</button><button type="button" aria-pressed={string("fit", "crop") === "fit"} onClick={() => setString("fit", "fit")} className={`${choiceClass} ${string("fit", "crop") === "fit" ? "border-[var(--sit-accent)] bg-[var(--sit-wash)]" : "border-[var(--sit-line)] bg-white"}`}>{say("Show whole photo", "Afficher toute la photo")}</button></div></fieldset>
      <Field label={say("Output format", "Format de sortie")}><select className={controlClass} aria-label={say("Output format", "Format de sortie")} value={requestedFormat} onChange={(event) => setOutputFormat(event.currentTarget.value)}><option value="auto">{say("Keep matching input format", "Conserver le format commun")}</option><option value="jpeg">JPG</option><option value="png">PNG</option><option value="webp">WebP</option></select></Field>
      {sourceCount === 0 && <p className="text-[11px] leading-5 text-[var(--sit-muted)]">{say("Matching formats keep their original type. Mixed formats need an output choice.", "Si les photos ont le même format, le collage le conserve. Sinon, choisissez un format de sortie.")}</p>}
      {sourceCount > 0 && sourceFormats === null && <p className="text-[11px] leading-5 text-[var(--sit-muted)]" role="status">{say("Checking the selected images’ actual formats…", "Vérification du format des images…")}</p>}
      {sourceCount > 0 && sourceFormats !== null && !formatsReady && <p className="text-[11px] leading-5 text-[#9b332b]" role="alert">{say("One or more files are not readable JPG, PNG, or WebP images. Choose valid image files to continue.", "Impossible de lire au moins une image. Sélectionnez des fichiers JPG, PNG ou WebP valides.")}</p>}
      {matchingFormat && requestedFormat === "auto" && <p className="text-[11px] leading-5 text-[var(--sit-muted)]">{say(`The selected photos are ${matchingFormat.toUpperCase()}; the collage will keep that format.`, `Le collage conservera le format ${matchingFormat.toUpperCase()} des photos.`)}</p>}
      {mixedInputs && requestedFormat === "auto" && <p className="rounded-lg border border-[#ead8ae] bg-[#fffaf0] p-3 text-xs leading-5 text-[#735714]" role="status">{say("These photos use different formats. Choose JPG, PNG, or WebP above to continue.", "Les photos ont des formats différents. Choisissez JPG, PNG ou WebP ci-dessus pour continuer.")}</p>}
      {outputFormat === "jpeg" ? <>
        <Field label={say("JPG background color", "Couleur de fond du JPG")}><input aria-label={say("JPG background color", "Couleur de fond du JPG")} className={controlClass} type="color" value={string("background", "#ffffff")} onChange={(event) => setString("background", event.currentTarget.value)} /></Field>
        <p className="rounded-lg bg-[var(--sit-paper)] p-3 text-xs leading-5 text-[var(--sit-muted)]">{say("JPG cannot keep transparency. This selected solid color fills the collage spacing and transparent photo areas.", "Le JPG ne conserve pas la transparence. La couleur choisie remplit les espaces entre les photos et les zones transparentes.")}</p>
      </> : <>
        <fieldset><legend className="mb-2 text-xs font-semibold text-[var(--sit-muted)]">{say("Space around the collage", "Fond du collage")}</legend><div className="grid grid-cols-2 gap-2"><button type="button" aria-pressed={backgroundMode === "solid"} onClick={() => setString("backgroundMode", "solid")} className={`${choiceClass} ${backgroundMode === "solid" ? "border-[var(--sit-accent)] bg-[var(--sit-wash)]" : "border-[var(--sit-line)] bg-white"}`}>{say("Solid color", "Couleur unie")}</button><button type="button" aria-pressed={backgroundMode === "transparent"} onClick={() => setString("backgroundMode", "transparent")} className={`${choiceClass} ${backgroundMode === "transparent" ? "border-[var(--sit-accent)] bg-[var(--sit-wash)]" : "border-[var(--sit-line)] bg-white"}`}>Transparent</button></div></fieldset>
        {backgroundMode === "solid" && <Field label={say("Background color", "Couleur de fond")}><input aria-label={say("Collage background color", "Couleur de fond du collage")} className={controlClass} type="color" value={string("background", "#ffffff")} onChange={(event) => setString("background", event.currentTarget.value)} /></Field>}
        <p className="text-xs leading-5 text-[var(--sit-muted)]">{say("Transparent spacing is available for PNG and WebP. Matching JPG photos keep JPG; their spacing uses the selected solid color.", "Les espaces peuvent rester transparents en PNG et WebP. Si toutes les photos sont en JPG et que vous conservez ce format, les espaces prennent la couleur choisie.")}</p>
      </>}
    </div>;
  }

  const fr = locale === "fr";
  if (id === "combine-images") return <div className="space-y-3">
    <Field label={fr ? "Disposition" : "Layout"}><select className={controlClass} value={string("layout", "side-by-side")} onChange={(event) => setString("layout", event.target.value)}><option value="side-by-side">{fr ? "Côte à côte" : "Side by side"}</option><option value="stacked">{fr ? "L’une au-dessus de l’autre" : "Stacked vertically"}</option></select></Field>
    <label className="flex min-h-11 items-center gap-2 text-sm font-medium">
      <input type="checkbox" checked={settings.joinEdges === true} onChange={event => setSettings({ joinEdges: event.target.checked })} />
      {fr ? "Assembler sans espace" : "Join without gaps"}
    </label>
    {settings.joinEdges === true && <p className="text-xs leading-5 text-[var(--sit-muted)]">
      {settings.layout === "stacked"
        ? fr ? "Les images auront la largeur de la plus étroite. Les parties qui se répètent restent visibles." : "Both images use the narrower width. Repeated parts of screenshots stay visible."
        : fr ? "Les images auront la hauteur de la plus petite." : "Both images use the shorter height."}{" "}
      {fr ? "L’aperçu indique l’ordre des images. L’espace entre elles disparaît dans le fichier final." : "The preview shows the order. The gap disappears in the saved image."}
    </p>}
    <Field label={fr ? "Format de sortie" : "Output format"}><select className={controlClass} value={string("outputFormat", "auto")} onChange={(event) => setString("outputFormat", event.target.value)}><option value="auto">{fr ? "Conserver le format commun" : "Keep matching input format"}</option><option value="jpeg">JPG</option><option value="png">PNG</option><option value="webp">WebP</option></select><span className="mt-1 block text-[11px] font-normal">{fr ? "Si les formats diffèrent, choisissez un format de sortie. En JPG, la couleur de fond remplace les zones transparentes." : "Mixed input formats require an output choice. JPG fills transparent areas with the selected background color."}</span></Field>
    <Field label={fr ? "Arrière-plan" : "Canvas background"}><select className={controlClass} value={string("backgroundMode", "transparent")} onChange={(event) => setString("backgroundMode", event.target.value)}><option value="transparent">Transparent</option><option value="solid">{fr ? "Couleur unie" : "Solid color"}</option></select></Field>
    <Field label={fr ? "Couleur de fond" : "Background color"}><input className={controlClass} type="color" value={string("background", "#ffffff")} onChange={(event) => setString("background", event.target.value)} /></Field>
  </div>;

  return null;
}
