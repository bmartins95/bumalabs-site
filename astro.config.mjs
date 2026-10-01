// @ts-check
import { defineConfig } from "astro/config";

// https://astro.build/config
export default defineConfig({
  // Pages are directories (/es/ → /es/index.html); the CloudFront router in
  // aws-infra resolves index.html and adds missing trailing slashes.
  trailingSlash: "always",
  build: {
    format: "directory",
    // The CSP allows only same-origin styles and scripts, so nothing may be
    // inlined into the HTML.
    inlineStylesheets: "never",
  },
  vite: {
    build: {
      assetsInlineLimit: 0,
    },
  },
});
