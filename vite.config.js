import { defineConfig } from 'vite';

// Relative base so the static output works from any folder (TapTap H5 package: game/index.html).
export default defineConfig({
  base: './',
  publicDir: 'public',
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: 'es2020',
    assetsDir: 'static',
    cssCodeSplit: false,
    sourcemap: false,
  },
  server: { host: true },
});
