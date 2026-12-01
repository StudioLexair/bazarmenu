import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import type { Plugin } from 'vite';
import {
  STOCKDESK_DEVICE_BUILDS,
  STOCKDESK_RELEASE_TAG,
} from './src/data/stockdeskReleases';

function readJsonRecord(relPath: string): Record<string, unknown> {
  try {
    return JSON.parse(readFileSync(resolve(process.cwd(), relPath), 'utf-8')) as Record<string, unknown>;
  } catch {
    return {};
  }
}

function readJsonVersion(relPath: string): string {
  const raw = readJsonRecord(relPath);
  if (typeof raw.version === 'string' && raw.version.trim()) return raw.version.trim();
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
      const bazarSwPath = join(dir, 'bazar-sw.js');
      if (existsSync(bazarSwPath)) {
        writeFileSync(bazarSwPath, readFileSync(bazarSwPath, 'utf-8')
          .replace("'__BUILD_ID__'", JSON.stringify(buildId)));
      }

      stampJsonFile(join(dir, 'release-notes.json'), buildIds.app, buildId);
      stampJsonFile(join(dir, 'stockdesk/release-notes.json'), buildIds.sdWeb, buildId);
      stampJsonFile(join(dir, 'stockdesk/panel-release-notes.json'), buildIds.sdPanel, buildId);
      stampJsonFile(join(dir, 'stockdesk/app/release-notes.json'), buildIds.sdPos, buildId);

      // Sella __SD_POS_BUILD_ID__ dentro de dist/stockdesk/app/index.html (solo el literal entre comillas)
      const posHtmlPath = join(dir, 'stockdesk/app/index.html');
      if (existsSync(posHtmlPath)) {
        const rawPosHtml = readFileSync(posHtmlPath, 'utf-8');
        if (rawPosHtml.includes("'__SD_POS_BUILD_ID__'")) {
          writeFileSync(posHtmlPath, rawPosHtml.replaceAll("'__SD_POS_BUILD_ID__'", JSON.stringify(buildIds.sdPos)));
        }
      }

      // Emite el manifiesto central /versions.json unificando web, POS y lanzamientos nativos
      const studioFeed = readJsonRecord('public/release-notes.json');
      const sdWebFeed = readJsonRecord('public/stockdesk/release-notes.json');
      const sdPanelFeed = readJsonRecord('public/stockdesk/panel-release-notes.json');
      const sdPosFeed = readJsonRecord('public/stockdesk/app/release-notes.json');
      const winBuild = STOCKDESK_DEVICE_BUILDS.find((b) => b.id === 'windows');
      const andBuild = STOCKDESK_DEVICE_BUILDS.find((b) => b.id === 'android');
      const nativeVer = STOCKDESK_RELEASE_TAG.replace(/^v/i, '');

      const globalVersions = {
        schemaVersion: 1,
        generatedAt: new Date().toISOString(),
        swBuildId: buildId,
        releaseTag: STOCKDESK_RELEASE_TAG,
        channels: {
          studio: {
            ...studioFeed,
            buildId: buildIds.app,
            feedUrl: '/release-notes.json',
          },
          'stockdesk-web': {
            ...sdWebFeed,
            buildId: buildIds.sdWeb,
            feedUrl: '/stockdesk/release-notes.json',
          },
          'stockdesk-panel': {
            ...sdPanelFeed,
            buildId: buildIds.sdPanel,
            feedUrl: '/stockdesk/panel-release-notes.json',
          },
          'stockdesk-pos': {
            ...sdPosFeed,
            buildId: buildIds.sdPos,
            feedUrl: '/stockdesk/app/release-notes.json',
          },
          'stockdesk-windows': {
            version: nativeVer,
            title: `StockDesk para Windows v${nativeVer}`,
            description: winBuild?.subtitle || 'App oficial para Windows 10 y Windows 11 con paquete offline verificado.',
            downloadUrl: winBuild?.url || '/stockdesk/downloads/StockDesk-Setup-x64.exe',
            portableUrl: winBuild?.portableUrl || '/stockdesk/downloads/StockDesk-Windows-x64.zip',
            sha256: winBuild?.sha256,
            portableSha256: winBuild?.portableSha256,
            sizeLabel: winBuild?.sizeLabel,
            portableSizeLabel: winBuild?.portableSizeLabel,
            features: [
              'Motor visual WebView2 autónomo integrado dentro de StockDesk-Setup-x64.exe',
              'Compatibilidad limpia con Windows 10 y recuperación automática ante errores de arranque',
              'Instalador todo-en-uno y versión portátil ligera en un clic',
            ],
          },
          'stockdesk-android': {
            version: nativeVer,
            title: `StockDesk para Android v${nativeVer}`,
            description: andBuild?.subtitle || 'App oficial para teléfonos y tablets Android con trabajo sin conexión.',
            downloadUrl: andBuild?.url || '/stockdesk/downloads/StockDesk-arm64.apk',
            sha256: andBuild?.sha256,
            sizeLabel: andBuild?.sizeLabel,
            features: [
              'Paquete offline oficial verificado',
              'Sincronización bidireccional de ventas y catálogo',
              'Soporte de proxy integrado y exportación local',
            ],
          },
        },
      };
      writeFileSync(join(dir, 'versions.json'), JSON.stringify(globalVersions, null, 2) + '\n');
    },
  };
}

const APP_VERSION = readJsonVersion('public/release-notes.json');
const SD_WEB_VERSION = readJsonVersion('public/stockdesk/release-notes.json');
const SD_PANEL_VERSION = readJsonVersion('public/stockdesk/panel-release-notes.json');
const SD_POS_VERSION = readJsonVersion('public/stockdesk/app/release-notes.json');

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
    __SD_POS_VERSION__: JSON.stringify(SD_POS_VERSION),
    __SD_POS_BUILD_ID__: JSON.stringify(SD_POS_BUILD_ID),
  },
  // Solo afecta a `vite` / `vite preview` (revisión local). El build de producción no depende de esto.
  server: {
    host: '0.0.0.0',
    allowedHosts: true,
  },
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
