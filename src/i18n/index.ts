import data from "./strings.json";

export type Strings = (typeof data.strings)["en"];

export interface Locale {
  code: string;
  nativeName: string;
  dir: "ltr" | "rtl";
}

export const LOCALES: readonly Locale[] = data.languages as Locale[];
export const DEFAULT_LOCALE = "en";

// Typography differs per writing system (font stack, uppercase, tracking,
// line-height — see the design handoff), so pages carry their script.
export type Script = "latin" | "cyrillic" | "han" | "japanese" | "devanagari" | "arabic";

const SCRIPTS: Record<string, Script> = {
  ru: "cyrillic",
  "zh-CN": "han",
  ja: "japanese",
  hi: "devanagari",
  ar: "arabic",
};

export function scriptOf(code: string): Script {
  return SCRIPTS[code] ?? "latin";
}

// URL path segment of a locale: "" for the default locale, which lives at the
// root, otherwise the lowercased code ("pt-BR" → "pt-br").
export function slugOf(code: string): string {
  return code === DEFAULT_LOCALE ? "" : code.toLowerCase();
}

export function getLocale(code: string): Locale {
  const locale = LOCALES.find((l) => l.code === code);
  if (!locale) throw new Error(`Unknown locale "${code}"`);
  return locale;
}

export function stringsFor(code: string): Strings {
  const strings = (data.strings as Record<string, Strings>)[code];
  if (!strings) throw new Error(`No strings for locale "${code}"`);
  return strings;
}
