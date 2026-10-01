import { DEFAULT_LOCALE, LOCALES, slugOf } from "../i18n";

export type Stage = "local" | "dev" | "prod";

interface StageOrigins {
  // Origin serving the default locale at "/" and every other locale under
  // "/<slug>/".
  default: string;
  // Locales served at the root of their own domain instead. Must mirror
  // web.hostPrefixes in infra/<stage>.yaml (checked by site.test.ts).
  hosts?: Record<string, string>;
}

export const ORIGINS: Record<Stage, StageOrigins> = {
  local: { default: "http://localhost:4321" },
  dev: { default: "https://dev.bumalabs.com.br" },
  prod: {
    default: "https://bumalabs.net",
    hosts: { "pt-BR": "https://bumalabs.com.br" },
  },
};

export function currentStage(): Stage {
  const stage = process.env.SITE_STAGE ?? "local";
  if (!(stage in ORIGINS)) throw new Error(`Unknown SITE_STAGE "${stage}"`);
  return stage as Stage;
}

// Absolute public URL of a locale's home page on a stage.
export function localeUrl(code: string, stage: Stage = currentStage()): string {
  const origins = ORIGINS[stage];
  const host = origins.hosts?.[code];
  if (host) return `${host}/`;
  const slug = slugOf(code);
  return `${origins.default}/${slug ? `${slug}/` : ""}`;
}

export function alternateUrls(stage: Stage = currentStage()) {
  return [
    ...LOCALES.map((l) => ({ hreflang: l.code, href: localeUrl(l.code, stage) })),
    { hreflang: "x-default", href: localeUrl(DEFAULT_LOCALE, stage) },
  ];
}
