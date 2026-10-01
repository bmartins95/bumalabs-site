import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import data from "./strings.json";
import { DEFAULT_LOCALE, LOCALES, scriptOf, slugOf, stringsFor } from ".";

const english = stringsFor(DEFAULT_LOCALE);

describe("strings", () => {
  it("has strings for every listed language and nothing else", () => {
    expect(Object.keys(data.strings).sort()).toEqual(LOCALES.map((l) => l.code).sort());
  });

  it.each(LOCALES.map((l) => l.code))("%s has every key English has, all non-empty", (code) => {
    const strings = stringsFor(code);
    expect(Object.keys(strings).sort()).toEqual(Object.keys(english).sort());
    for (const [key, value] of Object.entries(strings)) {
      if (key === "f") continue;
      expect(value, key).toBeTypeOf("string");
      expect((value as string).trim(), key).not.toBe("");
    }
    expect(strings.f).toHaveLength(english.f.length);
    for (const [name, description] of strings.f) {
      expect(name.trim()).not.toBe("");
      expect(description.trim()).not.toBe("");
    }
  });
});

describe("locales", () => {
  it("only Arabic is right-to-left", () => {
    expect(LOCALES.filter((l) => l.dir === "rtl").map((l) => l.code)).toEqual(["ar"]);
  });

  it("serves the default locale at the root and the rest under unique slugs", () => {
    expect(slugOf(DEFAULT_LOCALE)).toBe("");
    const slugs = LOCALES.filter((l) => l.code !== DEFAULT_LOCALE).map((l) => slugOf(l.code));
    expect(new Set(slugs).size).toBe(slugs.length);
    expect(slugOf("pt-BR")).toBe("pt-br");
  });

  it.each(LOCALES.map((l) => l.code))("%s has a page that renders it", (code) => {
    const slug = slugOf(code);
    const page = new URL(`../pages/${slug ? `${slug}/` : ""}index.astro`, import.meta.url);
    expect(existsSync(page), page.pathname).toBe(true);
    expect(readFileSync(page, "utf8")).toContain(`<Home locale="${code}" />`);
  });

  it("maps non-Latin locales to their script", () => {
    expect(scriptOf("pt-BR")).toBe("latin");
    expect(scriptOf("ru")).toBe("cyrillic");
    expect(scriptOf("zh-CN")).toBe("han");
    expect(scriptOf("ar")).toBe("arabic");
  });
});
