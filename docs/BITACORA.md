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

## Pendiente
- Acceso a D1 verificado: el token lista las 10 bases `lexair-shard-01` a `lexair-shard-10` (ya existen).
- Diseñar el esquema de Supabase (directorio y asignación) y de D1 (catálogos con `expires_at`).
- Implementar la creación del enlace, la expiración y la limpieza.
