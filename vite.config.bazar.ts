import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const deployment = JSON.parse(readFileSync(resolve('bazar-app/wrangler.jsonc'),'utf8'));
if (!deployment.vars?.CORE_URL || !deployment.vars?.CORE_PUBLIC_KEY) throw new Error('Configura la infraestructura oficial antes de compilar Bazar.');
// Isolated E2E only: a throwaway local Supabase stack. Refuses anything that is not localhost, so this switch can
// never point a published build at another backend.
const e2eUrl = process.env.BAZAR_E2E_LOCAL_CORE_URL ?? '';
if (e2eUrl && !/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(e2eUrl)) throw new Error('BAZAR_E2E_LOCAL_CORE_URL solo admite un stack local.');
const coreUrl: string = e2eUrl || deployment.vars.CORE_URL;
const coreKey: string = (e2eUrl && process.env.BAZAR_E2E_LOCAL_CORE_KEY) || deployment.vars.CORE_PUBLIC_KEY;
const outDir = e2eUrl ? '../dist-e2e-local' : '../dist-bazar';
export default defineConfig({
  define: {
    'import.meta.env.VITE_BAZAR_OFFICIAL': JSON.stringify('1'),
    'import.meta.env.VITE_BAZAR_PRIMARY_URL': JSON.stringify(process.env.BAZAR_PRIMARY_URL || 'https://bazarmenu.pages.dev'),
    'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(coreUrl),
    'import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY': JSON.stringify(coreKey),
  },
  root: 'bazar-app', publicDir: false, plugins: [react(), {
    name: 'bazar-owned-public-assets',
    closeBundle() {
      const dest = resolve(outDir.replace('../', '')); mkdirSync(dest, { recursive: true });
      // No Studio app, StockDesk, trackers or unrelated service workers in this artifact.
      mkdirSync(resolve(dest,'brand'),{recursive:true});
      // Explicit files, never an entire shared asset directory.
      for (const name of ['logo-bazar-192.png','logo-bazar-512.png','logo-bazar-square-256.webp']) cpSync(resolve('public/brand',name),resolve(dest,'brand',name));
      cpSync(resolve('public/bazar.webmanifest'),resolve(dest,'bazar.webmanifest'));
      cpSync(resolve('public/release-notes.json'),resolve(dest,'release-notes.json'));
      const manifest = JSON.parse(readFileSync(resolve(dest,'bazar.webmanifest'),'utf8'));
      manifest.name='Bazar Menu Oficial'; manifest.start_url='/'; manifest.scope='/';
      writeFileSync(resolve(dest,'bazar.webmanifest'),JSON.stringify(manifest));
      writeFileSync(resolve(dest,'_redirects'),'/* /index.html 200\n');
      writeFileSync(resolve(dest,'_headers'),'/assets/*\n  Cache-Control: public, max-age=31536000, immutable\n/index.html\n  Cache-Control: no-cache\n');
    },
  }],
  build: { outDir, emptyOutDir: true, rollupOptions: { output: { manualChunks: { react:['react','react-dom','react-router-dom'],supabase:['@supabase/supabase-js'] } } } },
});
