import { test, expect } from "@playwright/test";
import sharp from "sharp";

test.use({ serviceWorkers: "block" });

test("French batch dialog explains free limits and renewal without opening checkout", async ({ page, context, baseURL }) => {
  const attempts: string[] = [];
  await context.route("**/*", route => {
    const request = route.request();
    const url = new URL(request.url());
    if (/checkout|dodopayments|\/api\/batch\/credits/i.test(url.href)) {
      attempts.push(url.pathname);
      return route.abort();
    }
    if (url.origin !== new URL(baseURL!).origin || request.method() !== "GET") return route.abort();
    if (url.pathname === "/api/auth/get-session") return route.fulfill({ contentType: "application/json", body: "null" });
    return route.continue();
  });
  await page.goto("/fr/batch-compress");
  const island = page.locator('astro-island[component-url*="BatchProcessor"]:not([ssr])');
  await island.waitFor();
  const images = await Promise.all(Array.from({ length: 6 }, async (_, index) => ({
    name: `lot-${index}.png`,
    mimeType: "image/png",
    buffer: await sharp({ create: { width: 64, height: 48, channels: 3, background: { r: index * 30, g: 40, b: 90 } } }).png().toBuffer(),
  })));
  await island.locator('input[type="file"]').first().setInputFiles(images);
  const opener = island.getByRole("button", { name: "Obtenir des crédits", exact: true });
  await opener.click();
  const dialog = page.getByRole("dialog", { name: "Terminer le traitement du lot" });
  await expect(dialog).toContainText("Les 5 premières images");
  await expect(dialog.getByRole("radio", { name: /Max.*75 crédits/ })).toBeChecked();
  await dialog.getByRole("radio", { name: /Starter.*10 crédits/ }).check();
  await expect(dialog.getByRole("button", { name: /Acheter Starter/ })).toBeVisible();
  await dialog.getByRole("button", { name: /Voir les abonnements Premium/ }).click();
  await expect(dialog.getByRole("button", { name: /Annuel/ })).toHaveAttribute("aria-pressed", "true");
  await expect(dialog.getByRole("group", { name: "Fréquence de facturation" })).toBeVisible();
  await expect(dialog).toContainText("16,3 %");
  await expect(dialog).toContainText("$19.99 facturés une fois par an");
  await expect(dialog).toContainText("Les crédits inutilisés ne sont pas reportés");
  await dialog.getByRole("button", { name: "Mensuel", exact: true }).click();
  await expect(dialog.getByRole("button", { name: "Choisir Premium mensuel" })).toBeVisible();
  await expect(dialog).toContainText("$1.99 facturés chaque mois");
  await expect(dialog).toContainText("Renouvellement automatique jusqu’à résiliation depuis votre compte.");
  await expect(dialog).not.toContainText(/Checkout|yearly|monthly|Get credits|credits refreshed|Pay once|free images/i);
  expect(await dialog.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  await dialog.getByRole("button", { name: "Fermer les offres" }).click();
  await expect(dialog).toBeHidden();
  await opener.click();
  await dialog.getByRole("button", { name: "Choisir jusqu’à 5 images gratuites" }).click();
  await expect(dialog).toBeHidden();
  expect(attempts).toEqual([]);
});

test("French guest HD dialog offers a free preview and explains subscriptions", async ({ page, context, baseURL }) => {
  const attempts: string[] = [];
  const jobId = "12345678-1234-4234-8234-123456789abc";
  const expiresAt = new Date(Date.now() + 600000).toISOString();
  const dimensions = { width: 300, height: 200 };
  const preview = await sharp({ create: { ...dimensions, channels: 4, background: "#175049" } }).png().toBuffer();
  await page.addInitScript(id => sessionStorage.setItem("iloveimg.premium-image.v1", JSON.stringify({
    jobId: id, action: "remove-background", strength: 0,
  })), jobId);
  await context.route("**/*", route => {
    const request = route.request();
    const url = new URL(request.url());
    if (/checkout|dodopayments|\/api\/images\/render/i.test(url.href)) attempts.push(url.pathname);
    if (url.origin !== new URL(baseURL!).origin) return route.abort();
    if (url.pathname === "/api/auth/get-session") return route.fulfill({ contentType: "application/json", body: "null" });
    if (url.pathname === "/api/images/status") return route.fulfill({ json: { data: {
      jobId, state: "ready", action: "remove-background", previewAvailable: true,
      previewDimensions: dimensions, hdDimensions: { width: 1200, height: 800 }, expiresAt, errorCode: null,
    } } });
    if (url.pathname === "/api/images/download") return route.fulfill({ json: { data: {
      downloadUrl: url.origin + "/mock-preview.png", dimensions, expiresAt,
    } } });
    if (url.pathname === "/mock-preview.png") return route.fulfill({ body: preview, contentType: "image/png" });
    return request.method() === "GET" && !url.pathname.startsWith("/api/") ? route.continue() : route.abort();
  });
  await page.goto("/fr/background-remover");
  const opener = page.getByRole("button", { name: /(?:Download|Télécharger(?: en)?) HD/ });
  await opener.click();
  const dialog = page.getByRole("dialog", { name: "Télécharger en taille réelle" });
  await expect(dialog.getByRole("img", { name: "Aperçu sans arrière-plan" })).toBeVisible();
  await expect(dialog).toContainText("la suppression de l’arrière-plan coûte 1 crédit");
  await dialog.getByRole("button", { name: /Voir les abonnements Premium/ }).click();
  await expect(dialog).toContainText("Formule annuelle recommandée");
  await expect(dialog).toContainText("Traitement prioritaire des tâches payantes");
  await dialog.getByRole("button", { name: "Mensuel", exact: true }).click();
  await expect(dialog).toContainText("Choisir Premium mensuel");
  await expect(dialog).not.toContainText(/your image|your processed|credit packs|yearly|monthly|checkout|once|download free/i);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(opener).toBeFocused();
  await opener.click();
  const [download] = await Promise.all([page.waitForEvent("download"), dialog.getByRole("button", { name: "Télécharger l’aperçu gratuit" }).click()]);
  expect(await sharp(await download.path()).metadata()).toMatchObject(dimensions);
  expect(attempts).toEqual([]);
});
