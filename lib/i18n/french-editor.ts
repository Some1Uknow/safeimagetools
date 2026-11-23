import editorMessages from "./fr/editor.json";
import { translate, type MessagePattern, type TextDictionary } from "./runtime";

export const editorDictionary: TextDictionary = editorMessages;

const editorPatterns: readonly MessagePattern[] = [
  {
    match: /^Choose dimensions from (\d+) to (\d+) pixels\.$/,
    fr: (parts) => `Choisissez des dimensions de ${parts[1]} à ${parts[2]} pixels.`,
  },
  {
    match: /^([\d,]+) bytes · Limit: ([\d,]+) bytes · (.+)$/,
    fr: (parts) => `${parts[1]} octets · Limite : ${parts[2]} octets · ${parts[3]}`,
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
];

export function editorText(locale: string, text: string): string {
  return translate(locale, editorDictionary, editorPatterns, text);
}
