/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'path'
import { homePage, writtenPages } from './pages/plugin'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    // the written pages (/work/, /notes/): static HTML built from content/, beside the world's own bundle
    writtenPages(),
    // the home page (/): the flat one-page portfolio in prototypes/flat; the React app below is the 3D world at /world/
    homePage(),
  ],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  server: {
    proxy: {
      "/api": "http://localhost:3001",
    },
  },
  build: {
    // vendor-three (~755 kB minified, 195 kB gzip) is lazy-loaded with the 3D world, not part of the page shell
    chunkSizeWarningLimit: 800,
    rollupOptions: {
      // the only page Vite bundles is the world; / comes from homePage() and /work/, /notes/ from writtenPages()
      input: { world: path.resolve(__dirname, 'world/index.html') },
      output: {
        // function form: the object form only names entry modules, so react/jsx-runtime, react-dom/client,
        // scheduler and zustand ended up in vendor-r3f. The 3D world is lazy-loaded (WorldCanvas), so vendor-three
        // and vendor-r3f load with it, not with the page shell. Rollup's shared helpers (CommonJS interop, Vite's
        // preload helper) go with React: left alone they land in vendor-r3f and drag it into the initial load.
        manualChunks(id) {
          if (id.includes('commonjsHelpers') || id.includes('vite/preload-helper')) return 'vendor-react'
          if (!id.includes('node_modules')) return undefined
          if (/[\\/]node_modules[\\/](react|react-dom|scheduler|zustand|use-sync-external-store)[\\/]/.test(id)) return 'vendor-react'
          if (/[\\/]node_modules[\\/]three[\\/]/.test(id)) return 'vendor-three'
          if (/[\\/]node_modules[\\/](@react-three[\\/]|react-reconciler|troika-|webgl-sdf-generator|bidi-js|its-fine|suspend-react|react-use-measure)/.test(id)) return 'vendor-r3f'
          return undefined
        },
      },
    },
  },
  test: {
    include: ["src/**/*.test.ts", "pages/**/*.test.ts", "packages/**/*.test.js", "server/**/*.test.js", "worker/**/*.test.js"],
    environment: "node",
  },
})
