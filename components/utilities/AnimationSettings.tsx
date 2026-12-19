import type { UtilitySettings, UtilityToolId } from "@/lib/utilities/types";
import { controlClass, Field } from "./controls";

export function AnimationSettings({ id, settings, setSettings, locale }: {
  locale?: string;
  id: UtilityToolId;
  settings: UtilitySettings;
  setSettings: (patch: UtilitySettings) => void;
}) {
  const fr = locale === "fr";
  const setNumber = (key: string, value: string) => setSettings({ [key]: Number(value) });
  const setString = (key: string, value: string) => setSettings({ [key]: value });
  const number = (key: string, fallback: number) => Number(settings[key] ?? fallback);
  const string = (key: string, fallback: string) => String(settings[key] ?? fallback);

  if (id === "gif-maker") return <div className="grid gap-3 sm:grid-cols-2">
    <Field label={fr ? "Durée de chaque image" : "Frame delay"}><select className={controlClass} value={number("delay", 250)} onChange={(event) => setNumber("delay", event.target.value)}><option value="100">{fr ? "Rapide · 100 ms" : "Fast · 100 ms"}</option><option value="250">{fr ? "Moyenne · 250 ms" : "Medium · 250 ms"}</option><option value="500">{fr ? "Lente · 500 ms" : "Slow · 500 ms"}</option></select></Field>
    <Field label={fr ? "Nombre de couleurs" : "Palette colors"}><select className={controlClass} value={number("colors", 128)} onChange={(event) => setNumber("colors", event.target.value)}><option value="64">{fr ? "64 · fichier plus léger" : "64 · smaller"}</option><option value="128">{fr ? "128 · équilibré" : "128 · balanced"}</option><option value="256">{fr ? "256 · plus de couleurs" : "256 · more color"}</option></select></Field>
    <Field label={fr ? "Largeur des images (px)" : "Frame width (px)"}><select className={controlClass} value={number("width", 320)} onChange={(event) => setNumber("width", event.target.value)}><option value="240">240</option><option value="320">320</option><option value="480">480</option></select></Field>
    <Field label={fr ? "Lecture" : "Playback"}><select className={controlClass} value={string("loop", "infinite")} onChange={(event) => setString("loop", event.target.value)}><option value="once">{fr ? "Lire une fois" : "Play once"}</option><option value="3">{fr ? "Lire 3 fois" : "Play 3 times"}</option><option value="infinite">{fr ? "Lire en boucle" : "Loop continuously"}</option></select></Field>
    <p className="self-end text-xs leading-5 text-[var(--sit-muted)]">{fr ? "Les photos sont ajustées au même cadre. Le format GIF limite le nombre de couleurs." : "Photos are fit to a shared frame. GIF uses a limited color palette."}</p>
  </div>;

  if (id === "video-to-gif") return <div className="grid gap-3 sm:grid-cols-2">
    <Field label={fr ? "Début (secondes)" : "Start (seconds)"}><input className={controlClass} type="number" min="0" step="0.1" value={number("start", 0)} onChange={(event) => setNumber("start", event.target.value)} /></Field>
    <Field label={fr ? "Fin (secondes)" : "End (seconds)"}><input className={controlClass} type="number" min="0.1" step="0.1" value={number("end", 5)} onChange={(event) => setNumber("end", event.target.value)} /></Field>
    <Field label={fr ? "Images par seconde" : "Frames per second"}><select className={controlClass} value={number("fps", 8)} onChange={(event) => setNumber("fps", event.target.value)}><option value="4">{fr ? "4 · fichier plus léger" : "4 · smaller"}</option><option value="8">{fr ? "8 · équilibré" : "8 · balanced"}</option><option value="12">{fr ? "12 · plus fluide" : "12 · smoother"}</option></select></Field>
    <Field label={fr ? "Largeur des images" : "Frame width"}><select className={controlClass} value={number("width", 320)} onChange={(event) => setNumber("width", event.target.value)}><option value="240">240 px</option><option value="320">320 px</option><option value="480">480 px</option></select></Field>
    <p className="text-xs leading-5 text-[var(--sit-muted)] sm:col-span-2">{fr ? "Le décodage dépend de votre navigateur. Choisissez un fichier MP4 ou WebM de 100 Mo maximum. Limitez l’extrait à 10 secondes et à 60 images. Pour préserver la mémoire de votre appareil, le total des images extraites ne peut pas dépasser 12 mégapixels." : "Local video decoding is browser-dependent. Choose an MP4 or WebM under 100 MB and a clip up to 10 seconds or 60 frames. The sampled output is limited to 12 megapixels to protect device memory."}</p>
  </div>;

  if (id === "compress-gif") return <div className="grid gap-3 sm:grid-cols-2">
    <Field label={fr ? "Nombre maximal de couleurs" : "Maximum colors"}><select className={controlClass} value={number("colors", 256)} onChange={(event) => setNumber("colors", event.target.value)}><option value="32">{fr ? "32 · fichier plus léger" : "32 · smaller"}</option><option value="64">64</option><option value="96">96</option><option value="256">{fr ? "256 · palette complète" : "256 · preserve palette range"}</option></select></Field>
    <Field label={fr ? "Échelle" : "Scale"}><select className={controlClass} value={number("scale", 1)} onChange={(event) => setNumber("scale", event.target.value)}><option value="0.5">50%</option><option value="0.75">75%</option><option value="1">{fr ? "100 % · dimensions d’origine" : "100% · keep dimensions"}</option></select></Field>
    <p className="text-xs leading-5 text-[var(--sit-muted)] sm:col-span-2">{fr ? "Le GIF conserve la durée de chaque image, la transparence et le mode de lecture. Limites du fichier GIF : 8 Mo, 120 images, 4 mégapixels par canevas et 12 mégapixels au total pour les images décodées." : "Source frame delays, transparency, and playback behavior are retained. GIFs are limited to 8 MB, 120 frames, a 4 MP canvas, and 12 MP of decoded frame work."}</p>
  </div>;

  return null;
}
