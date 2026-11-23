import { IntlMessageFormat } from "intl-messageformat";

export const sourceMessages = {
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
    "language.choose": "Choisir la langue",
    "language.dismiss": "Ignorer",
    "language.suggestion": "Passer à {language}",
    "language.unsaved": "Changer de langue peut quitter cette session de modification. Continuer ?",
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
  fr: {
    "SafeImageTools free image tools for resizing, compressing, converting, and cropping in your browser": "Outils gratuits SafeImageTools pour redimensionner, compresser, convertir et recadrer des images dans votre navigateur",
    "Free Online Image Editor – Resize, Compress & Convert": "Éditeur d’images en ligne gratuit – Redimensionner, compresser et convertir",
    "Edit, crop, resize, compress and convert images online. Free tools for JPG, PNG and WebP with no watermarks — most tools run in your browser.": "Modifiez, rognez, redimensionnez, compressez et convertissez des images en ligne. Outils gratuits pour JPG, PNG et WebP, sans filigrane — la plupart fonctionnent dans votre navigateur.",
    "Free online image editor — resize, compress and convert images": "Éditeur d’images en ligne gratuit — redimensionnez, compressez et convertissez vos images",
    "Edit, crop, resize, compress and convert images online. Free everyday image tools with no watermarks — most run in your browser, keeping your files on your device.": "Modifiez, rognez, redimensionnez, compressez et convertissez des images en ligne. Outils gratuits du quotidien, sans filigrane — la plupart fonctionnent dans votre navigateur et vos fichiers restent sur votre appareil.",
    "Edit, crop, resize, compress, convert, and enhance images in your browser. Free to use with no watermark. Most tools work offline, so local edits stay on your device.": "Modifiez, rognez, redimensionnez, compressez, convertissez et améliorez vos images dans votre navigateur. Utilisation gratuite, sans filigrane. La plupart des outils fonctionnent hors ligne : vos modifications restent sur votre appareil.",
    "Free online image editor without watermark": "Éditeur d’images en ligne gratuit sans filigrane",
    "Resize Image Online for Free | SafeImageTools": "Redimensionner une image en ligne gratuitement | SafeImageTools",
    "Resize Images Online – Exact Pixels & Dimensions": "Redimensionner une image en ligne gratuitement",
    "Resize an image to exact pixel dimensions in your browser. Crop to fill, fit without cropping, or choose to stretch the image, then download PNG, JPG, or WebP.": "Redimensionnez une image aux dimensions exactes dans votre navigateur. Recadrez pour remplir, ajustez sans recadrer ou étirez l’image, puis téléchargez-la en PNG, JPG ou WebP.",
    "Resize an image online for free": "Redimensionner une image en ligne gratuitement",
    "Compress Image Online for Free | SafeImageTools": "Compresser une image en ligne gratuitement | SafeImageTools",
    "Compress an image online or reduce it to a specific file size in KB. Keep the highest practical quality while processing the image in your browser.": "Compressez une image en ligne ou réduisez-la à une taille précise en Ko. Conservez la meilleure qualité possible tout en traitant l’image dans votre navigateur.",
    "Compress an image online": "Compresser une image en ligne",
    "Convert Image Online for Free | SafeImageTools": "Convertir une image en ligne gratuitement | SafeImageTools",
    "Convert JPG, PNG, and WebP images online for free. Choose a different output format, keep the original dimensions, and download the result without uploading your image.": "Convertissez gratuitement des images JPG, PNG et WebP en ligne. Choisissez un autre format de sortie, conservez les dimensions d’origine et téléchargez le résultat sans envoyer votre image.",
    "Convert images online": "Convertir des images en ligne",
    "Crop Image Online for Free | SafeImageTools": "Rogner une image en ligne gratuitement | SafeImageTools",
    "Crop freely or lock an image to 1:1, 4:5, 3:4, 4:3, 16:9, 3:2, 2:3, or 9:16. Adjust the frame in your browser and export as PNG, JPG, or WebP.": "Rognez librement une image ou choisissez un format 1:1, 4:5, 3:4, 4:3, 16:9, 3:2, 2:3 ou 9:16. Ajustez le cadre dans votre navigateur et exportez en PNG, JPG ou WebP.",
    "Crop an image online for free": "Rogner une image en ligne gratuitement",
    "Blur a Face in an Image | SafeImageTools": "Flouter un visage dans une image | SafeImageTools",
    "Manually mark faces, screens, or other private details and obscure the selected area. Runs in your browser; your original file remains unchanged.": "Sélectionnez manuellement les visages, écrans ou autres détails privés à masquer. L’outil fonctionne dans votre navigateur et votre fichier original reste inchangé.",
    "Blur a Face in an Image": "Flouter un visage dans une image",
    "Bulk Image Resizer Online | SafeImageTools": "Redimensionneur d’images en lot en ligne | SafeImageTools",
    "Bulk resize multiple JPG, PNG, or WebP images to shared pixel dimensions in your browser. Keep proportions, review each result, and download files separately or as a ZIP.": "Redimensionnez plusieurs images JPG, PNG ou WebP aux mêmes dimensions dans votre navigateur. Conservez les proportions, vérifiez chaque résultat et téléchargez les fichiers séparément ou dans un ZIP.",
    "Bulk image resizer": "Redimensionneur d’images en lot",
    "Bulk Image Compressor Online | SafeImageTools": "Compresseur d’images en lot en ligne | SafeImageTools",
    "Bulk compress multiple JPG, PNG, or WebP images to a target size in your browser. Review each result, then download files individually or as a ZIP.": "Compressez plusieurs images JPG, PNG ou WebP vers une taille cible dans votre navigateur. Vérifiez chaque résultat, puis téléchargez les fichiers séparément ou dans un ZIP.",
    "Bulk image compressor": "Compresseur d’images en lot",
    "Bulk Image Converter Online | SafeImageTools": "Convertisseur d’images en lot en ligne | SafeImageTools",
    "Bulk convert multiple HEIC, JPG, PNG, or WebP images to one shared output format in your browser. Download converted files individually or as a ZIP.": "Convertissez plusieurs images HEIC, JPG, PNG ou WebP vers un même format de sortie dans votre navigateur. Téléchargez les fichiers convertis séparément ou dans un ZIP.",
    "Bulk image converter": "Convertisseur d’images en lot",
    "Choose language": "Choisir la langue",
    "More options": "Plus d’options",
    Dismiss: "Ignorer",
    "Photo editor": "Éditeur photo",
    "Resize image": "Redimensionner l’image",
    "Compress image": "Compresser une image",
    "Crop image": "Rogner une image",
    "Bulk tools": "Outils en lot",
    "Get Pro": "Passer à Pro",
    Tools: "Outils",
    "More tools": "Plus d’outils",
    "All tools": "Tous les outils",
    Guides: "Guides",
    FAQ: "FAQ",
    "Your account": "Votre compte",
    About: "À propos",
    "Brand & assets": "Marque et ressources",
    Privacy: "Confidentialité",
    Terms: "Conditions",
    Contact: "Contact",
    Home: "Accueil",
    "Browse image tools": "Parcourir les outils d’image",
    "How to use this tool": "Comment utiliser cet outil",
    "Best for": "Idéal pour",
    "Read our privacy policy": "Lire notre politique de confidentialité",
    Limitations: "Limites",
    Questions: "Questions",
    "Related tools": "Outils associés",
    "Working with multiple images?": "Vous travaillez avec plusieurs images ?",
    "Try bulk tools here": "Essayez les outils en lot ici",
    "Free online image editing without watermarks": "Édition d’images en ligne gratuite, sans filigrane",
  },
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
