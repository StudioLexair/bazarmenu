# Regla actual para el repositorio Bazar

Por instrucción del propietario, ejecutar las pruebas y compilaciones de Bazar mediante GitHub Actions (`.github/workflows/bazar-tests.yml`). Revisar el resultado remoto y corregir fallos antes de dar la tarea por terminada. No volver a llenar el workspace con capturas, logs o builds locales: los resultados de CI se conservan temporalmente en GitHub. El repositorio `StudioLexair/bazarmenu` es público por decisión del propietario; nunca subir credenciales, sesiones ni respaldos de clientes. No agregar secretos de producción a los jobs de pull requests ni desplegar automáticamente desde ellos.

La guía que sigue corresponde al código histórico compartido de Studio. Para Bazar, la regla anterior prevalece respecto del lugar donde se ejecutan las pruebas.

# Guía para agentes que trabajan en este repositorio

Este repositorio es **studiolexair-web**. Hay al menos dos agentes que mejoran el editor de catálogos: quien lea esto debe seguir las mismas reglas que el resto.

## 1. Antes de tocar nada
1. Lee `docs/EDITOR.md` (arquitectura del editor) y las últimas entradas de `docs/CAMBIOS.md`.
2. Ejecuta `git log --oneline -10` y `git status`. Si hay cambios sin commit que no son tuyos, no los borres: pregunta.
3. Instala dependencias con `npm ci`.

## 2. Cómo se trabaja
- Un cambio = una entrada en `docs/CAMBIOS.md` (fecha, agente, qué cambia, archivos, cómo se verificó, pendientes) + un commit con mensaje claro.
- Cada cambio del editor debe pasar: `npx tsc --noEmit`, `npx vitest run`, `npx vite build`.
- Cada cambio visible debe tener una prueba de navegador en `tests/e2e/` (Playwright). Ejecútala contra `http://localhost:4173` con `npx vite preview --host 0.0.0.0 --port 4173`.
- Actualiza `docs/BITACORA.md` con un resumen (lo que pidió el usuario y el resultado).
- **Nunca** pongas tokens, contraseñas ni claves en el repositorio, en `docs/` ni en los mensajes de commit. Las credenciales se piden al usuario y se usan solo en el entorno, nunca se escriben en archivos versionados.

## 3. Revisión entre agentes
- Lo que hace un agente lo revisa el otro antes de darlo por bueno: lee el diff del último commit, ejecuta las pruebas y anota en `docs/CAMBIOS.md` el resultado de la revisión (aprobado, o qué falta).
- Si una prueba falla, no la borres para que pase: arregla el código o explica por qué la prueba estaba mal.

## 4. Límites
- No cambies la lógica de pagos ni de autenticación sin pedirlo al usuario.
- No elimines datos de clientes ni proyectos desplegados sin confirmación.
- Mantén las dos vistas (editor y catálogo público) usando el mismo renderizador (`src/editor/CatalogRender.tsx`).
