import React, { createContext, useContext, useMemo } from "react";
import { createTranslator, type MessageBundle } from "../../lib/i18n/messages";
import { localePath } from "../../lib/i18n/locales";

const Context = createContext<ReturnType<typeof createTranslator> & { locale: string; link: (href: string) => string } | null>(null);
export function I18nProvider({ bundle, paths, children }: { bundle: MessageBundle; paths: string[]; children: React.ReactNode }) {
  const value = useMemo(() => ({
    ...createTranslator(bundle),
    locale: bundle.locale,
    link: (href: string) => {
      if (!href.startsWith("/") || href.startsWith("//")) return href;
      const url = new URL(href, "https://local.invalid");
      return paths.includes(url.pathname) ? `${localePath(url.pathname, bundle.locale)}${url.search}${url.hash}` : href;
    },
  }), [bundle, paths]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
export function useI18n() {
  const value = useContext(Context);
  if (!value) throw new Error("Image tools require I18nProvider.");
  return value;
}
