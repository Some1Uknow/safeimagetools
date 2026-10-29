import assert from "node:assert/strict";
import test from "node:test";
import { getLocaleFromPath, localePath, stripLocale } from "../lib/i18n/locales.ts";
import { selectSuggestedLocale } from "../lib/i18n/selection.ts";

test("locale paths are canonical and reversible", () => {
  assert.equal(getLocaleFromPath("/fr/resize-image.html"), "fr");
  assert.equal(stripLocale("/fr/resize-image.html"), "/resize-image");
  assert.equal(stripLocale("/fr/index.html"), "/");
  assert.equal(localePath("/resize-image", "fr"), "/fr/resize-image");
  assert.equal(localePath("/", "fr"), "/fr");
  assert.equal(localePath("/resize-image", "en"), "/resize-image");
});

test("language suggestions prefer explicit choice and ordered browser languages", () => {
  const locales = [{ code: "en" }, { code: "fr" }, { code: "de" }];
  assert.equal(selectSuggestedLocale({ preference: "de", languages: ["fr-FR"], locales }), "de");
  assert.equal(selectSuggestedLocale({ languages: ["fr-CA", "en-US"], locales }), "fr");
  assert.equal(selectSuggestedLocale({ languages: ["es-ES"], locales, country: "DE", countryHints: { DE: "de" } }), "de");
  assert.equal(selectSuggestedLocale({ languages: ["es-ES"], locales }), "en");
});

