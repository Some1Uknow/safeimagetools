import { IntlMessageFormat } from "intl-messageformat";
import frStatic from "./fr/static.json";
import frEditor from "./fr/editor.json";

export const sourceMessages = {
  "batch.allowance": "The first {free} eligible JPG, PNG, or WebP images per batch are free. With a verified account and enough credits, you can process up to {max} files within the tool’s limits.",
  "language.choose": "Choose language",
  "language.dismiss": "Dismiss",
  "language.suggestion": "Switch to {language}",
  "language.unsaved": "Switching languages may leave this editing session. Continue?",
  "language.reviewBanner": "Translation review draft ({locale}). This page is excluded from search indexing.",
} as const;

export type MessageId = keyof typeof sourceMessages;
export type MessageValues = Record<string, string | number | boolean | Date>;

const translations: Record<string, Partial<Record<MessageId, string>>> = {
  fr: {
    "batch.allowance": "Les {free} premières images JPG, PNG ou WebP admissibles de chaque lot sont gratuites. Avec un compte vérifié et assez de crédits, vous pouvez traiter jusqu’à {max} fichiers dans les limites de l’outil.",
    "language.choose": "Choisir la langue",
    "language.dismiss": "Ignorer",
    "language.suggestion": "Passer à {language}",
    "language.unsaved": "Changer de langue peut quitter cette session de modification. Continuer ?",
    "language.reviewBanner": "Brouillon de traduction ({locale}). Cette page est exclue de l’indexation.",
  },
  de: {
    "language.choose": "Sprache auswählen",
    "language.dismiss": "Ausblenden",
    "language.suggestion": "Zu {language} wechseln",
    "language.unsaved": "Beim Sprachwechsel kann diese Bearbeitungssitzung verlassen werden. Fortfahren?",
    "language.reviewBanner": "Übersetzungsentwurf ({locale}). Diese Seite ist von der Indexierung ausgeschlossen.",
  },
};

const textTranslations: Record<string, Record<string, string>> = {
  fr: { ...frStatic, ...frEditor },
  de: {
    "Choose language": "Sprache auswählen",
    "More options": "Weitere Optionen",
    Dismiss: "Ausblenden",
    "Photo editor": "Fotoeditor",
    "Resize image": "Bildgröße ändern",
    "Compress image": "Bild komprimieren",
    "Crop image": "Bild zuschneiden",
    "Bulk tools": "Stapelverarbeitung",
    "Get Pro": "Pro holen",
    Tools: "Werkzeuge",
    "More tools": "Weitere Werkzeuge",
    "All tools": "Alle Werkzeuge",
    Guides: "Anleitungen",
    FAQ: "FAQ",
    "Your account": "Dein Konto",
    About: "Über uns",
    "Brand & assets": "Marke und Assets",
    Privacy: "Datenschutz",
    Terms: "Bedingungen",
    Contact: "Kontakt",
    Home: "Startseite",
    "Browse image tools": "Bildwerkzeuge durchsuchen",
    "How to use this tool": "So verwendest du dieses Werkzeug",
    "Best for": "Ideal für",
    "Read our privacy policy": "Datenschutzerklärung lesen",
    Limitations: "Einschränkungen",
    Questions: "Fragen",
    "Related tools": "Verwandte Werkzeuge",
    "Working with multiple images?": "Arbeitest du mit mehreren Bildern?",
    "Try bulk tools here": "Stapelwerkzeuge ausprobieren",
    "Free online image editing without watermarks": "Kostenlose Online-Bildbearbeitung ohne Wasserzeichen",
    "Edit, crop, resize, compress and convert images online. Free tools for JPG, PNG and WebP with no watermarks — most tools run in your browser.": "Bearbeite, schneide zu, ändere die Größe, komprimiere und konvertiere Bilder online. Kostenlose Tools für JPG, PNG und WebP ohne Wasserzeichen – die meisten laufen direkt in deinem Browser.",
    "Free Online Image Editor – Resize, Compress & Convert": "Kostenloser Online-Bildeditor – Größe ändern, komprimieren und konvertieren",
    "Free online image editor — resize, compress and convert images": "Kostenloser Online-Bildeditor – Bilder online skalieren, komprimieren und konvertieren",
    "Edit, crop, resize, compress and convert images online. Free everyday image tools with no watermarks — most run in your browser, keeping your files on your device.": "Bearbeite, schneide zu, ändere die Größe, komprimiere und konvertiere Bilder online. Kostenlose Alltags-Tools ohne Wasserzeichen – die meisten laufen in deinem Browser, deine Dateien bleiben auf deinem Gerät.",
  },
};

export function createTranslator(locale: string) {
  const formatters = new Map<MessageId, IntlMessageFormat>();

  const t = (id: MessageId, values: MessageValues = {}): string => {
    const message = translations[locale]?.[id] ?? sourceMessages[id];
    let formatter = formatters.get(id);
    if (!formatter) {
      formatter = new IntlMessageFormat(message, locale);
      formatters.set(id, formatter);
    }
    const result = formatter.format(values);
    return Array.isArray(result) ? result.join("") : String(result);
  };

  const tx = <T>(value: T): T => {
    if (typeof value !== "string") return value;
    return (textTranslations[locale]?.[value] ?? value) as T;
  };
  return { t, tx };
}
