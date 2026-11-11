# Registro de cambios entre agentes

Cada entrada: fecha, agente, commit, qué cambia, cómo se verificó, pendientes y revisión.

---

## 2026-10-13 · Editor v5 · agente: asistente Arena (principal)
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
- **Revisión por el otro agente:** pendiente.
- **Pendientes:**
  - Confirmar qué «mecánicas» quiere el usuario.
  - Repositorio remoto de GitHub: no hay remoto configurado (`git remote -v` vacío).
  - Revisión móvil en teléfono real.
  - Decidir almacenamiento de imágenes.
