import { IntlMessageFormat } from "intl-messageformat";
import type sources from "./sources.json";

export type MessageId = keyof typeof sources;

export interface SourceMessage {
  source: string;
  sourceHash: string;
  namespace: string;
  locations: string[];
}
export interface TranslationRecord {
  message: string;
  sourceHash: string;
  status: "draft" | "approved";
  reviewer?: string;
  reviewedAt?: string;
}
export type SourceCatalog = Record<string, SourceMessage>;
export type TranslationCatalog = Record<string, TranslationRecord>;
export type Values = Record<string, string | number | boolean | Date>;
export interface MessageBundle {
  locale: string;
  sources: Record<string, string>;
  messages: Record<string, string>;
  strict: boolean;
}

export function createTranslator(bundle: MessageBundle) {
  const formatters = new Map<string, IntlMessageFormat>();
  const bySource = new Map(Object.entries(bundle.sources).map(([id, source]) => [source, id]));
  const t = (id: MessageId, values: Values = {}): string => {
    const message = bundle.messages[id];
    if (message === undefined) throw new Error(`Missing message ${bundle.locale}:${id}`);
    let formatter = formatters.get(id);
    if (!formatter) {
      formatter = new IntlMessageFormat(message, bundle.locale, undefined, { ignoreTag: true });
      formatters.set(id, formatter);
    }
    const result = formatter.format(values);
    return Array.isArray(result) ? result.join("") : String(result);
  };
  // Source lookup is the migration adapter for data records and library labels.
  // Explicit t(id, values) is used for static text and dynamic UI messages.
  const tx = <T>(value: T): T => {
    if (typeof value !== "string") return value;
    const id = bySource.get(value);
    if (id) return t(id as MessageId) as T;
    return value;
  };
  return { t, tx };
}
