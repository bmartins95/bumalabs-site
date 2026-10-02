// Turns capture.mjs's PNGs into the WebP sources the site imports
// (src/assets/screenshots/<locale>/<name>.webp). Astro then derives the
// responsive AVIF/WebP variants at build time. Run from the repo root's
// node_modules (sharp ships with Astro).
import { mkdirSync, readdirSync } from "node:fs";
import sharp from "sharp";

const SIZES = { desktop: 1920, phone: 780 };
// Desktop captures are padded on every side with Datum's page background
// (see DEVICES in capture.mjs): 1376×836 at 2x + 2×64px = 2880×1800, 16:10.
const DESKTOP_PADDING = 64;
const DATUM_BG = "#101013";
const inDir = process.argv[2] ?? "tools/datum-screenshots/out";
const outDir = process.argv[3] ?? "src/assets/screenshots";

for (const locale of readdirSync(inDir)) {
  mkdirSync(`${outDir}/${locale}`, { recursive: true });
  for (const file of readdirSync(`${inDir}/${locale}`).filter((f) => f.endsWith(".png"))) {
    const width = SIZES[file.split("-")[0]];
    const out = `${outDir}/${locale}/${file.replace(/\.png$/, ".webp")}`;
    let image = sharp(`${inDir}/${locale}/${file}`);
    if (file.startsWith("desktop")) {
      const pad = DESKTOP_PADDING;
      image = sharp(await image.extend({ top: pad, bottom: pad, left: pad, right: pad, background: DATUM_BG }).toBuffer());
    }
    await image.resize({ width }).webp({ quality: 82 }).toFile(out);
  }
  console.log(`optimized ${locale}`);
}
