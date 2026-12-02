import { defineConfig } from "vite";

// Relative base so the same build works on GitHub Pages
// (…/dogfight-den/) and on a raw preview such as githack
// (…/<sha>/preview/index.html).
export default defineConfig({
  base: "./",
  build: {
    outDir: "dist",
    emptyOutDir: true,
  },
});
