import type { APIRoute } from "astro";
import { LOCALES } from "../i18n";
import { alternateUrls, localeUrl } from "../config/site";

// One <url> per locale home, each listing every language version.
export const GET: APIRoute = () => {
  const alternates = alternateUrls()
    .map(({ hreflang, href }) => `    <xhtml:link rel="alternate" hreflang="${hreflang}" href="${href}"/>`)
    .join("\n");
  const urls = LOCALES.map((locale) => `  <url>\n    <loc>${localeUrl(locale.code)}</loc>\n${alternates}\n  </url>`).join("\n");
  const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${urls}
</urlset>
`;
  return new Response(body, { headers: { "Content-Type": "application/xml; charset=utf-8" } });
};
