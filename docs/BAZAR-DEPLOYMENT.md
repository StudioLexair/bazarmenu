# Publicación oficial de Bazar con el nombre bazarmenu

## URLs y cuentas

- Principal: `https://bazarmenu.pages.dev`.
- No-IP: `https://bazarmenu.ddns.net`, activo; apunta al principal. No cambiar No-IP para este despliegue.
- Proyecto Pages principal: `bazarmenu`, cuenta `46f1f1c09abc3ea9814aa53265eac007` (la cuenta que posee el nombre).
- Cuenta Cloudflare de bases oficiales: `a7e93af0db87714fb10d144fe12eda57`.
- Proyecto Pages secundario: `bazar-menu-oficial`, cuenta oficial; sirve los endpoints de D1 y conserva su versión independiente.
- Supabase core: `fqlmqdahkximswkknddd`.
- Supabase servicios: `bsguhtreavrciurjkhpp`.

No se ha transferido el nombre Pages entre cuentas ni se ha borrado ningún proyecto. Mantener el nombre existente evita romper el CNAME de No-IP. No se han habilitado planes de pago ni R2.

## Partición y permisos

Los dos dominios públicos usan el núcleo nuevo. Los saldos y operaciones financieras permanecen en core, no se distribuyen entre D1. Los tickets y eventos secundarios se almacenan en servicios, cuyas claves de servicio se usan solo en el servidor.

Los bindings D1 no se pueden referenciar directamente desde otra cuenta Cloudflare. Por eso `bazar-app/wrangler.bazarmenu.jsonc` no declara bindings ajenos: `/api/infra` y `/api/audit` envían la solicitud desde el servidor al proyecto secundario, que sí tiene los 10 bindings. Ambos extremos validan la sesión del núcleo y el rol administrador. El relay solo permite el origen fijo oficial, no sigue redirecciones ni reenvía claves de servicio. El cliente no obtiene acceso directo a D1 ni a sus credenciales.

El resto de las rutas usa core y servicios directamente mediante Pages Functions. Si se despliega una variante sin D1 ni relay, la API informa de los bindings ausentes y puede guardar auditoría en servicios; esa variante no equivale a la configuración de producción verificada.

## Configuraciones

- `bazar-app/wrangler.bazarmenu.jsonc`: sitio principal en la cuenta que posee `bazarmenu.pages.dev`; variables públicas y `D1_API_ORIGIN`.
- `bazar-app/wrangler.jsonc`: proyecto secundario en la cuenta oficial con los 10 bindings D1. No usarlo para publicar al proyecto principal.
- `vite.config.bazar.ts`: enlace principal predeterminado `https://bazarmenu.pages.dev`; lee solo URL y clave publicable de core. No compilar con otro `BAZAR_PRIMARY_URL` para producción canónica.

Variables de Pages, en producción y vista previa:

| Variable | Tipo |
|---|---|
| `CORE_URL` | Texto público, URL de core |
| `CORE_PUBLIC_KEY` | Clave publicable de core, no de servicio |
| `SERVICES_URL` | Texto público, URL de servicios |
| `SERVICES_SECRET_KEY` | Secreto de servidor, clave de servicio de servicios |
| `D1_API_ORIGIN` | Solo sitio principal: `https://bazar-menu-oficial.pages.dev` |

El proyecto secundario necesita también sus 10 bindings declarados. No exponer `SERVICES_SECRET_KEY` como variable `VITE_*`.

Supabase core: `site_url=https://bazarmenu.pages.dev`, redirecciones autorizadas para ambos dominios públicos y previews de ambos proyectos. La función `bazar-merchant` debe estar desplegada en el nuevo core con CORS para ambos dominios, y con secretos `BAZAR_SERVICES_URL` y `BAZAR_SERVICES_SERVICE_KEY`. No reutilizar scripts antiguos que apuntan al Supabase compartido de Studio.

## Despliegue reproducible

Ejecutar las verificaciones mediante GitHub Actions: TypeScript, suite completa de Bazar, build y navegador del build nuevo. Los comandos equivalentes son `npm run typecheck`, `npm test` y `npm run build:bazar`.

