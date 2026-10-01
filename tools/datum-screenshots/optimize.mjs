// Turns capture.mjs's PNGs into the WebP sources the site imports
// (src/assets/screenshots/<locale>/<name>.webp). Astro then derives the
// responsive AVIF/WebP variants at build time. Run from the repo root's
// node_modules (sharp ships with Astro).
import { mkdirSync, readdirSync } from "node:fs";
import sharp from "sharp";

const SIZES = { desktop: 1920, phone: 780 };
const inDir = process.argv[2] ?? "tools/datum-screenshots/out";
const outDir = process.argv[3] ?? "src/assets/screenshots";

for (const locale of readdirSync(inDir)) {
  mkdirSync(`${outDir}/${locale}`, { recursive: true });
  for (const file of readdirSync(`${inDir}/${locale}`).filter((f) => f.endsWith(".png"))) {
    const width = SIZES[file.split("-")[0]];
    const out = `${outDir}/${locale}/${file.replace(/\.png$/, ".webp")}`;
    await sharp(`${inDir}/${locale}/${file}`).resize({ width }).webp({ quality: 82 }).toFile(out);
  }
  console.log(`optimized ${locale}`);
}
