// Captures Datum screenshots for the site from the live Datum front end
// (https://datum.bumalabs.net), with a fictional signed-in account:
// - a fake Cognito session is put in localStorage (Amplify only checks the
//   token expiry client-side);
// - every backend and Cognito request is answered from fixtures.mjs, so no
//   request ever reaches Datum's real API or user pool;
// - any other host not in ALLOWED_HOSTS is blocked and logged.
//
// Usage: node capture.mjs [outDir] [siteLocale,...]   (default: all locales)
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
import { CONNECTIONS, EXCHANGES, EXCHANGE_RATES, HISTORY, OPS, PRICES, USER } from "./fixtures.mjs";

const APP = "https://datum.bumalabs.net";
const BACKEND_HOST = "276sra43p5y34uovm2txjjjwne0dtlum.lambda-url.us-east-1.on.aws";
const COGNITO_HOST = "cognito-idp.us-east-1.amazonaws.com";
const USER_POOL_ID = "us-east-1_aOOuXNltc";
const CLIENT_ID = "10vmsqvlh21agbsah0289uapvg";
const ALLOWED_HOSTS = new Set([
  "datum.bumalabs.net",
  "coin-images.coingecko.com",
  "fonts.googleapis.com",
  "fonts.gstatic.com",
  "cdn.jsdelivr.net",
]);

// Site locale → Datum locale and display currency.
const LOCALES = {
  en: ["en-US", "USD"],
  "pt-BR": ["pt-BR", "BRL"],
  es: ["es-ES", "USD"],
  fr: ["fr-FR", "USD"],
  de: ["de-DE", "USD"],
  ru: ["ru-RU", "USD"],
  "zh-CN": ["zh-CN", "USD"],
  ja: ["ja-JP", "USD"],
  hi: ["hi-IN", "USD"],
  ar: ["ar-SA", "USD"],
};

// Bottom gap left under a trimmed card, in CSS px.
const TRIM_GAP = 32;

// Page tweaks that only shape the picture (nothing is sent anywhere): long
// lists are trimmed so each card ends inside the frame instead of being cut.
const PREPARE = {
  profit: (gap) => {
    const section = document.querySelector(".section.active");
    const list = section.querySelector(".assets-list-rows");
    const card = [...section.children].find((child) => child.contains(list));
    while (card.nextElementSibling) card.nextElementSibling.remove();
    const rows = () => list.querySelectorAll(".assets-list-row--body");
    while (card.getBoundingClientRect().bottom > innerHeight - gap && rows().length > 1) rows()[rows().length - 1].remove();
  },
  history: (gap) => {
    const table = document.querySelector("tr.history-row").closest("table");
    const card = table.parentElement;
    const rows = () => table.querySelectorAll("tbody tr");
    while (card.getBoundingClientRect().bottom > innerHeight - gap && rows().length > 1) rows()[rows().length - 1].remove();
    // Never end on a date heading or an expanded detail row.
    while (rows().length > 1 && !rows()[rows().length - 1].classList.contains("history-row")) rows()[rows().length - 1].remove();
  },
};

