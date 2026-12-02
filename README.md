# Bazarmenu

[![Pruebas](https://github.com/StudioLexair/bazarmenu/actions/workflows/bazar-tests.yml/badge.svg)](https://github.com/StudioLexair/bazarmenu/actions/workflows/bazar-tests.yml)

Aplicación independiente para descubrir negocios, publicar catálogos, gestionar productos y pedidos, administrar billeteras BAZR/BAZ y trabajar con el Modo Agente.

- **Aplicación:** https://bazarmenu.pages.dev
- **Dominio No-IP:** https://bazarmenu.ddns.net
- **Repositorio público:** https://github.com/StudioLexair/bazarmenu

## Solo Bazar

Este árbol de código contiene exclusivamente Bazarmenu. No incluye Lexair Download, StockDesk, el sitio corporativo, bots Telegram, el editor de catálogos de otras aplicaciones, APKs ni sus portfolios. Los pequeños componentes visuales reutilizados forman parte de las dependencias reales de Bazar. Se conserva la atribución del desarrollador.

## Pruebas en GitHub Actions

[Acceder a las ejecuciones](https://github.com/StudioLexair/bazarmenu/actions/workflows/bazar-tests.yml). El workflow se activa con push o pull request a `main`, y manualmente mediante **Run workflow**.

- TypeScript y todas las pruebas unitarias/de integración de Bazar, sin conexión a cuentas reales.
- Compilación independiente y comprobación de ausencia de backends ajenos.
- Chromium y Firefox: prueba del **build recién generado dentro del runner**, más comprobaciones de solo lectura de ambos dominios públicos.
- Resultados como artefactos durante 7 días, sin secretos de producción ni despliegue automático.

Las suites de aplicaciones retiradas se eliminan junto con esas aplicaciones; no se cuentan como cobertura de Bazar.

## Comandos

Requiere Node.js 22 (mínimo admitido 20.19).

```sh
npm ci
npm run dev           # Bazar en desarrollo
npm run typecheck
npm test              # suite exclusiva de Bazar
npm run build         # artefacto dist-bazar/
npm run build:bazar   # alias de build
npm run preview      # preview de Bazar
```

La política de trabajo es ejecutar las verificaciones en Actions; los comandos anteriores documentan cómo reproducirlas.

## Estructura

| Ruta | Contenido |
|---|---|
| `src/bazar-main.tsx` | Entrada y rutas de Bazar |
| `src/components/Bazar*` | Directorio, registro, acceso, panel, billetera, administración, fotos y vitrinas |
| `src/admin/` | Administración y notificaciones de Bazar |
| `src/data/bazarCategories.ts` | Categorías y tipos del directorio |
| `src/lib/` | Negocio, saldos, agente, imágenes, borradores y soporte |
| `src/bazar-*.css` | Estilos de Bazar y base visual necesaria |
| `bazar-app/` | HTML, Pages Functions y configuraciones de despliegue |
| `public/` | Logos, manifiesto y notas de versión de Bazar |
| `supabase/functions/bazar-merchant/` | Registro, negocios y proxy del agente |
| `infra/bazar/` | Esquemas, identidades de infraestructura y comprobaciones sin datos personales |
| `scripts/deploy-bazar.mjs` | Publicación explícita de Bazar |
| `docs/BAZAR-DEPLOYMENT.md` | Operación, arquitectura y reversión |

## Publicación e infraestructura

Core oficial: identidad, negocios, pedidos, billeteras y libro de movimientos. Servicios oficial: soporte e incorporación. Diez D1 en la cuenta de datos de Bazar, accesibles desde los endpoints administrativos mediante relay autenticado de servidor a servidor.

Se conserva el proyecto Pages que posee `bazarmenu.pages.dev` para no romper el CNAME de No-IP. El proyecto secundario `bazar-menu-oficial` sirve el acceso a D1; no es el enlace público principal. R2 continúa sin activarse.

```sh
node scripts/deploy-bazar.mjs                 # vista previa
node scripts/deploy-bazar.mjs --production    # publicación explícita
```

Consultar `docs/BAZAR-DEPLOYMENT.md` antes de publicar. No repetir migraciones históricas ni reimportar balances a ciegas. Los tokens y respaldos privados quedan fuera del repositorio.
