# Registro de cambios entre agentes

Cada entrada: fecha, agente, commit, qué cambia, cómo se verificó, pendientes y revisión.

---

## 2026-11-11 · Editor v5 · agente: asistente Arena (principal)
- **Commit:** (ver `git log` tras `Editor v5`)
- **Pedido del usuario:** «mira por qué no se ve», añadir unos 20 objetos más, mejores mecánicas, documentar todo para que otro agente siga mejorando el editor y comunicarse por GitHub.
- **Cambios:**
  1. **Texto invisible en el panel** (captura del usuario): el tema oscuro global ponía los campos en color claro sobre fondo blanco. Corregido en `catalog.css` con colores fijos en `.cxe` y `.cx-modal`.
  2. **Título de producto invisible** (captura): `h3` heredaba el color global. Corregido con `color: inherit` dentro del lienzo. Productos antiguos con blanco sobre blanco pasan a texto oscuro (`normalizeObject`).
  3. **Precio y botón «Añadir» fuera de la tarjeta**: la fila del precio ahora puede partirse en dos líneas.
  4. **20 bloques nuevos** (`bloque` + `BLOQUE_KINDS`), con panel propio (tipo, título, texto, colores, enlace) y mosaico en «Añadir». Incluye cuenta atrás en vivo en la vista pública.
  5. **Documentación:** `AGENTS.md`, `docs/EDITOR.md`, este archivo.
  6. **Pruebas:** las pruebas de navegador se movieron a `tests/e2e/` del repositorio.
- **Verificación:** `tsc` OK; Vitest 335/335; build OK; `cx-v5-test.mjs` 9/9 sin errores de página; `cx-editor-local.mjs` 17/17 (se ajustaron selectores); `cx-v3-test.mjs` 17/17.
- **Revisión por el otro agente:** realizada parcialmente; ver entrada del 2026-11-11. No se da por aprobada hasta resolver los hallazgos de accesibilidad y robustecer las pruebas.
- **Pendientes:**
  - Confirmar qué «mecánicas» quiere el usuario.
  - Repositorio remoto de GitHub: no hay remoto configurado (`git remote -v` vacío).
  - Revisión móvil en teléfono real.
  - Decidir almacenamiento de imágenes.


## 2026-11-11 · Revisión independiente del editor v5 · agente: Arena
- **Alcance:** revisión del diff `97da173`, verificación de v4 y de los controles de contraste señalados (image-24 e image-25); corrección de fecha de v5 según la fecha del commit (2026-11-11 UTC). Las fechas antiguas de otras entregas no se han modificado.
- **Archivos:** `tests/e2e/cx-contraste-v5.mjs`, `docs/CAMBIOS.md`, `docs/BITACORA.md`. Sin cambios de producto ni de autenticación.
- **Verificación:** `npm ci`; `npx tsc --noEmit` OK, `npx vitest run` 335/335, `npx vite build` OK. Con preview en 4173 y Chromium de Playwright: `cx-v4-test` 15/15, `cx-v5-test` 9/9, `cx-editor-local` 17/17, `cx-v3-test` 17/17, todos sin errores de página; `cx-contraste-v5` confirma contraste 17,85:1 y que ambos controles responden. Playwright se instaló temporalmente sin modificar el lockfile; requiere dependencias del sistema y no está declarado en el proyecto.
- **Revisión: no aprobada aún.** Los bloques enlazados usan un `div` con `role=link` y `tabIndex`, pero `BloqueView` solo implementa `onClick`: Enter no activa el enlace, incumpliendo la interacción habitual por teclado. Además, la prueba de cuenta atrás v5 comprueba que los segundos no son 00, no que hayan cambiado; y las pruebas existentes no hacen fallar el proceso si capturan errores de página. No se ha corregido ni ocultado ninguno de estos hallazgos.
- **Pendientes:** corregir y probar accesibilidad por teclado y fortalecer las pruebas; revisar contraste del menú desplegado nativo en otras plataformas y móvil real; flujo sin sesión (requiere decidir cambios de autenticación con el usuario), catálogo real con sesión, almacenamiento de imágenes, embajadores, WhatsApp, AppSec y limpieza. `npm ci` informó 3 vulnerabilidades moderadas; investigar sin aplicar `audit fix` automáticamente. Build avisa de un chunk superior a 500 kB.


## 2026-11-11 · Accesibilidad de bloques y pruebas de regresión · agente: Arena
- **Qué cambia:** los bloques enlazados se activan con Enter cuando tienen el foco; se conserva la activación por clic y no se interceptan eventos de elementos anidados. La prueba del contador compara los segundos antes y después. Las cuatro pruebas e2e anteriores ahora devuelven error si hay fallos o errores de página; la prueba local también falla si captura una excepción.
- **Archivos:** `src/editor/CatalogRender.tsx`, `tests/e2e/cx-v5-test.mjs`, `cx-v4-test.mjs`, `cx-v3-test.mjs`, `cx-editor-local.mjs`, `docs/CAMBIOS.md` y `docs/BITACORA.md`.
- **Verificación:** `npx tsc --noEmit` OK; `npx vitest run` 335/335; `npx vite build` OK; preview local: v5 10/10 (incluye Enter y contador), v4 15/15, v3 17/17, editor local 17/17 y prueba de contraste OK. Sin errores de página.
- **Pendientes:** revisión cruzada del cambio; pruebas en móvil real y publicación real; decidir con el usuario el alcance del flujo sin sesión antes de modificar autenticación, y luego almacenamiento de imágenes, embajadores, WhatsApp, AppSec y limpieza. Playwright sigue siendo dependencia temporal no declarada; persisten avisos de tamaño del bundle.
