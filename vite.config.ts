import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import type { Plugin } from 'vite';

function readAppVersion(): string {
  try {
    const raw = JSON.parse(readFileSync(resolve(process.cwd(), 'public/release-notes.json'), 'utf-8')) as { version?: string };
    if (typeof raw.version === 'string' && raw.version.trim()) return raw.version.trim();
  } catch {
    /* respaldo si falta release-notes.json */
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

function computeAppBuildId(root: string): string {
  try {
    const hash = createHash('sha1');
    const releaseFile = resolve(root, 'public/release-notes.json');
    if (existsSync(releaseFile)) hash.update(readFileSync(releaseFile));
    for (const sub of ['src', 'public/stockdesk/app']) {
      for (const file of collectFiles(resolve(root, sub))) {
        hash.update(relative(root, file).split(sep).join('/'));
        hash.update(readFileSync(file));
      }
    }
    return hash.digest('hex').slice(0, 10);
  } catch {
    return 'local';
  }
}

// Tras el build, escribe en dist/sw.js la lista de archivos a precargar y un identificador
// de compilación (cambia en cada despliegue, así la caché antigua se elimina sola) y sella dist/release-notes.json.
function serviceWorkerPrecache(appBuildId: string): Plugin {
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

      const releaseNotesPath = join(dir, 'release-notes.json');
      if (existsSync(releaseNotesPath)) {
        try {
          const raw = JSON.parse(readFileSync(releaseNotesPath, 'utf-8')) as Record<string, unknown>;
          raw.buildId = appBuildId;
          raw.swBuildId = buildId;
          writeFileSync(releaseNotesPath, JSON.stringify(raw, null, 2) + '\n');
        } catch {
          /* ignora si release-notes.json no es JSON válido */
        }
      }
    },
  };
}

const APP_VERSION = readAppVersion();
const APP_BUILD_ID = computeAppBuildId(process.cwd());

export default defineConfig({
  plugins: [react(), serviceWorkerPrecache(APP_BUILD_ID)],
  define: {
    __APP_VERSION__: JSON.stringify(APP_VERSION),
    __APP_BUILD_ID__: JSON.stringify(APP_BUILD_ID),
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
