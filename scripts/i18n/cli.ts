import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import ts from "typescript";
import { parse } from "@astrojs/compiler";
import { IntlMessageFormat } from "intl-messageformat";
import type { SourceCatalog, TranslationCatalog, TranslationRecord } from "../../lib/i18n/messages";
import type { LocaleDefinition } from "../../lib/i18n/locales";
import { getPageRecords } from "../../lib/i18n/routes";

const root = process.cwd();
const sourceFile = path.join(root, "lib/i18n/sources.json");
const localeFile = path.join(root, "lib/i18n/locales.json");
const read = <T>(file: string): T => JSON.parse(fs.readFileSync(file, "utf8")) as T;
const write = (file: string, data: unknown) => fs.writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`);
const hash = (text: string) => crypto.createHash("sha256").update(text).digest("hex");
const catalogPath = (code: string) => path.join(root, "lib/i18n/catalogs", `${code}.json`);
const locales = read<LocaleDefinition[]>(localeFile);
const sources = read<SourceCatalog>(sourceFile);
const english = read<TranslationCatalog>(catalogPath("en"));
const [command = "coverage", code, filename] = process.argv.slice(2);
const option = (name: string) => { const index = process.argv.indexOf(name); return index >= 0 ? process.argv[index + 1] : undefined; };
function knownLocale(value: string | undefined): string {
  if (!value || !locales.some((item) => item.code === value)) throw new Error(`Specify a registered locale: ${value ?? "(missing)"}`);
  return value;
}
function argumentsOf(message: string, locale: string): Map<string, number> {
  const formatter = new IntlMessageFormat(message, locale, undefined, { ignoreTag: true });
  const args = new Map<string, number>();
  function visit(nodes: ReturnType<IntlMessageFormat["getAst"]>) {
    for (const node of nodes) {
      if (node.type === 1 || node.type === 2 || node.type === 3 || node.type === 4 || node.type === 5 || node.type === 6) {
        if (args.has(node.value) && args.get(node.value) !== node.type) throw new Error(`Argument type conflict: ${node.value}`);
        args.set(node.value, node.type);
      }
      if (node.type === 5 || node.type === 6) {
        if (!node.options.other) throw new Error(`Missing other branch: ${node.value}`);
        if (node.type === 6) {
          const categories = new Intl.PluralRules(locale, { type: node.pluralType }).resolvedOptions().pluralCategories;
          for (const category of Object.keys(node.options)) {
            if (!category.startsWith("=") && !categories.includes(category as typeof categories[number])) throw new Error(`Invalid plural category: ${category}`);
          }
        }
        for (const choice of Object.values(node.options)) visit(choice.value);
      }
    }
  }
  visit(formatter.getAst());
  return args;
}
function validateRecord(id: string, record: TranslationRecord, locale: string): string[] {
  const issues: string[] = [];
  const source = sources[id];
  if (!source) return ["unknown key"];
  if (record.sourceHash !== source.sourceHash) issues.push("stale source hash");
  if (typeof record.message !== "string" || !record.message.trim()) return [...issues, "empty message"];
  if (/<\/?[a-z][^>]*>/i.test(record.message)) issues.push("raw HTML is not allowed; use structured components");
  try {
    const expected = [...argumentsOf(english[id].message, "en")].sort();
    const actual = [...argumentsOf(record.message, locale)].sort();
    if (JSON.stringify(expected) !== JSON.stringify(actual)) issues.push("message argument names/types differ from English");
  } catch (error) { issues.push(error instanceof Error ? error.message : "invalid ICU message"); }
  return issues;
}
function report(locale: string, approved: boolean) {
  const catalog = read<TranslationCatalog>(catalogPath(locale));
  let translated = 0, reviewed = 0;
  const issues: string[] = [];
  for (const [id, source] of Object.entries(sources)) {
    if (source.sourceHash !== hash(source.source)) issues.push(`${id}: source hash mismatch`);
    const record = catalog[id];
    if (!record) { issues.push(`${id}: missing`); continue; }
    const errors = validateRecord(id, record, locale);
    if (errors.length) issues.push(`${id}: ${errors.join(", ")}`);
    else {
      translated++;
      const signed = record.status === "approved" && record.reviewer?.trim() && record.reviewedAt && Number.isFinite(Date.parse(record.reviewedAt));
      if (signed) reviewed++;
      else if (approved) issues.push(`${id}: missing review approval`);
    }
  }
  for (const id of Object.keys(catalog)) if (!sources[id]) issues.push(`${id}: unknown key`);
  return { locale, total: Object.keys(sources).length, translated, reviewed, issues };
}
function validateRoutes() {
  const pages = getPageRecords();
  if (new Set(pages.map(page => page.path)).size !== pages.length || new Set(pages.map(page => page.id)).size !== pages.length) throw new Error("Page ID or path collision");
  if (new Set(locales.map(locale => locale.code)).size !== locales.length) throw new Error("Duplicate locale");
  for (const locale of locales) {
    if (!/^[a-z]{2}(?:-[A-Z][a-z]{3})?(?:-[A-Z]{2})?$/.test(locale.code)) throw new Error(`Invalid locale syntax: ${locale.code}`);
    if (Intl.getCanonicalLocales(locale.code)[0] !== locale.code) throw new Error(`Noncanonical locale: ${locale.code}`);
    if (!["ltr", "rtl"].includes(locale.direction) || !["published", "draft"].includes(locale.status)) throw new Error(`Invalid locale metadata: ${locale.code}`);
    if (pages.some(page => page.path === `/${locale.code}`)) throw new Error(`Reserved locale path collision: ${locale.code}`);
  }
  if (locales.find(locale => locale.code === "en")?.status !== "published") throw new Error("English must stay published");
}
if (command === "add") {
  if (!code || !/^[a-z]{2}(?:-[A-Z][a-z]{3})?(?:-[A-Z]{2})?$/.test(code) || Intl.getCanonicalLocales(code)[0] !== code) throw new Error("Use a canonical language code such as es or pt-BR");
  if (locales.some(locale => locale.code === code) || getPageRecords().some(page => page.path === `/${code}`)) throw new Error(`Locale/path already exists: ${code}`);
  const name = option("--name") ?? new Intl.DisplayNames([code], { type: "language" }).of(code)!;
  const direction = option("--direction") ?? "ltr";
  if (direction !== "ltr" && direction !== "rtl") throw new Error("Direction must be ltr or rtl");
  const ogLocale = option("--og-locale");
  if (!ogLocale || !/^[a-z]{2}_[A-Z]{2}$/.test(ogLocale)) throw new Error("Provide --og-locale, for example es_ES");
  locales.push({ code, name, direction, ogLocale, status: "draft" });
  write(localeFile, locales); write(catalogPath(code), {});
  console.log(`Created draft ${code}. Run i18n:export ${code} <file> to prepare translations.`);
} else if (command === "export") {
  const locale = knownLocale(code);
  if (!filename) throw new Error("Specify an output JSON file");
  const catalog = read<TranslationCatalog>(catalogPath(locale));
  write(filename, { version: 1, locale, entries: Object.fromEntries(Object.entries(sources).map(([id, source]) => [id, { ...source, englishMessage: english[id].message, translation: catalog[id]?.message ?? "", reviewStatus: catalog[id]?.status ?? "missing" }])) });
  console.log(`Exported ${Object.keys(sources).length} entries to ${filename}`);
} else if (command === "import") {
  const locale = knownLocale(code);
  if (locale === "en" || !filename) throw new Error("Specify a non-English locale and an input file");
  const input = read<{ version: number; locale: string; entries: Record<string, { translation: string; sourceHash: string }> }>(filename);
  if (input.version !== 1 || input.locale !== locale) throw new Error("Wrong import format or locale");
  const catalog = read<TranslationCatalog>(catalogPath(locale));
  let imported = 0;
  for (const [id, entry] of Object.entries(input.entries)) {
    if (!entry.translation?.trim()) continue;
    const record: TranslationRecord = { message: entry.translation, sourceHash: entry.sourceHash, status: "draft" };
    const issues = validateRecord(id, record, locale);
    if (issues.length) throw new Error(`${id}: ${issues.join(", ")}`);
    if (catalog[id]?.message === record.message && catalog[id]?.sourceHash === record.sourceHash) continue;
    catalog[id] = record; imported++;
  }
  write(catalogPath(locale), catalog); console.log(`Imported ${imported} changed entries as drafts. Existing identical approvals retained.`);
} else if (command === "approve") {
  const locale = knownLocale(code), reviewer = option("--reviewer");
  if (locale === "en" || !filename || !reviewer?.trim()) throw new Error("Supply a non-English locale, a JSON array of reviewed IDs, and --reviewer NAME");
  const ids = read<string[]>(filename), catalog = read<TranslationCatalog>(catalogPath(locale));
  if (!Array.isArray(ids) || !ids.every(id => typeof id === "string")) throw new Error("Review file must be an array of message IDs");
  for (const id of ids) {
    if (!catalog[id]) throw new Error(`Missing ${id}`);
    const issues = validateRecord(id, catalog[id], locale);
    if (issues.length) throw new Error(`${id}: ${issues.join(", ")}`);
    catalog[id] = { ...catalog[id], status: "approved", reviewer, reviewedAt: new Date().toISOString() };
  }
  write(catalogPath(locale), catalog); console.log(`Recorded ${ids.length} review approvals from ${reviewer}. This command records human review; it does not perform it.`);
} else if (command === "enable") {
  const locale = knownLocale(code); validateRoutes();
  const result = report(locale, true);
  if (result.issues.length) throw new Error(`Cannot enable ${locale}: ${result.issues.length} issues; run i18n:validate ${locale}`);
  locales.find(item => item.code === locale)!.status = "published"; write(localeFile, locales);
  console.log(`Enabled ${locale}; translated routes, navigation, sitemap and hreflang will be generated on the next build.`);
} else if (command === "validate" || command === "coverage") {
  validateRoutes();
  const selected = code ? [knownLocale(code)] : locales.filter(item => command === "coverage" || item.status === "published").map(item => item.code);
  let invalid = false;
  for (const locale of selected) {
    const result = report(locale, command === "validate");
    console.log(`${locale}: ${result.translated}/${result.total} translated; ${result.reviewed}/${result.total} reviewed; ${result.issues.length} issues`);
    if (command === "validate" && result.issues.length) { invalid = true; console.error(result.issues.slice(0, 15).join("\n")); }
    if (option("--output")) write(option("--output")!, result);
  }
  if (invalid) process.exitCode = 1;
} else if (command === "extract" || command === "audit") {
  // Source IDs are stable content hashes. Existing explicit IDs remain intact.
  const files = (dir: string): string[] => fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => entry.isDirectory() ? files(path.join(dir, entry.name)) : /\.(ts|tsx|astro|json)$/.test(entry.name) ? [path.join(dir, entry.name)] : []);
  const escapeIcu = (text: string) => text.replace(/'/g, "''").replace(/[{}]/g, char => `'${char}'`);
  const candidate = (text: string) => /[a-zA-Z]/.test(text) && /[A-Z]|\s/.test(text) && text.length < 1600 && !/^[/#@]|^\.\.?\/|^https?:|^mailto:|^m_[a-f\d]+$|^use client$|^[mM]\d|^rgba\(|^linear-gradient|^translate/.test(text) && !/(?:bg-|text-|border-|rounded-|px-|py-|focus:|hover:|^image\/|^application\/)/.test(text) && !/(?:^|\s)(?:h-|w-|min-h-|max-h-|min-w-|max-w-|space-y-|shrink-|ring-|hidden\b|block\b|relative\b|absolute\b|pointer-events-|overflow-|rotate-|mb-|mt-|pb-|pt-)[^ ]*/.test(text) && !/^[a-z\d_-]+(?:\.[\w-]+)+$/.test(text);
  let added = 0;
  const unregistered: string[] = [];
  const unwrapped: string[] = [];
  const intentional = new Set(["PNG", "JPG", "JPEG", "WebP", "SVG", "GIF", "BMP", "AVIF", "RAW", "px", "KB", "MB", "B", "iLoveIMG", "Sekora Studios", "X", "llms.txt", "iloveimg@proton.me", "www.iloveimg.fun"]);
  const isIntentional = (value: string) => intentional.has(value) || /^\d+px$/.test(value);
  const register = (text: string, file: string) => {
    if (!candidate(text) || /^(?:\(max-width:|CompressionError$|ResizeError$|sourceFile$|targetBytes$|naturalWidth$|naturalHeight$|fontSize$|fontFamily$|italic $|bold $)/.test(text)) return;
    const id = `m_${hash(text).slice(0, 16)}`;
    if (sources[id]) return;
    if (command === "audit") { unregistered.push(`${file}: ${text.slice(0, 120)}`); return; }
    const namespace = file.includes("FormatConverter") ? "ui.converter" : file.includes("TransformTool") ? "ui.transform" : file.startsWith("components/editor/") || file.includes("GesturePreview") ? "ui.editor" : file.startsWith("components/") || ["lib/types.ts", "lib/filters.ts"].includes(file) ? "ui.common" : "site";
    sources[id] = { source: text, sourceHash: hash(text), namespace, locations: [file] };
    english[id] = { message: escapeIcu(text), sourceHash: hash(text), status: "approved", reviewer: "source", reviewedAt: new Date().toISOString() }; added++;
  };
  for (const file of [...files("components"), ...files("src"), ...files("lib")].filter(file => !file.includes("/i18n/") && !(file.startsWith("src/") && file.endsWith(".ts")))) {
    const text = fs.readFileSync(file, "utf8");
    if (file.endsWith(".json")) {
      const walk = (value: unknown) => { if (typeof value === "string") register(value, file); else if (Array.isArray(value)) value.forEach(walk); else if (value && typeof value === "object") Object.values(value).forEach(walk); };
      walk(JSON.parse(text)); continue;
    }
    const chunks: string[] = [];
    if (file.endsWith(".astro")) {
      const { ast } = await parse(text);
      const walk = (node: { type: string; name?: string; value?: string; attributes?: Array<{name: string; kind?: string; value?: string}>; children?: unknown[] }, parent?: {type: string}) => {
        if (node.name === "script" || node.name === "style" || node.attributes?.some(attribute => attribute.name === "data-i18n-review-only")) return;
        if (node.type === "frontmatter") chunks.push(node.value ?? "");
        for (const attribute of node.attributes ?? []) {
          if (attribute.kind === "quoted" && ["alt", "title", "aria-label", "placeholder", "heading", "description", "completeLabel"].includes(attribute.name)) {
            register(attribute.value ?? "", file);
            if (node.type === "element" && attribute.value?.trim() && !isIntentional(attribute.value)) unwrapped.push(`${file}: ${attribute.name}=${attribute.value}`);
          }
        }
        if (node.type === "text" && node.value && parent?.type !== "expression") {
          const value = node.value.replace(/\s+/g, " ").trim();
          register(value, file);
          if (/[A-Za-z]/.test(value) && !isIntentional(value)) unwrapped.push(`${file}: ${value.slice(0, 100)}`);
        }
        for (const child of node.children ?? []) walk(child as typeof node, node);
      };
      walk(ast);
    } else chunks.push(text);
    for (const chunk of chunks) {
      const ast = ts.createSourceFile(file, chunk, ts.ScriptTarget.Latest, true, file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
      const walk = (node: ts.Node) => {
        if (ts.isImportDeclaration(node) || ts.isThrowStatement(node)) return;
        if (ts.isCallExpression(node) && node.expression.getText(ast).startsWith("console.")) return;
        if (ts.isJsxAttribute(node) && !["alt", "title", "aria-label", "placeholder", "heading", "description", "completeLabel"].includes(node.name.getText(ast))) return;
        if (ts.isJsxText(node)) {
          const value = node.text.replace(/\s+/g, " ").trim();
          if (/[A-Za-z]/.test(value) && !isIntentional(value)) unwrapped.push(`${file}: ${value.slice(0, 100)}`);
        }
        if (ts.isJsxAttribute(node) && node.initializer && ts.isStringLiteral(node.initializer) && candidate(node.initializer.text) && !isIntentional(node.initializer.text)) unwrapped.push(`${file}: ${node.getText(ast).slice(0, 100)}`);
        if (ts.isStringLiteral(node)) register(node.text, file);
        ts.forEachChild(node, walk);
      }; walk(ast);
    }
  }
  if (command === "audit") {
    console.log(`${unregistered.length} unregistered source strings; ${unwrapped.length} display strings without a translator`);
    if (unregistered.length || unwrapped.length) { console.error([...unregistered, ...unwrapped].slice(0, 40).join("\n")); process.exitCode = 1; }
  } else { write(sourceFile, sources); write(catalogPath("en"), english); }
  if (command === "extract") console.log(`Added ${added} source messages. New display text still needs t(id) or tx(value) at its rendering boundary.`);
} else throw new Error(`Unknown i18n command: ${command}`);
