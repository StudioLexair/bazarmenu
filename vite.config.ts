import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import type { Plugin } from 'vite';

function readJsonVersion(relPath: string): string {
  try {
    const raw = JSON.parse(readFileSync(resolve(process.cwd(), relPath), 'utf-8')) as { version?: string };
    if (typeof raw.version === 'string' && raw.version.trim()) return raw.version.trim();
  } catch {
    /* respaldo si falta archivo */
  }
  return 'dev';
}

function collectFiles(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .sort()
    .flatMap((name) => {
      const full = join(dir, name);
      return statSync(full).isDirectory() ? collectFiles(full) : [full];
    });
}

function computeHashForPaths(root: string, relPaths: string[]): string {
  try {
    const hash = createHash('sha1');
    for (const rel of relPaths) {
      const target = resolve(root, rel);
      if (!existsSync(target)) continue;
      if (statSync(target).isDirectory()) {
        for (const file of collectFiles(target)) {
          hash.update(relative(root, file).split(sep).join('/'));
          hash.update(readFileSync(file));
        }
      } else {
        hash.update(rel);
        hash.update(readFileSync(target));
      }
    }
    return hash.digest('hex').slice(0, 10);
  } catch {
    return 'local';
  }
}

function stampJsonFile(filePath: string, buildId: string, swBuildId: string) {
  if (!existsSync(filePath)) return;
  try {
    const raw = JSON.parse(readFileSync(filePath, 'utf-8')) as Record<string, unknown>;
    raw.buildId = buildId;
    raw.swBuildId = swBuildId;
    writeFileSync(filePath, JSON.stringify(raw, null, 2) + '\n');
  } catch {
    /* ignora si no es JSON válido */
  }
}

// Tras el build, escribe en dist/sw.js la lista de archivos a precargar y un identificador
// de compilación, y sella cada canal de actualización independiente (Studio Lexair, StockDesk Web, StockDesk Panel y POS).
function serviceWorkerPrecache(buildIds: {
  app: string;
  sdWeb: string;
  sdPanel: string;
  sdPos: string;
}): Plugin {
  let root = process.cwd();
  let outDir = 'dist';
  return {
    name: 'lexair-service-worker-precache',
    apply: 'build',
    configResolved(config) {
      root = config.root;
      outDir = config.build.outDir;
    },
    closeBundle() {
      const dir = resolve(root, outDir);
      const walk = (d: string): string[] =>
        readdirSync(d).flatMap((name) => {
          const full = join(d, name);
          return statSync(full).isDirectory() ? walk(full) : [full];
        });
      const files = walk(dir).map((f) => '/' + relative(dir, f).split(sep).join('/'));
      const precache = files
        .filter((f) => f !== '/sw.js')
        .filter((f) => !/^\/assets\/AdminPage-/.test(f))
        .filter(
          (f) =>
            f === '/index.html' ||
            f === '/manifest.webmanifest' ||
            f === '/stockdesk/platform.webmanifest' ||
            f.startsWith('/assets/') ||
            f.startsWith('/icons/') ||
            (f.startsWith('/brand/') && f.endsWith('.webp')),
        )
        .sort();
      const posPrecache = files
        .filter((f) => f.startsWith('/stockdesk/app/') || f.startsWith('/stockdesk/assets/'))
        .sort();
      const hash = createHash('sha1');
      for (const f of [...precache, ...posPrecache]) hash.update(f + statSync(join(dir, f)).size);
      const buildId = hash.digest('hex').slice(0, 12);
      const swPath = join(dir, 'sw.js');
      const source = readFileSync(swPath, 'utf-8');
      const out = source
        .replace("'__BUILD_ID__'", JSON.stringify(buildId))
        .replace(/const PRECACHE = \/\*__PRECACHE__\*\/ \[\];/, `const PRECACHE = ${JSON.stringify(['/', ...precache])};`)
        .replace(/const POS_PRECACHE = \/\*__POS_PRECACHE__\*\/ \[\];/, `const POS_PRECACHE = ${JSON.stringify(['/stockdesk/app/', ...posPrecache])};`);
      if (!out.includes(buildId) || out === source) throw new Error('No se pudo preparar sw.js');
      writeFileSync(swPath, out);

      stampJsonFile(join(dir, 'release-notes.json'), buildIds.app, buildId);
      stampJsonFile(join(dir, 'stockdesk/release-notes.json'), buildIds.sdWeb, buildId);
      stampJsonFile(join(dir, 'stockdesk/panel-release-notes.json'), buildIds.sdPanel, buildId);
      stampJsonFile(join(dir, 'stockdesk/app/release-notes.json'), buildIds.sdPos, buildId);
    },
  };
}

const APP_VERSION = readJsonVersion('public/release-notes.json');
const SD_WEB_VERSION = readJsonVersion('public/stockdesk/release-notes.json');
const SD_PANEL_VERSION = readJsonVersion('public/stockdesk/panel-release-notes.json');

const APP_BUILD_ID = computeHashForPaths(process.cwd(), [
  'public/release-notes.json',
  'src/App.tsx',
  'src/Pages.tsx',
  'src/components/Layout.tsx',
  'src/components/PwaStatus.tsx',
  'src/components/PageLoader.tsx',
  'src/pwa.ts',
  'src/styles.css',
]);
const SD_WEB_BUILD_ID = computeHashForPaths(process.cwd(), [
  'public/stockdesk/release-notes.json',
  'src/components/StockDeskPage.tsx',
  'src/data/stockdeskReleases.ts',
  'src/lib/stockdeskCatalog.ts',
  'src/components/PwaStatus.tsx',
  'src/components/PageLoader.tsx',
  'src/pwa.ts',
  'src/styles.css',
]);
const SD_PANEL_BUILD_ID = computeHashForPaths(process.cwd(), [
  'public/stockdesk/panel-release-notes.json',
  'src/components/StockDeskAdminDashboard.tsx',
  'src/lib/stockdesk.ts',
  'src/components/PwaStatus.tsx',
  'src/components/PageLoader.tsx',
  'src/pwa.ts',
  'src/styles.css',
]);
const SD_POS_BUILD_ID = computeHashForPaths(process.cwd(), [
  'public/stockdesk/app',
]);

export default defineConfig({
  plugins: [
    react(),
    serviceWorkerPrecache({
      app: APP_BUILD_ID,
      sdWeb: SD_WEB_BUILD_ID,
      sdPanel: SD_PANEL_BUILD_ID,
      sdPos: SD_POS_BUILD_ID,
    }),
  ],
  define: {
    __APP_VERSION__: JSON.stringify(APP_VERSION),
    __APP_BUILD_ID__: JSON.stringify(APP_BUILD_ID),
    __SD_WEB_VERSION__: JSON.stringify(SD_WEB_VERSION),
    __SD_WEB_BUILD_ID__: JSON.stringify(SD_WEB_BUILD_ID),
    __SD_PANEL_VERSION__: JSON.stringify(SD_PANEL_VERSION),
    __SD_PANEL_BUILD_ID__: JSON.stringify(SD_PANEL_BUILD_ID),
  },
  // Solo afecta a `vite preview` (revisión local). El build de producción no depende de esto.
  preview: {
    host: '0.0.0.0',
    allowedHosts: true,
  },
  esbuild: {
    legalComments: 'none',
    drop: ['debugger'],
  },
  build: {
    target: 'es2020',
    sourcemap: false,
    cssCodeSplit: true,
    rollupOptions: {
      output: {
        manualChunks: {
          react: ['react', 'react-dom', 'react-router-dom'],
          supabase: ['@supabase/supabase-js'],
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    globals: false,
  },
});
