import sources from "./sources.json";
import english from "./catalogs/en.json";
import { createTranslator, type MessageBundle, type SourceCatalog, type TranslationCatalog } from "./messages";
import { getLocaleDefinition, getLocaleFromPath } from "./locales";
import { localizeHref } from "./routes";

const catalogs = import.meta.glob<TranslationCatalog>("./catalogs/*.json", { eager: true, import: "default" });
export function getMessageBundle(locale: string, namespace?: string): MessageBundle {
  const definition = getLocaleDefinition(locale);
  const catalog = catalogs[`./catalogs/${locale}.json`];
  if (!catalog) throw new Error(`Missing catalog for ${locale}`);
  const bundle: MessageBundle = { locale, sources: {}, messages: {}, strict: definition.status === "published" };
  for (const [id, record] of Object.entries(sources as SourceCatalog)) {
    if (namespace && record.namespace !== namespace && record.namespace !== "ui.common") continue;
    const translation = catalog[id];
    const current = translation?.sourceHash === record.sourceHash;
    if (locale !== "en" && definition.status === "published" && (!current || translation?.status !== "approved" || !translation.reviewer?.trim() || !translation.reviewedAt || !Number.isFinite(Date.parse(translation.reviewedAt)))) {
      throw new Error(`Unreviewed/missing/stale translation ${locale}:${id}`);
    }
    bundle.sources[id] = record.source;
    bundle.messages[id] = current ? translation.message : (english as TranslationCatalog)[id].message;
  }
  return bundle;
}
const translators = new Map<string, ReturnType<typeof createTranslator>>();
export function getPageTranslator(url: URL) {
  const locale = getLocaleFromPath(url.pathname);
  let translator = translators.get(locale);
  if (!translator) { translator = createTranslator(getMessageBundle(locale)); translators.set(locale, translator); }
  return { ...translator, locale, link: (href: string) => localizeHref(href, locale) };
}
