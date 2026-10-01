import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { alternateUrls } from "../config/site";

const SOURCE = readFileSync(new URL("../../public/lang.js", import.meta.url), "utf8");
const ALTERNATES = alternateUrls("prod");

interface Env {
  url: string;
  htmlLang?: string;
  languages?: string[];
  saved?: string | null;
  storageBlocked?: boolean;
  alternates?: { hreflang: string; href: string }[];
}

// Runs public/lang.js against a minimal fake browser and reports what it did.
function run(env: Env) {
  const url = new URL(env.url);
  const store = new Map<string, string>(env.saved ? [["bumalabs.lang", env.saved]] : []);
  const result = {
    replacedWith: null as string | null,
    assigned: null as string | null,
    historyUrl: null as string | null,
    store,
    change: (_select: unknown) => {},
  };

  const links = (env.alternates ?? ALTERNATES).map(({ hreflang, href }) => ({
    getAttribute: (name: string) => (name === "hreflang" ? hreflang : href),
  }));
  const document = {
    documentElement: { lang: env.htmlLang ?? "en" },
    querySelectorAll: () => links,
    addEventListener: (type: string, handler: (event: unknown) => void) => {
      if (type === "change") result.change = (select) => handler({ target: select });
    },
  };
  const location = {
    origin: url.origin,
    pathname: url.pathname,
    search: url.search,
    hash: url.hash,
    replace: (to: string) => (result.replacedWith = to),
    assign: (to: string) => (result.assigned = to),
  };
  const history = { replaceState: (_s: unknown, _t: string, to: string) => (result.historyUrl = to) };
  const navigator = { languages: env.languages ?? ["en-US"], language: (env.languages ?? ["en-US"])[0] };
  const localStorage = {
    getItem: (k: string) => {
      if (env.storageBlocked) throw new Error("blocked");
      return store.get(k) ?? null;
    },
    setItem: (k: string, v: string) => {
      if (env.storageBlocked) throw new Error("blocked");
      store.set(k, v);
    },
  };

  new Function("document", "location", "history", "navigator", "localStorage", SOURCE)(
    document,
    location,
    history,
    navigator,
    localStorage
  );
  return result;
}

function select(code: string, href: string) {
  return {
    hasAttribute: (name: string) => name === "data-language-select",
    value: href,
    selectedIndex: 0,
    options: [{ getAttribute: () => code }],
  };
}

describe("first visit to the default-locale home", () => {
  it("sends a Portuguese browser to the .com.br root", () => {
    expect(run({ url: "https://bumalabs.net/", languages: ["pt-BR", "en"] }).replacedWith).toBe("https://bumalabs.com.br/");
  });

  it("matches by primary subtag", () => {
    expect(run({ url: "https://bumalabs.net/", languages: ["zh-TW"] }).replacedWith).toBe("https://bumalabs.net/zh-cn/");
    expect(run({ url: "https://bumalabs.net/", languages: ["pt-PT"] }).replacedWith).toBe("https://bumalabs.com.br/");
  });

  it("takes the first supported language in preference order", () => {
    expect(run({ url: "https://bumalabs.net/", languages: ["it", "de-AT", "fr"] }).replacedWith).toBe("https://bumalabs.net/de/");
  });

  it("stays on English when nothing matches or English comes first", () => {
    expect(run({ url: "https://bumalabs.net/", languages: ["it", "nl"] }).replacedWith).toBeNull();
    expect(run({ url: "https://bumalabs.net/", languages: ["en-GB", "pt-BR"] }).replacedWith).toBeNull();
  });

  it("follows a saved choice over the browser language", () => {
    expect(run({ url: "https://bumalabs.net/", languages: ["pt-BR"], saved: "en" }).replacedWith).toBeNull();
    expect(run({ url: "https://bumalabs.net/", languages: ["en"], saved: "ja" }).replacedWith).toBe("https://bumalabs.net/ja/");
  });

  it("still detects when storage is blocked", () => {
    expect(run({ url: "https://bumalabs.net/", languages: ["es"], storageBlocked: true }).replacedWith).toBe("https://bumalabs.net/es/");
  });
});

describe("pages that never redirect", () => {
  it("leaves locale pages alone", () => {
    expect(run({ url: "https://bumalabs.net/es/", htmlLang: "es", languages: ["pt-BR"] }).replacedWith).toBeNull();
    expect(run({ url: "https://bumalabs.com.br/", htmlLang: "pt-BR", languages: ["en"] }).replacedWith).toBeNull();
  });

  it("does nothing on pages without hreflang links (the 404)", () => {
    expect(run({ url: "https://bumalabs.net/", languages: ["pt-BR"], alternates: [] }).replacedWith).toBeNull();
  });
});

describe("?lang=", () => {
  it("saves the choice, strips the parameter and does not redirect", () => {
    const result = run({ url: "https://bumalabs.net/?lang=en#about", languages: ["pt-BR"] });
    expect(result.store.get("bumalabs.lang")).toBe("en");
    expect(result.historyUrl).toBe("/#about");
    expect(result.replacedWith).toBeNull();
  });

  it("keeps other query parameters", () => {
    expect(run({ url: "https://bumalabs.net/es/?a=1&lang=es&b=2", htmlLang: "es" }).historyUrl).toBe("/es/?a=1&b=2");
  });

  it("ignores unknown codes", () => {
    expect(run({ url: "https://bumalabs.net/?lang=xx" }).store.has("bumalabs.lang")).toBe(false);
  });
});

describe("the language select", () => {
  it("saves and navigates within the same domain", () => {
    const result = run({ url: "https://bumalabs.net/es/", htmlLang: "es" });
    result.change(select("fr", "https://bumalabs.net/fr/"));
    expect(result.store.get("bumalabs.lang")).toBe("fr");
    expect(result.assigned).toBe("https://bumalabs.net/fr/");
  });

  it("carries the choice to the other domain", () => {
    const result = run({ url: "https://bumalabs.com.br/", htmlLang: "pt-BR" });
    result.change(select("en", "https://bumalabs.net/"));
    expect(result.assigned).toBe("https://bumalabs.net/?lang=en");
  });

  it("ignores other selects", () => {
    const result = run({ url: "https://bumalabs.net/es/", htmlLang: "es" });
    result.change({ hasAttribute: () => false });
    expect(result.assigned).toBeNull();
  });
});