// A phone status bar on top and a home-indicator strip under the tab bar, so
// the app doesn't touch the top and bottom edges of the phone frame.
const PHONE_CHROME_CSS = `
  body { padding-top: 44px !important; padding-bottom: 22px !important; }
  nav.tabbar { bottom: 22px !important; }
  #shot-status, #shot-home { position: fixed; left: 0; right: 0; z-index: 2147483647; direction: ltr; }
  #shot-status { top: 0; height: 44px; display: flex; align-items: center; justify-content: space-between;
    padding: 0 26px 0 32px; background: #101013; color: #f4f4f5; font: 600 15px/1 -apple-system, "Inter", system-ui, sans-serif; }
  #shot-status svg { display: block; }
  #shot-status .icons { display: flex; gap: 6px; align-items: center; }
  #shot-home { bottom: 0; height: 22px; background: #17171a; display: flex; align-items: center; justify-content: center; }
  #shot-home::after { content: ""; width: 134px; height: 5px; border-radius: 3px; background: #f4f4f5; }
`;
const PHONE_STATUS_HTML = `<span>9:41</span><span class="icons">
  <svg width="17" height="11" viewBox="0 0 17 11"><rect x="0" y="7" width="3" height="4" rx="1" fill="#f4f4f5"/><rect x="4.5" y="5" width="3" height="6" rx="1" fill="#f4f4f5"/><rect x="9" y="2.5" width="3" height="8.5" rx="1" fill="#f4f4f5"/><rect x="13.5" y="0" width="3" height="11" rx="1" fill="#f4f4f5"/></svg>
  <svg width="15" height="11" viewBox="0 0 15 11"><path d="M7.5 2.2c2.1 0 4 .8 5.4 2.1l1.1-1.1A9.2 9.2 0 0 0 7.5.6 9.2 9.2 0 0 0 1 3.2l1.1 1.1a7.6 7.6 0 0 1 5.4-2.1Zm0 3.2c1.2 0 2.3.4 3.2 1.2l1.1-1.1a6.3 6.3 0 0 0-8.6 0l1.1 1.1c.9-.8 2-1.2 3.2-1.2Zm0 3.1c.4 0 .7.1 1 .4L7.5 10 6.5 8.9c.3-.3.6-.4 1-.4Z" fill="#f4f4f5"/></svg>
  <svg width="25" height="12" viewBox="0 0 25 12"><rect x=".5" y=".5" width="21" height="11" rx="3" fill="none" stroke="#f4f4f5" opacity=".4"/><rect x="2" y="2" width="16" height="8" rx="1.6" fill="#f4f4f5"/><path d="M23 4v4c.8-.3 1.3-1 1.3-2s-.5-1.7-1.3-2Z" fill="#f4f4f5" opacity=".4"/></svg>
</span>`;

const SHOTS = [
  { name: "desktop-wallet", path: "/wallet", device: "desktop" },
  // Profit opens on its "over time" chart, the second tab.
  { name: "desktop-profit", path: "/profit", device: "desktop", click: ".chart-switcher .chart-btn:nth-child(2)", prepare: "profit" },
  { name: "desktop-history", path: "/history", device: "desktop", prepare: "history" },
  { name: "phone-wallet", path: "/wallet", device: "phone" },
  { name: "phone-connections", path: "/connections", device: "phone" },
];

