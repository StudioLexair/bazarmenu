// Cambia el dominio oficial en los archivos que lo contienen (canónicos, Open Graph, sitemap, robots, security.txt, constante BRAND.siteUrl).
// Uso (cuando el dominio ya apunte a Vercel):
//   SITE_URL=https://studiolexair.ddns.net node scripts/set-site-url.mjs && npm run build
// Sin SITE_URL no cambia nada. El dominio actual es https://studiolexair-web.vercel.app
import { readFileSync, writeFileSync } from 'node:fs';

const CURRENT = 'https://studiolexair-web.vercel.app';
const next = (process.env.SITE_URL || '').replace(/\/$/, '');

if (!next) {
  console.log('SITE_URL no definido: no se cambia el dominio.');
  process.exit(0);
}
if (!/^https:\/\/[a-z0-9.-]+$/i.test(next)) {
  console.error(`SITE_URL no válido: ${next}`);
  process.exit(1);
}

const files = ['index.html', 'public/sitemap.xml', 'public/robots.txt', 'public/.well-known/security.txt', 'src/content.ts'];
for (const file of files) {
  const before = readFileSync(file, 'utf8');
  const after = before.split(CURRENT).join(next);
  if (after !== before) {
    writeFileSync(file, after);
    console.log(`actualizado: ${file}`);
  }
}
console.log(`Dominio: ${next}`);
