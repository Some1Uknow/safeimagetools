import type { UtilitySettings, UtilityToolId } from "@/lib/utilities/types";
import { controlClass, Field } from "./controls";

export function DeveloperSettings({ id, settings, setSettings, locale }: {
  locale?: string;
  id: UtilityToolId;
  settings: UtilitySettings;
  setSettings: (patch: UtilitySettings) => void;
}) {
  const fr = locale === "fr";
  const number = (key: string, fallback: number) => Number(settings[key] ?? fallback);
  const setString = (key: string, value: string) => setSettings({ [key]: value });
  const string = (key: string, fallback: string) => String(settings[key] ?? fallback);

  if (id === "og-image-generator") return <div className="space-y-3">
    <Field label={fr ? "Titre" : "Title"}><input className={controlClass} maxLength={120} value={string("title", fr ? "Un titre clair pour votre page" : "A clear title for your page")} onChange={(event) => setString("title", event.target.value)} /></Field>
    <Field label={fr ? "Sous-titre" : "Supporting line"}><input className={controlClass} maxLength={180} value={string("subtitle", "")} onChange={(event) => setString("subtitle", event.target.value)} /></Field>
    <Field label={fr ? "Couleur de fond" : "Background color"}><input className={controlClass} type="color" value={string("background", "#253746")} onChange={(event) => setString("background", event.target.value)} /></Field>
    <p className="text-xs text-[var(--sit-muted)]">{fr ? "Vous pouvez choisir une image de fond ci-dessus. Le résultat mesure toujours 1 200 × 630 pixels." : "Optional: choose one image above as a background. The output is always 1200 × 630 pixels."}</p>
  </div>;

  if (id === "favicon-generator") return <div className="space-y-4">
    <fieldset>
      <legend className="mb-2 text-xs font-semibold text-[var(--sit-muted)]">{fr ? "Marge autour du motif" : "Space around the artwork"}</legend>
      <div className="grid grid-cols-3 gap-2">
        {[{ label: fr ? "Aucune" : "Fill", detail: "0%", value: 0 }, { label: fr ? "Moyenne" : "Balanced", detail: "12%", value: 12 }, { label: fr ? "Large" : "Roomy", detail: "24%", value: 24 }].map((option) => <button key={option.value} type="button" aria-pressed={number("padding", 12) === option.value} onClick={() => setSettings({ padding: option.value })} className={`min-h-12 rounded-lg border px-2 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8] ${number("padding", 12) === option.value ? "border-[var(--sit-accent)] bg-[var(--sit-wash)] text-[var(--sit-ink)]" : "border-[var(--sit-line)] bg-white text-[var(--sit-muted)] hover:bg-[var(--sit-paper)]"}`}>
          <span className="block">{option.label}</span><span className="mt-1 block text-[10px] font-normal">{option.detail}</span>
        </button>)}
      </div>
    </fieldset>
    <p className="text-sm leading-6 text-[var(--sit-muted)]">{fr ? "Le motif s’adapte à chaque icône carrée. Vérifiez les aperçus de 16 et 32 px avant d’utiliser le fichier ICO." : "The artwork is fitted into each square icon. Check the 16 px and 32 px previews in the results before using the ICO bundle."}</p>
  </div>;

  if (id === "image-to-base64") return <p className="text-sm leading-6 text-[var(--sit-muted)]">{fr ? "Copiez l’URI de données dans votre code HTML ou CSS. Une image volumineuse peut alourdir la page ou la feuille de style." : "Creates a data URI for copying into HTML or CSS. Large data URIs add substantially to page and stylesheet size."}</p>;

  return null;
}