const DEVICES = {
  // Desktop: 1376×836, which optimize.mjs pads by 32px on every side into a
  // 1440×900 (16:10) image, so the app doesn't touch the browser frame.
  // Phone: 9:19.5, the slot the site reserves for it.
  desktop: { viewport: { width: 1376, height: 836 }, deviceScaleFactor: 2 },
  phone: { viewport: { width: 390, height: 845 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
};

const outDir = process.argv[2] ?? "out";
const only = process.argv[3]?.split(",");

function b64url(value) {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

function fakeJwt(claims) {
  return `${b64url({ alg: "RS256", kid: "fake" })}.${b64url(claims)}.c2lnbmF0dXJl`;
}

function sessionStorageEntries() {
  const now = Math.floor(Date.now() / 1000);
  const sub = "00000000-0000-4000-8000-000000000000";
  const common = { sub, iss: `https://${COGNITO_HOST}/${USER_POOL_ID}`, iat: now, auth_time: now, exp: now + 24 * 3600 };
  const prefix = `CognitoIdentityServiceProvider.${CLIENT_ID}`;
  return {
    [`${prefix}.LastAuthUser`]: sub,
    [`${prefix}.${sub}.accessToken`]: fakeJwt({ ...common, client_id: CLIENT_ID, token_use: "access", scope: "openid email", username: sub }),
    [`${prefix}.${sub}.idToken`]: fakeJwt({ ...common, aud: CLIENT_ID, token_use: "id", email: USER.email, email_verified: true, name: USER.name, "cognito:username": sub }),
    [`${prefix}.${sub}.refreshToken`]: "fake-refresh-token",
    [`${prefix}.${sub}.clockDrift`]: "0",
    [`${prefix}.${sub}.signInDetails`]: JSON.stringify({ loginId: USER.email, authFlowType: "USER_SRP_AUTH" }),
  };
}

function backendResponse(url, method) {
  const path = url.pathname.replace(/^\/+/, "/");
  if (method !== "GET" && method !== "HEAD") return [204, null];
  if (path === "/api/ops") return [200, OPS];
  if (path === "/api/op-closures") return [200, []];
  if (path === "/api/exit-prices") return [200, {}];
  if (path === "/api/prices") {
    const ids = (url.searchParams.get("ids") ?? "").split(",");
    return [200, Object.fromEntries(ids.filter((id) => PRICES[id]).map((id) => [id, PRICES[id]]))];
  }
  if (path === "/api/prices/history") {
    const ids = (url.searchParams.get("ids") ?? "").split(",");
    const from = url.searchParams.get("from") ?? "0000";
    const to = url.searchParams.get("to") ?? "9999";
    return [
      200,
      Object.fromEntries(
        ids
          .filter((id) => HISTORY[id])
          .map((id) => [id, Object.fromEntries(Object.entries(HISTORY[id]).filter(([d]) => d >= from && d <= to))])
      ),
    ];
  }
  if (path === "/api/exchange-rates") return [200, EXCHANGE_RATES];
  if (path === "/api/platforms/exchanges") return [200, EXCHANGES];
  if (path === "/api/connections") return [200, CONNECTIONS];
  if (path === "/api/coins/search") return [200, []];
  if (path === "/health/db") return [200, { ok: true }];
  return null;
}

const unknown = new Set();

async function capture(browser, siteLocale) {
  const [datumLocale, currency] = LOCALES[siteLocale];
  mkdirSync(`${outDir}/${siteLocale}`, { recursive: true });

  for (const shot of SHOTS) {
    const context = await browser.newContext({ ...DEVICES[shot.device], locale: datumLocale, colorScheme: "dark" });
    const storage = {
      ...sessionStorageEntries(),
      "crypto-assist:locale": datumLocale,
      "crypto-assist:currency": currency,
      "crypto-assist:exchange-rates": JSON.stringify(EXCHANGE_RATES.rates),
      profit_timeframe: "1y",
    };
    await context.addInitScript((entries) => {
      for (const [k, v] of Object.entries(entries)) localStorage.setItem(k, v);
    }, storage);

    await context.route("**/*", async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      if (url.host === BACKEND_HOST) {
        if (request.method() === "OPTIONS") {
          return route.fulfill({ status: 204, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" } });
        }
        const response = backendResponse(url, request.method());
        if (!response) unknown.add(`${request.method()} ${url.pathname}${url.search}`);
        const [status, body] = response ?? [200, []];
        return route.fulfill({
          status,
          contentType: "application/json",
          headers: { "access-control-allow-origin": "*" },
          body: body === null ? "" : JSON.stringify(body),
        });
      }
      if (url.host === COGNITO_HOST) {
        const target = request.headers()["x-amz-target"] ?? "";
        if (target.endsWith(".GetUser")) {
          return route.fulfill({
            status: 200,
            contentType: "application/x-amz-json-1.1",
            headers: { "access-control-allow-origin": "*" },
            body: JSON.stringify({
              Username: "demo",
              UserAttributes: [
                { Name: "email", Value: USER.email },
                { Name: "name", Value: USER.name },
              ],
            }),
          });
        }
        unknown.add(`cognito ${target}`);
        return route.abort();
      }
      if (ALLOWED_HOSTS.has(url.host)) return route.continue();
      unknown.add(`blocked ${url.host}`);
      return route.abort();
    });

    const page = await context.newPage();
    await page.goto(APP + shot.path, { waitUntil: "networkidle" });
    await page.evaluate(() => document.fonts.ready);
    if (shot.click) await page.click(shot.click);
    await page.waitForTimeout(800);
    if (shot.prepare) await page.evaluate(PREPARE[shot.prepare], TRIM_GAP);
    if (shot.device === "phone") {
      await page.addStyleTag({ content: PHONE_CHROME_CSS });
      await page.evaluate((html) => {
        const status = Object.assign(document.createElement("div"), { id: "shot-status", innerHTML: html });
        const home = Object.assign(document.createElement("div"), { id: "shot-home" });
        document.body.append(status, home);
      }, PHONE_STATUS_HTML);
    }
    await page.waitForTimeout(200);
    if (!page.url().endsWith(shot.path)) throw new Error(`${siteLocale} ${shot.name}: ended on ${page.url()}`);
    await page.screenshot({ path: `${outDir}/${siteLocale}/${shot.name}.png` });
    await context.close();
  }
}

const browser = await chromium.launch();
for (const siteLocale of only ?? Object.keys(LOCALES)) {
  await capture(browser, siteLocale);
  console.log(`captured ${siteLocale}`);
}
await browser.close();
if (unknown.size) console.log("unhandled:\n  " + [...unknown].join("\n  "));
