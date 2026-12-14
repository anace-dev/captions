import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';

/** Dev server for store screenshots only (demo data + fake chrome API). Not part of the extension build. */
export default defineConfig({
  plugins: [preact()],
  server: { port: 5199, strictPort: true },
});