Inyectar mediante un entorno seguro:

- `CLOUDFLARE_API_TOKEN`: token con permiso sobre el proyecto principal.
- `CLOUDFLARE_ACCOUNT_ID=46f1f1c09abc3ea9814aa53265eac007`.

```sh
node scripts/deploy-bazar.mjs                 # vista previa canonical-review
node scripts/deploy-bazar.mjs --production    # rama de producción main
```

El script prepara temporalmente una carpeta con un `wrangler.jsonc` estándar para evitar mezclar configuraciones de cuentas. No escribe tokens ni claves privadas. `--skip-build` reutiliza el artefacto existente y solo debe usarse si se ha comprobado que corresponde al código actual.

Este repositorio contiene únicamente la aplicación Bazar y sus dependencias reales; los comandos `build` y `build:bazar` compilan esa única aplicación. No publica Studio ni StockDesk. La subida del código a GitHub no configura por sí sola un despliegue automático: actualmente la publicación es explícita mediante Wrangler.

## Verificación del cambio

Producción verificada: despliegue `4ce54963-c0ac-407f-ab0a-cf4951adccc9`.

- HTTP 200 en raíz, registro, panel y API de salud de ambos dominios.
- CSP del núcleo nuevo; ninguna URL de los Supabase de Studio ni StockDesk en el artefacto independiente.
- Registro real temporal en producción y acceso al panel correctos.
- Billetera comprobada desde No-IP en 24 combinaciones de tamaño/vista, sin errores ni infracciones detectadas por las reglas ejecutadas.
- Borradores nuevos/editados, recuperación, descarte y edición sin conexión correctos; sin publicación ni débitos.
- API de infraestructura: 10/10 D1 listas, core y servicios accesibles; comerciante sin permiso de administración.
- Soporte restringido al propietario y auditoría en D1 oficial comprobados en producción.
- La validación anterior a la poda del código compartido aprobó 581 pruebas en 74 archivos. La suite actual conserva las pruebas de Bazar, no las de aplicaciones retiradas; consultar el conteo y resultado de la ejecución actual en Actions.
- Paridad final de datos reales en `infra/bazar/cutover-checks.json`; cuentas y fixtures de QA eliminados.

Las pruebas de disponibilidad del slug en `tests/e2e/bazar-canonical.mjs` no registran usuarios ni alteran datos.

## Datos anteriores y reversión

El Supabase antiguo `ywrspyrplgwxkwdboaiz` no fue eliminado ni modificado por el cambio. Los despliegues previos de Pages siguen en el historial; el previo de producción era `3289025f-0093-4848-9714-7366ba08b7a5`.

**No restaurar a ciegas la aplicación antigua ni repetir la importación.** Después del cambio, las altas y operaciones nuevas se producen en core oficial. Una reversión al backend antiguo requiere detener escrituras y conciliar los cambios posteriores para evitar pérdida de operaciones o divergencia de saldos. No hay replicación automática hacia el origen legado.

## Publicación limpia mediante Actions

Workflow manual `bazar-publish.yml`: escribir `PUBLICAR_BAZARMENU` para confirmar. Solo se ejecuta sobre `main`, nunca automáticamente en pull requests. Los tokens Cloudflare se guardan cifrados como secretos Actions y solo se inyectan en el paso de despliegue correspondiente; no forman parte del artefacto.

Antes de publicar ejecuta TypeScript, la suite completa Bazar, build, inventario por lista permitida y navegador del build nuevo. Publica primero el proyecto secundario con sus D1 (`--secondary`) y luego `bazarmenu`. Después compara los hashes de todos los archivos realmente servidos y prueba ambos dominios con Chromium/Firefox.

`scripts/audit-bazar-build.mjs` genera el inventario en `ci-results/bazar-build-inventory.json`; `scripts/verify-bazar-deployment.mjs` verifica bytes, rutas retiradas y salud. Los resultados quedan 7 días en GitHub, no en el workspace. Los despliegues previos se conservan como historial, pero no se mezclan con el nuevo artefacto activo.
