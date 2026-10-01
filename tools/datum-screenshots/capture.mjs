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

const SHOTS = [
  { name: "desktop-wallet", path: "/wallet", device: "desktop" },
  // Profit opens on its "over time" chart, the second tab.
  { name: "desktop-profit", path: "/profit", device: "desktop", click: ".chart-switcher .chart-btn:nth-child(2)" },
  { name: "desktop-history", path: "/history", device: "desktop" },
  { name: "phone-wallet", path: "/wallet", device: "phone" },
  { name: "phone-connections", path: "/connections", device: "phone" },
];

const DEVICES = {
  // 16:10 and 9:19.5, the slots the site reserves for them.
  desktop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 },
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
