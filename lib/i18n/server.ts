import { getLocaleDefinition, getLocaleFromPath } from "./locales";
import { localizeHref } from "./routes";
import { createTranslator } from "./messages";

const translators = new Map<string, ReturnType<typeof createTranslator>>();

export function getPageTranslator(url: URL) {
  const locale = getLocaleFromPath(url.pathname);
  getLocaleDefinition(locale);

  let translator = translators.get(locale);
  if (!translator) {
    translator = createTranslator(locale);
    translators.set(locale, translator);
  }

  return {
    ...translator,
    locale,
    link: (href: string) => localizeHref(href, locale),
  };
}

