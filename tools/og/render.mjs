// Renders tools/og/og.html to public/og.png (1200×630), the social preview.
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const html = new URL("./og.html", import.meta.url);
const out = fileURLToPath(new URL("../../public/og.png", import.meta.url));

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.goto(html.href, { waitUntil: "networkidle" });
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: out });
await browser.close();
console.log(`wrote ${out}`);
