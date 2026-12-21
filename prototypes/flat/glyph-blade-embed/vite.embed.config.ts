import { defineConfig } from "vite";

// One script the portfolio can load: window.GlyphBlade.mount(host). three.js is bundled in.
export default defineConfig({
  build: {
    target: "es2020", outDir: "dist-embed", emptyOutDir: true,
    lib: { entry: "src/embed.ts", name: "GlyphBlade", formats: ["iife"], fileName: () => "glyph-blade.js" },
  },
});
