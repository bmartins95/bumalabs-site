import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { LOCALES } from "../i18n";
import { ORIGINS, alternateUrls, localeUrl } from "./site";

interface InfraConfig {
  web: { domains: string[]; hostPrefixes?: Record<string, string> };
}

function infra(stage: string): InfraConfig {
  return parse(readFileSync(new URL(`../../infra/${stage}.yaml`, import.meta.url), "utf8"));
}

describe("localeUrl", () => {
  it("puts the default locale at the root and the rest under their slug", () => {
    expect(localeUrl("en", "dev")).toBe("https://dev.bumalabs.com.br/");
    expect(localeUrl("pt-BR", "dev")).toBe("https://dev.bumalabs.com.br/pt-br/");
    expect(localeUrl("zh-CN", "prod")).toBe("https://bumalabs.net/zh-cn/");
  });

  it("serves Portuguese from the .com.br root in prod", () => {
    expect(localeUrl("pt-BR", "prod")).toBe("https://bumalabs.com.br/");
  });

  it("lists every locale plus x-default as alternates", () => {
    const alternates = alternateUrls("prod");
    expect(alternates).toHaveLength(LOCALES.length + 1);
    expect(alternates.at(-1)).toEqual({ hreflang: "x-default", href: "https://bumalabs.net/" });
  });
});

describe.each(["dev", "prod"] as const)("infra/%s.yaml", (stage) => {
  const config = infra(stage);
  const origins = ORIGINS[stage];

  it("serves the stage's default origin", () => {
    expect(config.web.domains).toContain(new URL(origins.default).host);
  });

  it("routes each locale host to that locale's slug, and nothing else", () => {
    const expected = Object.fromEntries(
      Object.entries(origins.hosts ?? {}).map(([code, origin]) => [new URL(origin).host, `/${code.toLowerCase()}`])
    );
    expect(config.web.hostPrefixes ?? {}).toEqual(expected);
  });
});
