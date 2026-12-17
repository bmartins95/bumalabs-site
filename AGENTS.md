# bumalabs-site

The Buma Labs company site: a static, one-page site in 10 languages, built with Astro and served by S3 + CloudFront from the shared `aws-infra` platform. The design handoff (spec, copy, assets) is the source of truth for look and behaviour.

## Layout

```
src/
  i18n/strings.json     # all copy, 10 locales (from the design handoff)
  i18n/index.ts         # locales, slugs, per-locale script (typography)
  config/site.ts        # per-stage origins, locale URLs, hreflang alternates
  layouts/Base.astro    # <html lang/dir/data-script>, fonts, meta, hreflang
  components/           # Home, Header, LanguageSelect, Mark, Icon, …
  pages/<slug>/index.astro  # one page per locale (en at /, others /<slug>/)
  styles/tokens.css     # "Calçadão" palette, light/dark via prefers-color-scheme
  styles/base.css       # per-script typography, shared classes
infra/<stage>.yaml      # pushed to aws-infra by the pipeline (dev, prod)
scripts/ci-*.sh         # called by aws-shared-pipeline's deploy-stage.yml
```

## Locales and URLs

- `en` lives at `/`, every other locale at `/<code lowercased>/` (`/pt-br/`, `/zh-cn/`, …).
- In prod, Portuguese is served at the root of `bumalabs.com.br` (aws-infra `web.hostPrefixes` maps that host to `/pt-br`; `bumalabs.net/pt-br/` 301s there). `ORIGINS` in `src/config/site.ts` must mirror `hostPrefixes` in `infra/prod.yaml` — a test checks it.
- Each locale has its own page file so that page only loads its own fonts: the Noto CJK CSS alone is ~100 KB. Adding a locale = strings in `strings.json` + a page file (tests check both).
- Language choice and first-visit detection live in `public/lang.js` (plain JS, loaded blocking at the end of `<head>`, reads the hreflang links). On `/` (English) a visitor who never chose goes to the best match for `navigator.languages`; a choice made in either language select is saved in `localStorage["bumalabs.lang"]` and carried across domains as `?lang=<code>`. Tested in `src/i18n/lang.test.ts`.
- `robots.txt` and `sitemap.xml` are generated per stage (`src/pages/*.ts`); only prod allows crawling.
- Feature names in `strings.json` (`f[*][0]`) must match Datum's own navigation labels (`crypto-assist/shared/src/i18n/locales/*.ts`, `nav_*`).
- Arabic is `dir="rtl"`: use logical properties only (`margin-inline-*`, `inset-inline-*`, `padding-inline-*`), never left/right. Add `flip-rtl` to directional icons and `ltr` to emails, URLs and wordmarks.

## CSP: nothing inline

CloudFront serves `default-src 'self'` with no `unsafe-inline` (see `csp` in `infra/*.yaml`). So: no `<style>`/`<script>` inlined into HTML (Astro is configured not to), no `style="…"` attributes, no `define:vars`, no external fonts or CDNs — fonts are self-hosted via Fontsource, icons are inlined SVG (`Icon.astro`). Check after a build: `grep -rE '<style|style="|<script>' dist --include=*.html` must print nothing.

## Commands

```bash
npm test                 # vitest: i18n completeness, URLs, infra/site consistency
npm run build            # astro check + astro build (SITE_STAGE=local|dev|prod, default local)
npm run dev              # local dev server
```

**Windows with Smart App Control on:** native binaries installed by npm (Astro's markdown parser, `sst.exe`, …) are blocked, so `astro build`/`astro dev` fail locally with `ERR_DLOPEN_FAILED`. Vitest still works. Build in a Linux container instead (Linux `node_modules` kept in a named volume):

```powershell
docker run --rm -v "${PWD}:/app" -v bumalabs_site_nm:/app/node_modules -w /app -e SITE_STAGE=dev node:22 sh -c "npm ci && npm run build"
```

## Deploying

Same model as Datum, without stg:

- PR to `develop` → `pr.yml` runs the `Test` check (required).
- Merge to `develop` → `deploy-dev.yml`, only while the repo variable `DEV_ENABLED` is `true` (off since 2026-12-17, when the dev stage was torn down; set it to `true` and push to `develop` to rebuild dev): test → register `infra/dev.yaml` with aws-infra → build and upload → https://dev.bumalabs.com.br (HTTP Basic Auth, credentials in SSM `/bumalabs-site/dev/BasicAuthUsername` + `BasicAuthPassword`).
- Actions → **Promote to prod** → moves `master` to `develop` → `deploy-prod.yml`.
- Actions → **Rollback prod** → moves `master` to an earlier sha.

Never push directly to `develop` or `master`; always go through a PR.

Repo secrets: `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `INFRA_GITHUB_TOKEN` (PAT, contents + actions write on `aws-infra`), `PROMOTE_TOKEN` (owner PAT, contents write here).

`bumalabs.net` DNS stays on Cloudflare (its Email Routing handles contact@bumalabs.net): the first prod deploy waits for the ACM validation CNAMEs to be added there by hand, then the apex and `www` are CNAMEd to CloudFront — **DNS only (grey cloud)**. Steps in aws-infra's `AGENTS.md`.

## Commits

Short single-line messages (`feat: …`, `fix: …`), one commit per concern, no trailers.

## Datum screenshots and the social image

Both are generated, not hand-made, so they can be redone when Datum's UI changes.

- `tools/datum-screenshots/capture.mjs` opens the live Datum front end (https://datum.bumalabs.net) with a **fictional** account: a fake Cognito session in `localStorage`, and every backend/Cognito request answered from `fixtures.mjs` — nothing reaches Datum's real API or user pool, and any other host is blocked. It captures 3 desktop (1376×836 @2x) and 2 phone (390×845 @3x) screens in all 10 locales (BRL for pt-BR, USD elsewhere). Long lists (Profit's asset list, the History table) are trimmed so every card ends inside the picture, and phone shots get a status bar and a home indicator so the app doesn't touch the frame.
- `tools/datum-screenshots/optimize.mjs` pads desktop shots by 32px of Datum's page background (→ 1440×900, 16:10) and turns everything into the WebP sources in `src/assets/screenshots/<locale>/`; `DatumCard.astro` picks the page's locale and Astro emits AVIF/WebP variants at build time.
- `tools/og/og.html` → `public/og.png` (1200×630, language-neutral) via `tools/og/render.mjs`.

```bash
# Playwright's image has the browsers; its node_modules live in a named volume.
docker run --rm -v "${PWD}/tools/datum-screenshots:/work" -v bumalabs_pw_nm:/work/node_modules -w /work mcr.microsoft.com/playwright:v1.63.0-noble \
  sh -c "test -d node_modules/playwright || npm i --no-save playwright@1.63.0; node capture.mjs out"
docker run --rm -v "${PWD}:/app" -v bumalabs_site_nm:/app/node_modules -w /app node:22 node tools/datum-screenshots/optimize.mjs
```

If Datum's backend URL or Cognito client changes, update the constants at the top of `capture.mjs` (`/datum/prod/*` in SSM).
