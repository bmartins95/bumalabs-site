import type { APIRoute } from "astro";
import { DEFAULT_LOCALE } from "../i18n";
import { currentStage, localeUrl } from "../config/site";

// Served unchanged on both prod domains: the Sitemap line lets crawlers take
// the .com.br URL listed in the sitemap even though it lives on bumalabs.net.
export const GET: APIRoute = () => {
  const stage = currentStage();
  const body =
    stage === "prod"
      ? `User-agent: *\nAllow: /\n\nSitemap: ${localeUrl(DEFAULT_LOCALE, stage)}sitemap.xml\n`
      : "User-agent: *\nDisallow: /\n";
  return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
};
