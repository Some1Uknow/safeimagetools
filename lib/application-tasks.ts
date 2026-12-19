export function applicationTasks(fr:boolean) {
  const t=(en:string, french:string)=>fr?french:en;
  const jee="https://cdnbbsr.s3waas.gov.in/s3f8e59f4b2fe7c5705bf878bbd494ccdf/uploads/2026/10/202610241890224107.pdf#page=9";
  return [
    {id:"jee", title:t("JEE Main 2027 · scanned photo","JEE Main 2027 · photo numérisée"),
      w:"", h:"", min:10, max:200, fit:"whole", until:"2027-01-05", url:jee,
      note:t("Use a recent passport-size color photo on white. Save a JPG between 10 and 200 KB. The bulletin gives no pixel dimensions for this scan.",
        "Utilisez une photo d’identité récente en couleur sur fond blanc. Enregistrez un JPG de 10 à 200 Ko. La notice ne fixe pas de dimensions en pixels."),
      check:t("Your face should fill 80% of the picture. Show both ears and remove your mask. You also need a separate live photo during the application.",
        "Le visage doit occuper 80 % de la photo. Montrez les deux oreilles, sans masque. Vous devrez aussi prendre une photo en direct lors de l’inscription."),
      tip:t("If the scan includes a page around the portrait, crop away the paper first. Reducing the file size alone leaves the page in the picture.",
        "Si la page apparaît autour du portrait, recadrez la photo. La compression seule ne supprime pas les bords du papier.")},
    {id:"jee-sign",title:t("JEE Main 2027 · signature","JEE Main 2027 · signature"),
      w:"",h:"",min:10,max:100,fit:"whole",until:"2027-01-05",url:jee,
      note:t("The scanned signature must be a legible JPG from 10 to 100 KB. Keep the original proportions. The bulletin gives no required pixel count.",
        "La signature numérisée doit rester lisible dans un JPG de 10 à 100 Ko. Gardez les proportions d’origine. La notice ne précise pas le nombre de pixels."),
      check:t("Inspect the first and last strokes at full size. Retake a blurred scan before trying to compress it.",
        "Vérifiez les premiers et derniers traits en taille réelle. Si la signature est floue, refaites le scan avant de le compresser."),
      tip:t("If the JPG is under 10 KB, start from a larger scan with real detail. The tool won’t add filler bytes to reach the minimum.",
        "Si le JPG fait moins de 10 Ko, utilisez un scan plus détaillé. L’outil n’ajoute pas d’octets inutiles pour atteindre le minimum.")},
    {id:"visa",title:t("India e-Visa · square photo","e-Visa indien · photo carrée"),
      w:"600",h:"600",min:10,max:1000,fit:"fill",until:"2027-01-18",url:"https://indianvisaonline.gov.in/evisa/",
      note:t("The portal requires a square JPG from 10 KB to 1 MB without borders. We use 600 × 600 pixels as a working size. Other square sizes may qualify.",
        "Le portail exige un JPG carré de 10 Ko à 1 Mo sans bordure. Nous proposons 600 × 600 pixels. D’autres formats carrés peuvent convenir."),
      check:t("Center your whole head, from hair to chin. Face forward with eyes open and glasses off. Use a plain light or white background without shadows.",
        "Centrez toute la tête, des cheveux au menton. Regardez devant vous, les yeux ouverts, sans lunettes. Choisissez un fond uni clair ou blanc, sans ombre."),
      tip:t("If the crop cuts off your chin even at minimum zoom, take a new photo from farther away. Adding borders would change the shape without fixing the framing.",
        "Si le menton est coupé même au zoom minimal, reprenez la photo de plus loin. Ajouter des bordures ne corrigerait pas le cadrage.")},
    {id:"gate",title:t("GATE 2027 · signature reference","GATE 2027 · exemple de signature"),
      w:"480",h:"150",min:3,max:300,fit:"whole",until:"2027-03-31",url:"https://gate2027.iitm.ac.in/photograph_and_signature",
      note:t("Registration has closed. For the 2027 direct upload, the JPG had to weigh 3–300 KB and measure 250–580 px wide by 80–180 px high. Its width had to be 2.75 to 3.75 times its height.",
        "Les inscriptions sont closes. Pour le dépôt direct de 2027, le JPG devait peser de 3 à 300 Ko et mesurer de 250 à 580 px de large sur 80 à 180 px de haut. La largeur devait représenter 2,75 à 3,75 fois la hauteur."),
      check:t("The example uses 480 × 150 pixels. Check that your own handwritten signature in black or dark blue fills 70–80% of the frame. Check the separate DigiLocker rules if you use that channel.",
        "L’exemple utilise 480 × 150 pixels. Votre signature manuscrite à l’encre noire ou bleu foncé doit occuper 70 à 80 % du cadre. Vérifiez les règles distinctes de DigiLocker si vous utilisez ce service."),
      tip:t("A narrow signature can leave too much blank space. Try cropping the unused paper while keeping the ends of every stroke.",
        "Une signature étroite peut laisser trop d’espace vide. Recadrez le papier sans couper les extrémités des traits.")},
  ];
}
export type ApplicationTask = ReturnType<typeof applicationTasks>[number];
