import type { UtilitySettings, UtilityToolId } from "@/lib/utilities/types";
import { controlClass, Field } from "./controls";

export function DocumentSettings({ locale, id, settings, setSettings }: {
  locale?: string;
  id: UtilityToolId;
  settings: UtilitySettings;
  setSettings: (patch: UtilitySettings) => void;
}) {
  const setNumber = (key: string, value: string) => setSettings({ [key]: Number(value) });
  const setString = (key: string, value: string) => setSettings({ [key]: value });
  const number = (key: string, fallback: number) => Number(settings[key] ?? fallback);
  const string = (key: string, fallback: string) => String(settings[key] ?? fallback);

  if (id === "image-to-pdf") return <div className="grid gap-3 sm:grid-cols-2">
    <Field label="Page size"><select className={controlClass} value={string("pageSize", "a4")} onChange={(event) => setString("pageSize", event.target.value)}><option value="a4">A4</option><option value="letter">US Letter</option><option value="original">Match each image</option></select></Field>
    <Field label="Image placement"><select className={controlClass} value={string("fit", "contain")} onChange={(event) => setString("fit", event.target.value)}><option value="contain">Fit whole image</option><option value="fill">Fill page</option></select></Field>
  </div>;

  const fr = locale === "fr";
  if (["pdf-to-image", "pdf-to-jpg", "pdf-to-png"].includes(id)) return <div className="grid gap-3 sm:grid-cols-2">
    <Field label={fr ? "Taille de l’image" : "Page scale"}>
      <select className={controlClass} value={number("scale", 1.5)} onChange={(event) => setNumber("scale", event.target.value)}>
        <option value="1">Standard</option>
        <option value="1.5">{fr ? "Grande" : "High"}</option>
        <option value="2">{fr ? "Très grande" : "Extra high"}</option>
      </select>
    </Field>
    <Field label={fr ? "Numéro de page (facultatif)" : "Page number (optional)"}>
      <input className={controlClass} inputMode="numeric" placeholder={fr ? "Toutes les pages" : "All pages"}
        value={string("pageNumber", "")} onChange={event => setString("pageNumber", event.target.value)} />
    </Field>
    {id === "pdf-to-image" && <Field label={fr ? "Format de l’image" : "Image format"}>
      <select className={controlClass} value={string("format", "jpeg")} onChange={(event) => setString("format", event.target.value)}>
        <option value="jpeg">JPG</option><option value="png">PNG</option>
      </select>
    </Field>}
  </div>;

  return null;
}
