# Bazar Menu

[![Pruebas de Bazar](https://github.com/StudioLexair/bazarmenu/actions/workflows/bazar-tests.yml/badge.svg)](https://github.com/StudioLexair/bazarmenu/actions/workflows/bazar-tests.yml)

Código completo e historial de los avances de Bazar, conservados desde el repositorio de origen StudioLexair. La aplicación publicada utiliza una entrada, compilación, autenticación y bases de datos independientes de Studio y StockDesk.

- **Sitio principal:** https://bazarmenu.pages.dev
- **Dominio No-IP:** https://bazarmenu.ddns.net (CNAME al sitio principal, activo en Cloudflare Pages)
- **Repositorio:** https://github.com/StudioLexair/bazarmenu

## Pruebas en GitHub Actions

La ejecución habitual de pruebas y compilaciones se realiza en [GitHub Actions](https://github.com/StudioLexair/bazarmenu/actions/workflows/bazar-tests.yml), no en el espacio de trabajo de Arena. Se activa con cada push o pull request a `main`, y manualmente mediante **Run workflow**.

Incluye comprobación TypeScript, toda la suite Vitest, compilación independiente y aislamiento del artefacto, más pruebas de navegador de solo lectura con Chromium y Firefox sobre ambos dominios públicos. Los resultados se conservan como artefactos durante 7 días. No requiere secretos de producción ni despliega cambios.

Las pruebas históricas de interfaz del editor Studio no se ejecutan contra Bazar: sus rutas `/editor` están bloqueadas intencionalmente. La suite unitaria completa del repositorio sí se ejecuta sin filtrar.

## Desarrollo y comandos de referencia

Requiere Node.js 20.19 o superior.

```sh
npm ci
npm run typecheck
npm test
npm run build:bazar
```

La compilación independiente está en `dist-bazar/` (no se versiona). No usar `npm run build` para publicar Bazar: ese comando conserva la compilación histórica de Studio.

Prueba de navegador de solo lectura:

```sh
BAZAR_QA_URL=https://bazarmenu.pages.dev node tests/e2e/bazar-canonical.mjs
BAZAR_QA_URL=https://bazarmenu.ddns.net node tests/e2e/bazar-canonical.mjs
```

## Estructura principal

| Ruta | Contenido |
|---|---|
| `src/bazar-main.tsx` | Entrada y rutas independientes de Bazar |
| `src/components/Bazar*` | Directorio, registro, acceso, panel, billetera, administración y tiendas |
| `src/lib/bazar*` | Lógica de negocio, saldos, agente, productos, borradores y soporte |
| `bazar-app/` | HTML, Pages Functions y configuración de infraestructura |
| `vite.config.bazar.ts` | Compilación sin arranque ni sincronizaciones de Studio |
| `supabase/functions/bazar-merchant/` | Registro y creación de negocios en el núcleo oficial |
| `infra/bazar/` | Esquemas SQL, identidades públicas de infraestructura y verificaciones de migración |
| `scripts/deploy-bazar.mjs` | Despliegue reproducible al proyecto `bazarmenu` |
| `docs/BAZAR-DEPLOYMENT.md` | Arquitectura, requisitos, verificación y reversión |

## Infraestructura

- **Core:** `bazar-menu-core` — identidad, perfiles, negocios, categorías, productos, pedidos, billetera y libro de movimientos.
- **Servicios:** `bazar-menu-servicios` — soporte, incorporación y eventos; tablas no expuestas al cliente.
- **10 bases D1:** pertenecen a la cuenta oficial de Bazar. Auditoría y estado se consultan desde Pages mediante un enlace servidor a servidor con autorización del administrador.
- **R2:** no activado; no se presupone almacenamiento ni facturación adicional.

Para conservar exactamente `bazarmenu.pages.dev`, ese proyecto permanece en la cuenta Cloudflare que posee el nombre. Su aplicación utiliza los Supabase oficiales nuevos. `bazar-menu-oficial.pages.dev` se conserva como endpoint secundario y de acceso a D1, **no como URL principal que se deba compartir**.

## Publicación

Configura las variables del servidor y las credenciales en el entorno siguiendo `docs/BAZAR-DEPLOYMENT.md`. Nunca se guardan tokens ni claves privadas en Git.

```sh
# Vista previa por defecto
node scripts/deploy-bazar.mjs
# Producción, solo después de verificar la vista previa
node scripts/deploy-bazar.mjs --production
```

## Historial y datos

Se conserva el historial Git anterior, así como el código compartido histórico, para no perder ningún avance. La documentación original de Studio está en `docs/README-STUDIO-LEGACY.md`. La presencia de ese código no implica que se ejecute en la compilación independiente de Bazar.

El repositorio contiene código, esquemas y comprobaciones sin datos personales. Los respaldos de clientes, contraseñas, tokens, sesiones y claves de servicio quedan fuera de Git. Los saldos reales se migraron sin reiniciarlos; las cuentas temporales usadas para QA se eliminaron tras las pruebas.
