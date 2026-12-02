import editorMessages from "./fr/editor.json";
import { translate, type MessagePattern, type TextDictionary } from "./runtime";

export const editorDictionary: TextDictionary = editorMessages;

/** Swap English ", or " for " ou " inside passthrough format lists like "JPG, PNG, or WebP". */
function or(label: string): string {
  return label.replace(/, or /g, " ou ");
}

const editorPatterns: readonly MessagePattern[] = [
  {
    match: /^Choose dimensions from (\d+) to (\d+) pixels\.$/,
    fr: (parts) => `Choisissez des dimensions de ${parts[1]} à ${parts[2]} pixels.`,
  },
  {
    match: /^([\d,]+) bytes · Limit: ([\d,]+) bytes · (.+)$/,
    fr: (parts) => `${parts[1]} octets · Limite : ${parts[2]} octets · ${parts[3]}`,
  },
  {
    match: /^([\d,]+) bytes maximum\.$/,
    fr: (parts) => `${parts[1]} octets maximum.`,
  },
  {
    match: /^(\d+) KB or less$/,
    fr: (parts) => `${parts[1]} Ko ou moins`,
  },
  {
    match: /^Choose a target of at least (\d+) KB\.$/,
    fr: (parts) => `Choisissez une cible d’au moins ${parts[1]} Ko.`,
  },
  {
    match: /^Fit · (\d+)%$/,
    fr: (parts) => `Ajuster · ${parts[1]} %`,
  },
  {
    match: /^(\d+)° rotation selected$/,
    fr: (parts) => `Rotation de ${parts[1]}° sélectionnée`,
  },
  {
    match: /^(\d+) (box|boxes) added\. Review every area before downloading\.$/,
    fr: (parts) => (parts[2] === "box" ? `${parts[1]} zone ajoutée. Vérifiez chaque zone avant de télécharger.` : `${parts[1]} zones ajoutées. Vérifiez chaque zone avant de télécharger.`),
  },
  {
    match: /^(\d+) details found\. Scroll to see more\.$/,
    fr: (parts) => `${parts[1]} détails trouvés. Faites défiler pour en voir plus.`,
  },
  {
    match: /^Kept in this image: (.+)\.$/,
    fr: (parts) => `Conservé dans cette image : ${parts[1]}.`,
  },
  {
    match: /^This batch can hold (\d+) images\. Remove a file or choose fewer\.$/,
    fr: (parts) => `Ce lot peut contenir ${parts[1]} images. Retirez un fichier ou choisissez-en moins.`,
  },
  {
    match: /^Add up to (\d+) static JPG, PNG, or WebP photos\. Each image runs one at a time\.$/,
    fr: (parts) => `Ajoutez jusqu’à ${parts[1]} photos fixes JPG, PNG ou WebP. Chaque image est traitée une à la fois.`,
  },
  {
    match: /^(\d+) ready · (\d+) queued · (\d+) failed$/,
    fr: (parts) => `${parts[1]} prêtes · ${parts[2]} en attente · ${parts[3]} en échec`,
  },
  {
    match: /^Processing (.+)…$/,
    fr: (parts) => `Traitement de ${parts[1]}…`,
  },
  {
    match: /^Preview with background removed: (.+)$/,
    fr: (parts) => `Aperçu avec l’arrière-plan supprimé : ${parts[1]}`,
  },
  {
    match: /^Preview · (.+)$/,
    fr: (parts) => `Aperçu · ${parts[1]}`,
  },
  {
    match: /^Remove (.+) from batch$/,
    fr: (parts) => `Retirer ${parts[1]} du lot`,
  },
  {
    match: /^Preparing HD result for (.+)…$/,
    fr: (parts) => `Préparation du résultat HD pour ${parts[1]}…`,
  },
  {
    match: /^HD result downloaded for (.+)\.$/,
    fr: (parts) => `Résultat HD téléchargé pour ${parts[1]}.`,
  },
  {
    match: /^(\d+) subscription credits · (\d+) purchased credits$/,
    fr: (parts) => `${parts[1]} crédits d’abonnement · ${parts[2]} crédits achetés`,
  },
  {
    match: /^Available until (.+) UTC\.$/,
    fr: (parts) => `Disponible jusqu’à ${parts[1]} UTC.`,
  },
  {
    match: /^(\d+) of 40 blur strength$/,
    fr: (parts) => `Intensité du flou : ${parts[1]} sur 40`,
  },
  {
    match: /^Choose up to (\d+) (file|files) for this tool\.$/,
    fr: (parts) => `Choisissez jusqu’à ${parts[1]} ${parts[2] === "file" ? "fichier" : "fichiers"} pour cet outil.`,
  },
  {
    match: /^(\d+) files selected$/,
    fr: (parts) => `${parts[1]} fichier${parts[1] === "1" ? " sélectionné" : "s sélectionnés"}`,
  },
  {
    match: /^Photo (\d+) in collage$/,
    fr: (parts) => `Photo ${parts[1]} du collage`,
  },
  {
    match: /^Image (\d+) in combined result$/,
    fr: (parts) => `Image ${parts[1]} du résultat combiné`,
  },
  {
    match: /^Choose image (\d+)$/,
    fr: (parts) => `Choisir l’image ${parts[1]}`,
  },
  {
    match: /^Circular crop preview, (\d+) by (\d+) pixels$/,
    fr: (parts) => `Aperçu du recadrage circulaire, ${parts[1]} sur ${parts[2]} pixels`,
  },
  {
    match: /^(.+) controls$/,
    fr: (parts) => `Commandes de ${parts[1]}`,
  },
  {
    match: /^(Replace|Choose) photo (\d+)$/,
    fr: (parts) => `${parts[1] === "Replace" ? "Remplacer" : "Choisir"} la photo ${parts[2]}`,
  },
  {
    match: /^Move (.+) up$/,
    fr: (parts) => `Déplacer ${parts[1]} vers le haut`,
  },
  {
    match: /^Move (.+) down$/,
    fr: (parts) => `Déplacer ${parts[1]} vers le bas`,
  },
  {
    match: /^Add at least (\d+) (images for the animation|image page) to continue\.$/,
    fr: (parts) => `Ajoutez au moins ${parts[1]} ${parts[2] === "images for the animation" ? "images pour l’animation" : "page d’image"} pour continuer.`,
  },
  {
    match: /^Select at least (\d+) (file|files) to create a result\.$/,
    fr: (parts) => `Sélectionnez au moins ${parts[1]} ${parts[2] === "file" ? "fichier" : "fichiers"} pour créer un résultat.`,
  },
  {
    match: /^Preview of (.+)$/,
    fr: (parts) => `Aperçu de ${parts[1]}`,
  },
  {
    match: /^([\d,]+) bytes$/,
    fr: (parts) => `${parts[1]} octets`,
  },
  {
    match: /^Choose images to (resize|compress|convert|crop|watermark)$/,
    fr: (parts) => `Choisir des images à ${({ resize: "redimensionner", compress: "compresser", convert: "convertir", crop: "recadrer", watermark: "filigraner" } as Record<string, string>)[parts[1]]}`,
  },
  {
    match: /^Add images to (resize|compress|convert|crop|watermark)$/,
    fr: (parts) => `Ajouter des images à ${({ resize: "redimensionner", compress: "compresser", convert: "convertir", crop: "recadrer", watermark: "filigraner" } as Record<string, string>)[parts[1]]}`,
  },
  {
    match: /^(\d+) (image|images) added$/,
    fr: (parts) => `${parts[1]} image${parts[2] === "images" ? "s" : ""} ajoutée${parts[2] === "images" ? "s" : ""}`,
  },
  {
    match: /^This Batch job can include up to (\d+) eligible images\. Choose fewer images to continue\.$/,
    fr: (parts) => `Ce lot peut inclure jusqu’à ${parts[1]} images éligibles. Choisissez moins d’images pour continuer.`,
  },
  {
    match: /^Watermark logo: (.+)$/,
    fr: (parts) => `Logo du filigrane : ${parts[1]}`,
  },
  {
    match: /^This batch can use up to (\d+) credits?\. Your balance is ([\d,]+)\. Get credits or choose fewer images\.$/,
    fr: (parts) => `Ce lot peut utiliser jusqu’à ${parts[1]} crédit${parts[1] === "1" ? "" : "s"}. Votre solde est de ${parts[2]}. Obtenez des crédits ou choisissez moins d’images.`,
  },
  {
    match: /^Preview on (.+)\. The position, size, opacity, and tiling match the images you create\.$/,
    fr: (parts) => `Aperçu sur ${parts[1]}. La position, la taille, l’opacité et la répétition correspondent aux images que vous créez.`,
  },
  {
    match: /^(\d+) ready · (\d+) invalid · (\d+) selected$/,
    fr: (parts) => `${parts[1]} prêtes · ${parts[2]} non valides · ${parts[3]} sélectionnées`,
  },
  {
    match: /^(Paid|Free) batches include up to (\d+) (eligible|ordinary) images\. Uncheck one selected image to choose a different file\.$/,
    fr: (parts) => `Les lots ${parts[1] === "Paid" ? "payants" : "gratuits"} incluent jusqu’à ${parts[2]} images ${parts[3] === "eligible" ? "éligibles" : "ordinaires"}. Décochez une image sélectionnée pour choisir un autre fichier.`,
  },
  {
    match: /^Include (.+) in this batch$/,
    fr: (parts) => `Inclure ${parts[1]} dans ce lot`,
  },
  {
    match: /^ · output (.+)$/,
    fr: (parts) => ` · sortie ${parts[1]}`,
  },
  {
    match: /^Done · (.+)$/,
    fr: (parts) => `Terminée · ${parts[1]}`,
  },
  {
    match: /^Already (.+)\. No conversion needed\.$/,
    fr: (parts) => `Déjà en ${parts[1]}. Aucune conversion nécessaire.`,
  },
  {
    match: /^(Resize|Compress|Convert|Crop|Watermark) settings$/,
    fr: (parts) => ({ Resize: "Réglages du redimensionnement", Compress: "Réglages de la compression", Convert: "Réglages de la conversion", Crop: "Réglages du recadrage", Watermark: "Réglages du filigrane" } as Record<string, string>)[parts[1]],
  },
  {
    match: /^Apply to all selected images\. (\d+) selected\.$/,
    fr: (parts) => `Appliquer à toutes les images sélectionnées. ${parts[1]} sélectionnée${parts[1] === "1" ? "" : "s"}.`,
  },
  {
    match: /^Crop preview on (.+); the same relative area is used for every selected image\.$/,
    fr: (parts) => `Aperçu du recadrage sur ${parts[1]} ; la même zone relative est utilisée pour chaque image sélectionnée.`,
  },
  {
    match: /^Logo: (.+)$/,
    fr: (parts) => `Logo : ${parts[1]}`,
  },
  {
    match: /^Place watermark (top-left|top-right|center|bottom-left|bottom-right)$/,
    fr: (parts) => `Positionner le filigrane ${({ "top-left": "en haut à gauche", "top-right": "en haut à droite", center: "au centre", "bottom-left": "en bas à gauche", "bottom-right": "en bas à droite" } as Record<string, string>)[parts[1]]}`,
  },
  {
    match: /^Quality \((\d+)%\)$/,
    fr: (parts) => `Qualité (${parts[1]} %)`,
  },
  {
    match: /^All ready images are already (.+)\. Choose a different output format to create converted files\.$/,
    fr: (parts) => `Toutes les images prêtes sont déjà en ${parts[1]}. Choisissez un autre format de sortie pour créer des fichiers convertis.`,
  },
  {
    match: /^Browser safety limits apply to all users: up to (\d+) and (\d+) megapixels per input image; up to (\d+) of completed outputs per batch\. One ZIP can include up to (\d+) so archive creation stays within device memory; larger results stay available individually\.$/,
    fr: (parts) => `Les limites de sécurité du navigateur s’appliquent à tous les utilisateurs : jusqu’à ${parts[1]} et ${parts[2]} mégapixels par image d’entrée ; jusqu’à ${parts[3]} de sorties terminées par lot. Un ZIP peut contenir jusqu’à ${parts[4]} afin que la création de l’archive reste dans la mémoire de l’appareil ; les résultats plus volumineux restent disponibles individuellement.`,
  },
  {
    match: /^Up to (\d+) images per paid batch\. Each paid image uses 1 credit\.$/,
    fr: (parts) => `Jusqu’à ${parts[1]} images par lot payant. Chaque image payante utilise 1 crédit.`,
  },
  {
    match: /^(\d+) images ready\. The first 5 ordinary images are free; additional ordinary images and every HEIC conversion use 1 credit each\.$/,
    fr: (parts) => `${parts[1]} images prêtes. Les 5 premières images ordinaires sont gratuites ; les images ordinaires supplémentaires et chaque conversion HEIC utilisent 1 crédit chacune.`,
  },
  {
    match: /^(\d+) credits?$/,
    fr: (parts) => `${parts[1]} crédit${parts[1] === "1" ? "" : "s"}`,
  },
  {
    match: /^First (\d+) ordinary (image is|images are) free\.$/,
    fr: (parts) => (parts[1] === "1" ? `La première image ordinaire est gratuite.` : `Les ${parts[1]} premières images ordinaires sont gratuites.`),
  },
  {
    match: /^Available balance: (\d+) credits?\.$/,
    fr: (parts) => `Solde disponible : ${parts[1]} crédit${parts[1] === "1" ? "" : "s"}.`,
  },
  {
    match: /^Processing (\d+) of (\d+)( · (.+))?$/,
    fr: (parts) => `Traitement de ${parts[1]} sur ${parts[2]}${parts[3] ?? ""}`,
  },
  {
    match: /^(Resize|Compress|Convert|Crop|Watermark) (\d+) (image|images)$/,
    fr: (parts) => `${({ Resize: "Redimensionner", Compress: "Compresser", Convert: "Convertir", Crop: "Recadrer", Watermark: "Filigraner" } as Record<string, string>)[parts[1]]} ${parts[2]} image${parts[3] === "images" ? "s" : ""}`,
  },
  {
    match: /^This batch can use up to (\d+) credits?\. We reserve that amount now and charge only for completed, validated results\. Failed, cancelled, unchanged and unused items cost nothing\. You can download completed results or create a ZIP without another charge\.$/,
    fr: (parts) => `Ce lot peut utiliser jusqu’à ${parts[1]} crédit${parts[1] === "1" ? "" : "s"}. Nous réservons ce montant maintenant et ne facturons que les résultats terminés et validés. Les éléments en échec, annulés, inchangés et inutilisés ne coûtent rien. Vous pouvez télécharger les résultats terminés ou créer un ZIP sans frais supplémentaires.`,
  },
  {
    match: /^(\d+) ready · (\d+) failed( · (\d+) not processed)?$/,
    fr: (parts) => `${parts[1]} prêtes · ${parts[2]} en échec${parts[3] ? ` · ${parts[4]} non traitées` : ""}`,
  },
  {
    match: /^Successful files: (\d+) → (\d+)$/,
    fr: (parts) => `Fichiers réussis : ${parts[1]} → ${parts[2]}`,
  },
  {
    match: /^ · (.+) smaller$/,
    fr: (parts) => ` · ${parts[1]} plus léger`,
  },
  {
    match: /^ · (.+) larger$/,
    fr: (parts) => ` · ${parts[1]} plus lourd`,
  },
  {
    match: /^Preparing ZIP (\d+) of (\d+)…$/,
    fr: (parts) => `Préparation du ZIP ${parts[1]} sur ${parts[2]}…`,
  },
  {
    match: /^Download ZIP \((\d+) (image|images)\)$/,
    fr: (parts) => `Télécharger le ZIP (${parts[1]} image${parts[2] === "images" ? "s" : ""})`,
  },
  {
    match: /^Retry (\d+) failed (image|images) with original settings$/,
    fr: (parts) => `Réessayer ${parts[1]} image${parts[2] === "images" ? "s" : ""} en échec avec les réglages d’origine`,
  },
  {
    match: /^Completed outputs total (.+); they are too large for one ZIP\.$/,
    fr: (parts) => `Les sorties terminées totalisent ${parts[1]} ; elles sont trop volumineuses pour un seul ZIP.`,
  },
  {
    match: /^ZIP includes (\d+) completed (output|outputs) \((.+) before archiving\)\.$/,
    fr: (parts) => `Le ZIP contient ${parts[1]} sortie${parts[2] === "outputs" ? "s" : ""} terminée${parts[2] === "outputs" ? "s" : ""} (${parts[3]} avant archivage).`,
  },
  {
    match: /^The first (\d+) ordinary images in a batch are free\. Paid items use credits only after a successful result\.$/,
    fr: (parts) => `Les ${parts[1]} premières images ordinaires d’un lot sont gratuites. Les éléments payants n’utilisent des crédits qu’après un résultat réussi.`,
  },
  {
    match: /^(\d+) images checked\. Supported input: (.+)\. Output quality is the same for every free batch; no account or watermark is added\.$/,
    fr: (parts) => `${parts[1]} images vérifiées. Entrées prises en charge : ${editorDictionary[parts[2]] ?? parts[2]}. La qualité de sortie est la même pour chaque lot gratuit ; aucun compte ni filigrane n’est ajouté.`,
  },
  {
    match: /^The browser could not build the (photo|print sheet)\. Try again\.$/,
    fr: (parts) => `Le navigateur n’a pas pu créer la ${parts[1] === "photo" ? "photo" : "planche d’impression"}. Réessayez.`,
  },
  {
    match: /^You asked for (\d+) (copy|copies), but only (\d+) (copy|copies) fit\. The sheet holds (\d+)\. Nothing is cropped, stretched or overlapped to reach the number you asked for\.$/,
    fr: (parts) => `Vous avez demandé ${parts[1]} copie${parts[2] === "copies" ? "s" : ""}, mais seulement ${parts[3]} copie${parts[4] === "copies" ? "s" : ""} ${parts[4] === "copies" ? "tiennent" : "tient"}. La planche peut en contenir ${parts[5]}. Rien n’est recadré, étiré ni superposé pour atteindre le nombre demandé.`,
  },
  {
    match: /^(\d+) (copy|copies) on this sheet, with room for (\d+)\.$/,
    fr: (parts) => `${parts[1]} copie${parts[2] === "copies" ? "s" : ""} sur cette planche, avec de la place pour ${parts[3]}.`,
  },
  {
    match: /^Position the crop for ([\d.]+) × ([\d.]+) mm$/,
    fr: (parts) => `Positionnez le recadrage pour ${parts[1]} × ${parts[2]} mm`,
  },
  {
    match: /^Zoom · ([\d.]+)×$/,
    fr: (parts) => `Zoom · ${parts[1].replace(".", ",")}×`,
  },
  {
    match: /^at (\d+) PPI\.$/,
    fr: (parts) => `à ${parts[1]} PPI.`,
  },
  {
    match: /^Print sheet preview: (\d+) of (\d+) copies placed$/,
    fr: (parts) => `Aperçu de la planche d’impression : ${parts[1]} copie${parts[1] === "1" ? "" : "s"} placée${parts[1] === "1" ? "" : "s"} sur ${parts[2]}`,
  },
  {
    match: /^(\d+) across, (\d+) down\. Print the download at 100% \(actual size\) with fit-to-page turned off, then measure the first copy with a ruler\. Changing the margin or spacing changes how many copies fit\.$/,
    fr: (parts) => `${parts[1]} en largeur, ${parts[2]} en hauteur. Imprimez le téléchargement à 100 % (taille réelle), sans l’option « ajuster à la page », puis mesurez la première copie avec une règle. Modifier la marge ou l’espacement change le nombre de copies qui tiennent.`,
  },
  {
    match: /^Tag (.+)$/,
    fr: (parts) => `Balise ${parts[1]}`,
  },
  {
    match: /^([\d.]+) × ([\d.]+) mm, ([\d.]+) × ([\d.]+) in$/,
    fr: (parts) => `${parts[1]} × ${parts[2]} mm, ${parts[3].replace(".", ",")} × ${parts[4].replace(".", ",")} po`,
  },
  {
    match: /^Individual downloads are still available\.$/,
    fr: () => `Les téléchargements individuels restent disponibles.`,
  },
  {
    match: /^Choose a (.+) file\. This page converts (.+) images to (.+)\.$/,
    fr: (parts) => `Choisissez un fichier ${or(parts[1])}. Cette page convertit des images ${or(parts[2])} en ${or(parts[3])}.`,
  },
  {
    match: /^Opening (PNG|JPG|WebP|AVIF|GIF|SVG|HEIC)…$/,
    fr: (parts) => `Ouverture de ${parts[1]}…`,
  },
  {
    match: /^Choose a (.+) to convert$/,
    fr: (parts) => `Choisir un ${or(parts[1])} à convertir`,
  },
  {
    match: /^Drop a (.+) here, or choose one from your device\.$/,
    fr: (parts) => `Déposez un ${or(parts[1])} ici, ou choisissez-en un sur votre appareil.`,
  },
  {
    match: /^Select (PNG|JPG|WebP|AVIF|GIF|HEIC)$/,
    fr: (parts) => `Choisir un ${parts[1]}`,
  },
  {
    match: /^Your (PNG|JPG|WebP|AVIF|GIF) is ready$/,
    fr: (parts) => `Votre ${parts[1]} est prêt`,
  },
  {
    match: /^Converted (PNG|JPG|WebP|AVIF|GIF) preview$/,
    fr: (parts) => `Aperçu du ${parts[1]} converti`,
  },
  {
    match: /^Download (PNG|JPG|WebP|AVIF|GIF)$/,
    fr: (parts) => `Télécharger le ${parts[1]}`,
  },
  {
    match: /^(PNG|JPG|WebP|AVIF|GIF) preview$/,
    fr: (parts) => `Aperçu ${parts[1]}`,
  },
  {
    match: /^(PNG|JPG|WebP|AVIF|GIF|HEIC) to (PNG|JPG|WebP|AVIF) settings$/,
    fr: (parts) => `Réglages ${parts[1]} vers ${parts[2]}`,
  },
  {
    match: /^Choose the (PNG|JPG|WebP|AVIF|GIF) quality before downloading the converted image\.$/,
    fr: (parts) => `Choisissez la qualité ${parts[1]} avant de télécharger l’image convertie.`,
  },
  {
    match: /^Convert this image to (PNG|JPG|WebP|AVIF|GIF) without changing its pixel dimensions\.$/,
    fr: (parts) => `Convertissez cette image en ${parts[1]} sans modifier ses dimensions en pixels.`,
  },
  {
    match: /^(PNG|JPG|WebP|AVIF|GIF) quality$/,
    fr: (parts) => `Qualité ${parts[1]}`,
  },
  {
    match: /^Convert to (PNG|JPG|WebP|AVIF|GIF)$/,
    fr: (parts) => `Convertir en ${parts[1]}`,
  },
  {
    match: /^Choose another (.+)$/,
    fr: (parts) => `Choisir un autre ${or(parts[1])}`,
  },
];

export function editorText(locale: string, text: string): string {
  return translate(locale, editorDictionary, editorPatterns, text);
}
