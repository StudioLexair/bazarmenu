# Bitácora de StudioLexair

Registro de cada cambio, despliegue y decisión. Se actualiza en cada avance.

## 2026-10-13

### Despliegue T30 a Cloudflare Pages
- Commit `2327603` en `main` (local, sin remoto configurado).
- Despliegue de producción `3224d468` en el proyecto `studiolexair` (Pages), rama `main`, estado `success`.
- Bundle publicado: `assets/index-CSFWYGOx.js`. Verificado en `studiolexair.pages.dev` y `studiolexair.ddns.net`.
- Verificado por hash que las imágenes en vivo coinciden con las locales: `brand/embajadores/flujo.webp`, `brand/plans/plan-1.webp`, `brand/plans/plan-4.webp`.

### Contenido de esta entrega
- Editor «Diseña tu web» (`/editor`): lienzo con el tema de la portada, título legible, productos como tarjetas (máximo 12), arrastrar para reordenar (navbar, secciones, productos), botón «Finalizar» con pantalla de configuración.
- Planes: imágenes `plan-1..4.webp` regeneradas sin neón (640 px, 3 a 5 KB).
- Menú: barra principal con Servicios, Portafolio, Planes, Proceso y Contacto. «Más» con Embajadores, Colaboradores, Preguntas, Condiciones y Resumen comercial.
- Página de embajadores: ilustraciones nuevas (`flujo.webp`, `ascenso.webp`), pasos con número, escala de rangos en barras, regla de cobro visual, métodos de pago y seguimiento en línea. Textos técnicos dentro de «Ver detalles».
- Correcciones de prueba: el asa de reordenar queda libre del bloqueo de `ContentGuard` (`data-reorder`); pestañas del editor en varias filas en escritorio.

### Decisión: catálogo temporal de 24 h
- Supabase: autenticación de cada cliente y directorio. Guarda a qué base D1 se asignó cada catálogo.
- Cloudflare D1: 10 bases de datos existentes (`lexair-shard-01` a `lexair-shard-10`). Cada catálogo temporal se guarda en una de ellas.
- Reparto: round robin entre las 10 bases al crear un catálogo.
- Caducidad: 24 h desde la creación. Al vencer, el enlace deja de funcionar y el registro se borra.
- Estado: decisión tomada; implementación pendiente.

### Catálogo de 24 h: backend y frontend (hecho)
- Supabase (proyecto `Studio Lexair`, `ywrspyrplgwxkwdboaiz`): migración `supabase/migration_catalogos.sql` aplicada. Tabla `web_catalog_links` con RLS (el dueño solo lee su fila), secuencia `catalog_rr_seq` y función `catalog_next_shard()` (round robin 1 a 10). Job de pg_cron `catalog-links-expire` cada hora.
- D1: tabla `catalogs (token, doc, expires_at)` creada en `lexair-shard-01` a `lexair-shard-10`.
- Edge Function `catalog-links` desplegada (sin verificación de JWT en el borde; la función valida la sesión). Secretos ya existentes en el proyecto: `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `D1_SHARD_IDS`.
- Comportamiento: `POST` con sesión crea el enlace (token `sNN-…`, caduca en 24 h) o actualiza el catálogo del enlace activo sin cambiar su caducidad. `GET ?t=token` devuelve el catálogo; 404 si no existe, 410 si caducó.
- Prueba extremo a extremo (usuario de prueba, borrado al final): sin sesión 401, crear 201, leer 200, reutilizar 200 con el mismo token, edición visible en el GET. El shard 04 corresponde a `lexair-shard-04`.
- Frontend: «Finalizar» muestra el panel del enlace (`src/editor/CatalogLinkPanel.tsx`): inicio de sesión o registro, crear enlace, copiar, actualizar. Ruta pública `/catalogo/:token` (`src/components/CatalogPage.tsx`, solo lectura, noindex). Vista previa compartida en `src/editor/CatalogCanvas.tsx`. Cliente en `src/lib/catalogLink.ts`.
- CORS: la función acepta `studiolexair.ddns.net`, `studiolexair.pages.dev` y, solo para pruebas, `localhost:4173` y `localhost:5173`.
- Prueba E2E (`test-catalog-ui.mjs`, usuario y fila de prueba borrados): 10/10. Crear, reutilizar, leer, noindex, enlace inexistente y sin errores de página.
- Límites conocidos: el borrado de D1 ocurre al crear enlaces en esa base (purga de vencidos) y no todavía con un job programado. Dos altas simultáneas del mismo usuario podrían crear dos enlaces.

## Pendiente
- Acceso a D1 verificado: el token lista las 10 bases `lexair-shard-01` a `lexair-shard-10` (ya existen).
- Job programado de purga de D1 (hoy solo purga al crear).
