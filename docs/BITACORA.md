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
- Límites resueltos en la siguiente entrega (ver abajo).


### Catálogo: alta automática, candado y purga programada (hecho)
- Alta automática: al iniciar sesión o registrarse desde «Finalizar», el panel crea el enlace solo. Ya no hace falta pulsar «Crear enlace». Si falla, aparece «Reintentar».
- Candado por usuario: migración `supabase/migration_catalogos2.sql` aplicada. `catalog_claim_link(owner, expires)` toma `pg_advisory_xact_lock` por usuario, reutiliza el enlace activo o crea uno con shard round robin y token `sNN-…`. `catalog_release_link(token)` libera la fila si falla la escritura en D1. Seis altas simultáneas del mismo usuario dan un solo enlace.
- Purga programada: job `catalog-purge` en pg_cron, cada hora a los :05 (`supabase/migration_catalogos_purga.sql`). Llama a `POST /functions/v1/catalog-links?action=purge` con la clave guardada en Vault (`catalog_purge_key`) y en el secreto de la función `CATALOG_PURGE_KEY`. La purga recorre las 10 bases D1 y borra las filas vencidas. Sin clave responde 401.
- CORS: se quitaron `localhost:4173` y `localhost:5173`. El preflight desde localhost ya no recibe ese origen y el navegador lo bloquea.
- Despliegue Cloudflare Pages `f7f8afb0` (rama `main`), bundle `index-BQWTXbDc.js`.
- Pruebas: `test-catalog-race.mjs` 5/5 (concurrencia, 401 sin clave, purga con clave y fila vencida borrada). `test-catalog-ui.mjs` 10/10 en `https://studiolexair.ddns.net`, sin pulsar botón: el enlace aparece tras entrar (201) y se reutiliza (200). Vitest 305/305, build OK.
- Observación: el reloj del sandbox y de la base de datos marca 11 nov 2026, mientras que la fecha de referencia del proyecto es 13 oct 2026. La caducidad se calcula con el reloj del servidor (`now + 24 h`), así que el TTL es correcto respecto a ese reloj.

## Pendiente
- Catálogo: conectar el panel de «Finalizar» con los pasos de configuración de `runFinish`.
- T30: carrito móvil (`.ed-top` de 155 px lo tapa) y compactar la barra móvil.
- Embajadores: revisión visual del bloque de pago. Confirmar si las ilustraciones cumplen «no puedes crear otra imagen».
- Limpieza: `t33-navegacion.mjs`, `FormPage` sin usar, `/home/user/e2e-tools/dbg-*.mjs`, `deploy.py` (obsoleto), `/tmp/sbp.env` (token de Supabase, borrar al final).

### Catálogo: enlace por nombre, editor v2 y vista pública a pantalla completa (2026-10-13)
- Decisión confirmada por el usuario: el enlace usa el nombre del negocio, `studiolexair.ddns.net/catalogo/<nombre>`. Si el nombre cambia, se crea un enlace nuevo de 24 h y el anterior se borra y deja de funcionar. Los enlaces con token antiguos siguen resolviendo.
- Backend: migración `supabase/migration_catalogos3.sql` (columna `slug` única, `catalog_claim_link(p_owner, p_expires, p_slug)`). Función `catalog-links`: POST `{doc, slug}` → 201 nuevo, 200 `reused`, 409 `taken`, 400 inválido, 413 si supera 1.000.000 caracteres, 401 sin sesión. GET `?check=`, `?s=` y `?t=`. Límites: 12 páginas y 150 objetos por página.
- Frontend: modelo v2 del lienzo (`src/editor/catalogModel.ts`, 22 pruebas), renderizador compartido (`CatalogRender.tsx`), carrito (`CatalogCart.tsx`), vista pública a pantalla completa (`CatalogPage.tsx`, ruta `/catalogo/:slug`), editor con hamburguesa, fichas arrastrables (`data-reorder`) e iconos SVG. Se eliminaron `CatalogCanvas.tsx`, `editorState.ts` y `editor.css`.
- Panel «Finalizar» (`CatalogLinkPanel.tsx`): comprueba el nombre, pide sesión si hace falta y crea el enlace solo al entrar. Tras crearlo, permite cambiar el nombre y avisa de que el enlace anterior dejará de funcionar.
- Vista pública: se quitó `overflow: hidden` de los bloques de texto, que cortaba el subtítulo de la portada.
- Pruebas: `tsc` OK; Vitest 314/314; `vite build` OK; `test-catalog-slug.mjs` 11/11 (contra Supabase); `cx-editor-local.mjs` 17/17; `cx-public-prod.mjs` OK (menú, carrito 2.150 CUP, móvil sin desbordamiento, sin errores de página).
- Despliegue Cloudflare Pages: `76f6e375` (corrección de texto) y `dde8af58` (panel con cambio de nombre).
- Pendiente de prueba en navegador: el flujo de cambio de nombre dentro del panel «Finalizar» (requiere sesión de prueba).
- Pendiente: revisar visualmente las capturas del editor local tras el cambio de iconos y la barra móvil.

### Editor v3: panel a la izquierda, cuadrícula, carrito fijo, menú hamburguesa, iconos y emoji (2026-10-13)
- Panel de herramientas a la izquierda del lienzo.
- Cuadrícula: botón «Cuadrícula visible/oculta» (solo ver u ocultar) y «Ajustar: cuadrícula/libre» (imán). En móvil, los dos interruptores pasan al panel de Página.
- Guías de alineación: al mover un objeto aparecen líneas rojas cuando su borde o centro coincide con otro objeto o con el centro de la página, y se pega a ellas. Funcionan siempre; el imán añade el ajuste a la cuadrícula de 20 px.
- Carrito: en la vista pública y en «Probar» va fijo en la ventana (portal en `<body>`), con esquina configurable. Antes quedaba dentro de la página con scroll.
- Menú hamburguesa (objeto nuevo): icono de tres líneas animado a × (también puntos o cuadrícula), lado del panel (izquierda, derecha, arriba, pantalla completa), animación (deslizar, desvanecer, zoom), duración, colores del panel, enlaces a páginas, y «Ver panel en el lienzo».
- Iconos SVG (22) y emoji (con selección rápida) como objetos nuevos. Formas: rectángulo, círculo, triángulo, rombo y estrella.
- Botón: animación (pulso, elevar, brillo) y acción (enlace, abrir carrito, volver al inicio, pedir por WhatsApp).
- Modelo: `normalizeObject` completa los campos de documentos guardados antes de v3. `snapMove` y `snapGrid` en `catalogModel.ts`.
- Pruebas: Vitest 325/325; `tsc` OK; build OK. `cx-editor-local.mjs` 17/17 (se ajustó el texto «Ir a» y el arrastre con imán). `cx-v3-test.mjs` 17/17 (panel izquierda, cuadrícula, iconos, emoji, forma, menú en vista previa y en Probar, carrito fijo tras scroll, guías y alineación). Sin errores de página. Capturas en `/home/user/e2e-tools/shots-v3/`.
- Pendiente (no hecho en esta entrega):
  - Página de producto global y escenas con navegación por etiquetas (estilo Godot). Hace falta diseño propio.
  - Lienzo en móvil: la página de 1200 px no se adapta al ancho y algunas tarjetas se cortan en la vista del editor.
  - Flujo de cambio de nombre en el panel «Finalizar» sin probar en navegador.
  - Revisión visual de la página pública con el carrito fijo y el menú en móvil real.

### Editor v4: ficha de producto, escenas con transición, botón con estilos y lienzo móvil (2026-10-13)
- Ficha de producto (objeto «Ficha de producto»): una sola ficha sirve para todos los productos. Al tocar la tarjeta de un producto se abre la escena que tiene la ficha, con la foto grande, nombre, precio, descripción y «Añadir al pedido». «← Volver» regresa a la escena de origen. Funciona en la vista pública y en «Probar».
- Escenas (pestaña «Páginas»): cada escena tiene etiqueta editable (única, se usa en los enlaces: «Ir a escena: Nombre (#etiqueta)») y transición al entrar (ninguna, fundido o deslizar).
- Botón personalizable: grosor y color del borde, sombra (ninguna, suave, fuerte), icono SVG a la izquierda o derecha, efecto al pasar el cursor (elevar, agrandar, atenuar), animación (pulso, brillo, rebote, temblor) y acción (enlace, carrito, inicio, WhatsApp, llamar).
- Estilos guardados: «Guardar estilo» guarda el aspecto del botón en el documento (hasta 12) y «Aplicar» lo copia a otro botón.
- Migración: la animación «elevar» antigua pasa a efecto al pasar el cursor. Escenas sin transición reciben «fundido». `normalizeObject` completa los campos que falten.
- Lienzo móvil del editor: el diseño mantiene 720 px de ancho mínimo y se desplaza en horizontal, para que las tarjetas no se aplasten.
- Pruebas: Vitest 330/330 (38 del modelo); `tsc` OK; build OK. `cx-editor-local.mjs` 17/17 (selectores ajustados a la etiqueta de escena y al texto «Ir a escena»). `cx-v3-test.mjs` 17/17. `cx-v4-test.mjs` 15/15 (editor y vista pública simulada con ruta interceptada, móvil sin desbordamiento). Sin errores de página. Capturas en `/home/user/e2e-tools/shots-v3/10–14`.
- Pendiente: probar con un catálogo real publicado (requiere sesión); la vista pública móvil se probó con emulación, no con un teléfono real.


### Editor v5: arreglo de textos invisibles, 20 bloques y documentación (2026-11-11)
- Arreglado: texto de campos del panel y títulos de productos invisibles por el tema oscuro global (captura del usuario). El catálogo y el editor usan ahora colores fijos.
- Arreglado: precio y botón «Añadir» salían de la tarjeta de producto.
- Nuevo: 20 bloques (títulos, cita, listas, pasos, preguntas, testimonio, estadísticas, cuenta atrás, cupón, insignia, separador, banner, tarjeta, redes, ubicación, vídeo, precios, llamar, franja de texto y característica), con panel propio y enlace opcional.
- Documentación para agentes: `AGENTS.md` (reglas, revisión cruzada, sin secretos en el repositorio), `docs/EDITOR.md` (arquitectura y gotchas), `docs/CAMBIOS.md` (registro entre agentes).
- Pruebas: `cx-v5-test.mjs` 9/9; `cx-editor-local.mjs` 17/17; `cx-v3-test.mjs` 17/17; Vitest 335/335; `tsc` y build OK. Las pruebas están en `tests/e2e/`.
- Pendiente: GitHub (sin remoto configurado), mecánicas por confirmar, revisión móvil real.


## 2026-11-11 · Revisión independiente de v5
- Se actualizó la copia a `97da173`, se revisó el diff y se corrigió la fecha de la entrada v5 según la fecha UTC del commit.
- TypeScript, 335 pruebas Vitest y build correctos. Navegador: v4 15/15, v5 9/9, editor local 17/17, v3 17/17, sin errores de página; prueba nueva: contraste y funcionamiento de ajuste de imagen y altura, 17,85:1.
- Revisión pendiente de aprobación: los bloques enlazados no se activan con Enter; la prueba del contador no demuestra que avance y las pruebas existentes no fallan por errores de página. Las pruebas públicas usan datos simulados, no un catálogo real.
- Pendientes y límites adicionales en `docs/CAMBIOS.md`; no se tocaron pagos ni autenticación, ni se desplegó.


### Bloques accesibles y pruebas más estrictas (2026-11-11)
- Los bloques enlazados responden a Enter; la prueba v5 verifica activación y progresión real del contador. Las pruebas e2e ahora retornan fallo ante errores capturados o aserciones fallidas.
- Verificado: TypeScript OK, Vitest 335/335, build OK; navegador v5 10/10, v4 15/15, v3 17/17, editor local 17/17 y contraste OK, sin errores de página.
- No se cambió autenticación ni se desplegó. Pendientes y alcance en `docs/CAMBIOS.md`.


### Catálogo real de prueba (2026-11-11)
- Con autorización se creó una cuenta de prueba aislada; se inició sesión en producción y se publicó `/catalogo/lexair-prueba-cf9258c9de` por unas 24 h. La cuenta original y su catálogo no se modificaron.
- La nueva prueba de solo lectura `test-catalog-ui.mjs` verificó escritorio y móvil emulado, añadir al carrito y abrirlo, sin errores de página ni desbordamiento móvil. Capturas guardadas fuera del repositorio.
- No se probó el cambio de nombre ni el flujo en teléfono real. El despliegue solicitado se registrará por separado.


### Despliegue de producción (2026-11-11)
- Cloudflare Pages `studiolexair`, rama `main`, build de `bebd9c3`, despliegue `18bed114`.
- Verificados v5 10/10 y v4 15/15 con datos simulados en la URL de despliegue; catálogo real y carrito en escritorio y móvil emulado en `studiolexair.ddns.net`. Se tomaron capturas posteriores al despliegue.
- La URL específica del despliegue no tiene CORS para la función de catálogos, por lo que la prueba real se hizo en el dominio autorizado. Un primer intento en el dominio principal agotó el tiempo de espera; la repetición pasó.


### Catálogo y editor adaptables (2026-11-11)
- Móvil y tableta: contenido reorganizado, productos a dos o tres columnas, tamaños prácticos, menú compacto y carrito fijo. El lienzo del editor entra en la pantalla y el panel se abre a la izquierda; «Probar» usa la presentación adaptable. Sin cambios en documentos guardados.
- TypeScript, 335 pruebas Vitest y build OK; pruebas e2e v3 17/17, v4 15/15, v5 10/10, editor 17/17 y contraste OK. Prueba nueva de 320 a 1440 px, navegación y carrito; capturas guardadas fuera del repositorio.
- Queda pendiente revisión en teléfono real y controlar composiciones complejas; al consultar el catálogo real se observó un HTTP 500 intermitente, ajeno al cambio de diseño.


### Despliegue responsive (2026-11-11)
- Cloudflare Pages `studiolexair`, rama `main`, build de `46457b9`, despliegue `fe00c77a`. Prueba adaptable de 320 a 1440 px OK en el despliegue; catálogo de prueba y carrito verificados en el dominio público, con captura móvil posterior.
- Persisten errores intermitentes al cargar el catálogo real (dos tiempos de espera y un HTTP 500 en otra consulta); requiere investigación. No se cambió autenticación ni backend.


### Paquete 1: vista por dispositivo y duplicación de página (2026-11-11)
- En «Probar» se elige automático, móvil, tableta o escritorio. Desde «Páginas» se puede duplicar una escena con sus objetos; conserva enlaces externos y adapta sus enlaces internos. Deshacer y rehacer funcionan.
- Verificado: TypeScript, Vitest 337/337, build, pruebas v3/v4/v5 y editor; pruebas responsive y duplicación/vistas. Pendientes las demás mecánicas del paquete 1; ver `docs/CAMBIOS.md`.


### Despliegue: vista por dispositivo y duplicación de página (2026-11-11)
- Cloudflare Pages `studiolexair`, build de `9011fc0`, despliegue `1db71893`; pruebas de duplicación, vistas y responsive OK en el despliegue. Resto del paquete pendiente.


### Paquete 1: capas y alineación (2026-11-11)
- Panel izquierdo «Capas»: orden, ocultar, bloquear y selección múltiple por casillas; alinear y distribuir con historial. Carrito siempre visible. Modelo compatible con documentos anteriores.
- Verificados TypeScript, Vitest 341/341, build y pruebas de navegador v3/v4/v5, editor, responsive, vistas y capas; móvil emulado. Pendientes ajustes responsive independientes, contenedores y selección/arrastre conjunto en el lienzo.


### Despliegue de capas (2026-11-11)
- Cloudflare Pages `studiolexair`, build de `9bd6c42`, despliegue `5d238d72`. Verificadas capas y diseño adaptable en el despliegue. Pendientes las demás mecánicas detalladas en `docs/CAMBIOS.md`.


### Selección múltiple y arrastre conjunto (2026-11-11)
- Mayús + clic selecciona objetos en el lienzo; se pueden desplazar juntos con una acción de deshacer/rehacer. En móvil se marcan desde Capas. No es agrupación permanente.
- TypeScript, Vitest 341/341, build y pruebas de navegador OK; v5 tuvo un fallo intermitente de espera de ventana en paralelo y pasó al repetirse. Pendientes y detalle en `docs/CAMBIOS.md`.


### Despliegue: arrastre conjunto (2026-11-11)
- Cloudflare Pages `studiolexair`, build `354cadd`, despliegue `2b7952bc`. Pruebas de selección, movimiento conjunto, capas y táctil emulado OK en el despliegue.


### Ajustes separados para móvil y tableta (2026-11-11)
- Visibilidad, orden y ancho relativo por objeto y dispositivo, sin alterar el diseño de escritorio; vista previa y catálogo usan el mismo comportamiento. Configuración opcional compatible con documentos anteriores, carrito fijo protegido.
- TypeScript OK, Vitest 343/343, build y regresiones de navegador OK. Aún faltan posición libre por dispositivo y contenedores inteligentes; detalle en `docs/CAMBIOS.md`.


### Despliegue: ajustes por dispositivo (2026-11-11)
- Cloudflare Pages `studiolexair`, build `99a4e77`, despliegue `aecd99ef`. Pruebas de ajustes independientes en el dominio principal y URL del despliegue, responsive y movimiento conjunto OK con datos simulados.


### Contenedores inteligentes básicos (2026-11-11)
- Capas permite crear grupos adaptables en fila o columna y ajustar su separación, sin alterar las posiciones de escritorio. Se conservan al guardar y duplicar páginas; quitarlos no borra los objetos.
- TypeScript, Vitest 346/346, build y pruebas de navegador de editor, responsive, capas y contenedores OK. Se trata de una primera versión; límites y pendientes en `docs/CAMBIOS.md`.


### Despliegue: contenedores básicos (2026-11-11)
- Cloudflare Pages `studiolexair`, build `41a9c36`, despliegue `5e9edadc`; verificadas funciones de contenedor y ajustes por dispositivo con datos simulados. Un intento inicial en dominio principal agotó espera y la repetición pasó; investigar intermitencia.


### Inicio de modo libre por dispositivo (2026-11-11)
- Decisión: modo automático o libre por página y dispositivo, conservando escritorio. Primera fase: modelo y validaciones para geometría independiente; aún no visible ni utilizable, sin despliegue.
- TypeScript OK, Vitest 349/349, build y regresiones responsive, contenedores y ajustes OK. Falta implementar interfaz y renderizado, con pruebas.


### Modo libre por dispositivo: primera versión (2026-11-11)
- Selector libre/automático en propiedades de página y geometría numérica independiente por objeto y dispositivo. Vista previa y pública comparten renderizador; las geometrías y contenedores se conservan al alternar.
- TypeScript OK, Vitest 350/350, build y e2e relevantes OK. Limitaciones y pendientes en `docs/CAMBIOS.md`; aún sin arrastre visual específico ni validación en teléfono físico.


### Despliegue: modo libre inicial (2026-11-11)
- Cloudflare Pages `studiolexair`, build `256c444`, despliegue `19343f0e`; pruebas de modo libre con datos simulados en dominio principal y despliegue, interacción y contenedores en despliegue OK.


### Paquete 2: galería y oferta de producto (2026-11-11)
- Primera fase: imagen principal + cuatro fotos en ficha con miniaturas y gesto táctil; precio anterior y etiquetas opcionales en producto. El carrito conserva el precio actual.
- TypeScript OK, Vitest 352/352, build y regresiones de navegador OK; catálogo público y gesto ensayados con simulación. Commit en GitHub; sin desplegar. Faltan talla/color, buscador/categorías y cuadrícula, y revisar almacenamiento de imágenes.


### Paquete 2: talla y color (2026-11-11)
- Opciones por producto, selección obligatoria en tarjeta y ficha y combinaciones separadas en carrito/pedido; productos anteriores sin cambios. Mismo precio para todas las opciones; sin inventario.
- TypeScript, Vitest 354/354, build y pruebas de navegador OK. Faltan buscador/categorías y cuadrícula automática; ver `docs/CAMBIOS.md`.


### Despliegue parcial del paquete 2 (2026-11-11)
- Cloudflare Pages `studiolexair`, build `60e76a9`, despliegue `119b3411`: galería, ofertas, tallas y colores. Pruebas de navegador con datos simulados pasaron en URL de despliegue y dominio principal. Falta buscador/categorías y cuadrícula.


### Paquete 2: buscador y categorías por página (2026-11-11)
- Búsqueda por nombre y filtro de categoría opcionales, disponibles en vista pública y prueba, solo para productos visibles de la página actual. Catálogos anteriores no cambian.
- TypeScript, Vitest 357/357, build y pruebas de navegador OK con catálogo simulado. Código publicado en GitHub; pendiente desplegar, probar móvil físico y crear cuadrícula automática.


### Paquete 2: cuadrícula automática de productos (2026-11-11)
- Nuevo objeto de página organiza los productos visibles sin duplicarlos; funciona con filtro, variantes, carrito y ficha. Al quitarlo se recuperan las tarjetas individuales.
- TypeScript, Vitest 359/359, build y regresiones de navegador OK. Los cinco apartados del paquete 2 cuentan con versiones básicas; faltan prueba física y diagnóstico de intermitencia.


### Despliegue: buscador y cuadrícula del paquete 2 (2026-11-11)
- Cloudflare Pages `studiolexair`, build `14308fe`, despliegue `a3632074`; pruebas de cuadrícula y filtros con datos simulados OK en dominio principal y despliegue; variantes OK en despliegue. Los cinco puntos del paquete 2 tienen versión básica, quedan las limitaciones indicadas en `docs/CAMBIOS.md`.


### Paquete 3: preguntas desplegables (2026-11-11)
- Nuevo objeto de hasta 10 preguntas con contenido editable y apertura nativa por clic o teclado; no cambia el FAQ estático existente.
- TypeScript OK, Vitest 361/361, build y regresiones de navegador OK con catálogo simulado. Commit publicado en GitHub; sin desplegar. Pendientes horario, contacto, compartir y reserva por WhatsApp.


### Paquete 3: horario de atención (2026-11-11)
- Objeto con siete días, franja nocturna, zona horaria del negocio e indicador abierto/cerrado por reloj del visitante. Sin días activos por defecto; no contempla festivos.
- TypeScript, Vitest 365/365, build y regresiones de navegador OK con reloj/catálogo simulados. Commit en GitHub; horario aún sin desplegar.


### Despliegue: preguntas desplegables (2026-11-11)
- Cloudflare Pages `studiolexair`, build `67a8a37`, despliegue `88d303b5`; pruebas de preguntas en dominio principal y despliegue, y de cuadrícula en despliegue, OK con datos simulados. El horario `670194a` permanece en GitHub sin desplegar.


### Despliegue: horario de atención (2026-11-11)
- Cloudflare Pages `studiolexair`, build `670194a`, despliegue `f7e023b8`; horario OK en dominio principal y despliegue, preguntas OK en despliegue, con datos y reloj simulados.


### Paquete 3: ficha de contacto (2026-11-11)
- Objeto con dirección, teléfono y correo; enlaces de llamada/correo validados y mapa externo solo al pulsar. Sin formulario ni backend.
- TypeScript, Vitest 369/369, build y pruebas de navegador con datos ficticios OK. Código en GitHub, sin desplegar; faltan compartir producto y reserva por WhatsApp.

### Despliegue: ficha de contacto (2026-11-11)
- Cloudflare Pages `studiolexair`, build `593c6bb`, despliegue `602e76b0`; ficha verificada en dominio principal y despliegue con datos simulados. Faltan compartir producto y reserva por WhatsApp.

### Paquete 3: compartir producto (2026-11-11)
- Enlace directo desde ficha pública, diálogo nativo o copia, con campo de respaldo. Respeta visibilidad del dispositivo y la caducidad del catálogo; no genera previsualización enriquecida.
- TypeScript, Vitest 369/369, build y pruebas de navegador con catálogo simulado OK. Código en GitHub, sin desplegar; queda reserva por WhatsApp y revisión por otro agente.

### Biblioteca de 12 plantillas (2026-11-11)
- Ejemplos con rutas estables por rubro, galería y carga editable mediante confirmación. Son independientes de cuentas y no modifican la caducidad de 24 h de catálogos normales.
- Una foto ilustrativa por rubro reutilizada en tres variantes, precios ficticios; fuentes de imágenes en `docs/EDITOR.md`. TypeScript, 371 pruebas, build y pruebas de navegador OK. Pendiente despliegue, prueba real y revisión de otro agente; reserva por WhatsApp sigue pendiente.

### Despliegue: biblioteca de plantillas (2026-11-11)
- Cloudflare Pages `studiolexair`, build `6209597`, despliegue `61c52087`. Las 12 rutas y compartir producto se verificaron en dominio principal y despliegue; copia/pedidos con simulación, no clientes reales. Primera prueba remota tuvo carrera al cargar fotos; corregida y repetida OK. Falta móvil físico y reserva por WhatsApp.

### Corrección de plantillas en editor (2026-11-11)
- A petición del usuario, corregidos título/subtítulo y carrito de las nuevas copias, apariencia de tarjetas con cuadrícula y contraste de controles. No se cambian borradores existentes automáticamente.
- TypeScript, 371 pruebas, build, e2e de las 12 copias y regresiones OK. Pendiente verificación en móvil físico y revisión por otro agente.

### Despliegue: legibilidad de plantillas en editor (2026-11-11)
- Cloudflare Pages `studiolexair`, build `c99302e`, despliegue `31d86461`; pruebas de 12 copias en editor OK en dominio y despliegue, galería OK en dominio y contraste OK en despliegue. Datos de prueba aislados; no se cambió ningún borrador del usuario.

### Bots: errores de red y botones (2026-11-11)
- Pruebas aisladas reprodujeron callbacks de pedidos sin respuesta y acciones abortadas por fallo al contestar Telegram; se corrigieron sin despliegue. Quedan pendientes otras comprobaciones de seguridad, planificador y moderación.

### Bots: permisos de tarjetas y registro de intentos (2026-11-11)
- Las acciones de pedidos exigen chat y emisor administrador, registran el intento antes del cambio y no afirman éxito si no se modificó una fila. Se limita la tasa recibida por botón. Pruebas aisladas 7/7; sin despliegue.

### Bots: formato LEX (2026-11-11)
- Validación de código ajustada al formato hexadecimal de la base; prueba regresiva y pruebas de bot 8/8 con servicios simulados. No desplegado; queda revisar la privacidad de consulta COT.

### Bots: bloqueo del planificador preparado (2026-11-11)
- Se reprodujo doble envío por ticks concurrentes y se preparó exclusión persistente, migración sin aplicar y pruebas simuladas 10/10. Falta prueba con base real aislada, recuperación operativa y autorización para despliegue.

### Bots: moderación y levantamiento de restricciones (2026-11-11)
- Se preparó `/levantar ID` exclusivo del chat administrador, con auditoría de intento y permisos generales del grupo. Avisos ya no afirman borrado/restricción fallidos. Pruebas simuladas 14/14; falta prueba real y despliegue autorizado.

### Bots: informe de revisión (2026-11-11)
- `INFORME-BOTS.md` recoge errores, correcciones, pruebas, propuestas y decisiones. Total 387 pruebas y comprobación Deno OK con servicios simulados; migración no aplicada y bots no desplegados.

### Bots: verificación real de solo lectura (2026-11-11)
- Con autorización se consultaron Supabase y Telegram sin modificar datos: función y cron activos, bot de pedidos y webhook configurados, rutas sin secreto rechazadas. Token del agente no descifrable con el rol disponible; pruebas reales de escritura y despliegue aún sin autorizar.

### Bots: verificación de ambas identidades (2026-11-11)
- Consultas de solo lectura confirmaron ambos bots y sus webhooks. Una credencial adicional fue rechazada; no se modificaron claves ni datos. Faltan pruebas reales con efectos en entorno aislado.

### Bots: pruebas reales controladas (2026-11-11)
- Con autorización se realizaron escrituras sintéticas y limpieza verificada en Supabase y D1, concurrencia real con clave única, y mensajes/editados de prueba al chat administrativo desde ambos bots. Dos botones sin cambios esperan confirmación del titular. Auditoría de pruebas conservada; no se alteraron datos de clientes ni webhooks.
- 387 pruebas, TypeScript, build y Deno check OK. No se desplegó: falta validar migración/tick completos en aislamiento y pruebas de grupo.

### Bots: privacidad COT preparada y probada (2026-11-11)
- La consulta pide folio y cuatro últimos dígitos y utiliza la RPC existente; no registra los valores en auditoría. Pruebas locales con base real y datos sintéticos limpiados, más 393 pruebas, TypeScript, build y Deno check correctos.
- Sin desplegar: la versión completa requiere migración y evaluación del lock de tick; producción aún permite consulta solo con folio. Ver detalles y pendientes en `INFORME-BOTS.md`.

### Bots: despliegue y migración (2026-11-11)
- Por instrucción del titular, migración de lock aplicada tras ensayo revertido y función `telegram-agent` publicada como versión 10. RLS y permisos verificados; endpoints sin secreto 403, cron activo, sin lock ni trabajos vencidos al comprobar. Build remota y pruebas locales previas correctas; ambos webhooks sin pendientes ni errores.
- Pendiente confirmar flujo COT en Telegram real ; siguen vigentes el riesgo de lock persistente tras caída y la ausencia de garantía de entrega exactamente una vez. Ver `INFORME-BOTS.md`.

### Remediación integral de auditoría y despliegue completo (2026-11-16)
- Precios unificados en código, SQL y los 6 PDF (`36.000 / 45.000 / 54.000 / 68.500 CUP`) con distintivo «Más popular» únicamente en `Web Avanzada`.
- Limpieza de módulos huérfanos en frontend (`FormPage`, `DeliveryPicker`, `botScenarios`, `vercel.json`) y ruta `/formulario` en `sitemap.xml`, manteniendo `web_orders` y `web_delivery_zones` en la base de datos.
- Configuración de Supabase Auth en `studiolexair.ddns.net` con confirmación de correo (`mailer_autoconfirm = false`, `detectSessionInUrl: true`, `emailRedirectTo`).
- Endurecimiento SQL (`migration_audit_fixes.sql`), lock con TTL de 120 s (`acquire_bot_tick_lock`) en `telegram-agent`, purga D1 paralela + timeout 20 s en `catalog-links`/`catalog-purge`, y optimización del bundle (`manualChunks`, imports dinámicos de `canvasCards`, SW sin `AdminPage`, `vitest@4.1.12` sin vulnerabilidades).
- Despliegue ejecutado en GitHub (`main`, protección y Dependabot), Supabase (SQL, Auth y Edge Functions) y Cloudflare Pages (`studiolexair.ddns.net`).

### Rediseño editorial limpio, sin preloader y jerarquía directa (2026-11-16)
- Diseño editorial claro (`#ffffff` / `#f8fafc`, texto `#0f172a`, acento azul `#0b5ed7`, modo oscuro sobrio sin brillos) en las 8 hojas CSS.
- Eliminado `Preloader`, `imagePreload` y activos oscuros `hero-devices-*`; nuevas ilustraciones planas transparentes (`portal-colab.webp`, `portal-embajadores.webp`, `panel-central.webp`) y `og-image.jpg` claro.
- Copy recortado en portada, servicios, proceso (sin referencia al antiguo formulario inicial), condiciones, FAQ, planes y resumen; herramientas de `/planes` agrupadas en pestañas y acceso/panel en cabeza en `/colaboradores` y `/embajadores`.
- Regenerados los 6 PDF en `public/docs/*.pdf` y validado con `tsc`, `vitest` (366/366) y `vite build` antes del despliegue en `main` y `studiolexair.ddns.net`.
- Corregido desajuste visual en `ComparisonVisual` (`.cmp__row`, `.cmp__phone`, `.cmp__item`, `.cmp__tag`) junto a `.cta-banner`, `.portal-head__actions` y `.biz-preview__mark`, y redesplegado en `main` y `studiolexair.ddns.net`.
- Gamificación de Embajadores: emblemas vectoriales de los 5 rangos (`RankEmblem`), icono de dinero CUP (`CupMoneyIcon`), nueva ilustración `ascenso.webp` transparente con podios e insignias, tabla de rangos alineada en portada y simulador interactivo de ascenso con barra XP y cálculo acumulado en portada y `/embajadores`. Validado con `tsc`, `vitest` (368/368), `vite build` y redespliegue live.
- Refinamiento UX/visual completo: ilustración editorial en Hero (`hero-editorial.webp`), reordenamiento de `Repository` tras `Plans` y nueva barra de búsqueda/filtros, mini vistas animadas en `ComparisonVisual`, orden visitante/embajador en `/embajadores` con acceso al final para visitantes, pasos interactivos `paso-1..3.webp` en «Cómo funciona», logo Transfermóvil y EnZona en «Método de pago», recorrido automático interactivo en «Seguimiento de tu cliente», ilustraciones dedicadas `fase-1..4.webp` en `/proceso` y pie global rediseñado sin solapamientos en móvil. Validado con `tsc`, `vitest` (370/370) y `vite build`.

### Modal editorial de actualización PWA (2026-11-17)
- El aviso de nueva versión pasa a ser un modal centrado con ilustración, resumen de tres mejoras y controles «Actualizar ahora» / «Ahora no». Incluye cierre con Escape y fondo, gestión de foco y diseño adaptado a móviles y tema oscuro; los avisos de instalación y conexión siguen aparte.
- Verificación local: TypeScript, build y 374/374 pruebas Vitest; prueba E2E en Chromium headless para escritorio y anchos de 320–1280 px, cierre del modal y envío de `SKIP_WAITING` aprobada.
- Desplegado en Cloudflare Pages desde `main` (commit `4432711`); respuestas `HTTP 200` verificadas en portada, `/faq`, imagen y service worker. El CSS servido incluye los estilos del modal.
- Añadida ilustración dedicada `/brand/update-modal.webp` para el modal PWA en lugar de reutilizar `hero-editorial.webp`, proporción más cuadrada (`490 px`) y estado giratorio «Actualizando…» al aplicar la actualización.
- Retirado `EnZona` de `/embajadores`, `PAYOUT_METHODS` y validaciones (`Tarjeta CUP` y `Transfermóvil` únicamente).
- Añadidas ilustraciones planas `.webp`, animaciones e interactividad a `/servicios` (`servicios/*.webp`, recorridos por tarjeta y explorador de capacidades), `/condiciones` (`condiciones/{acuerdo,propiedad}.webp`, simulador de pagos con precios en vivo y simulador de reglas) y `/resumen` (cifras vivas, selector de servicios, tarifas en vivo, stepper de 5 pasos).
- Corregida la vista previa vacía de PDF en `/resumen` (bloqueada por `X-Frame-Options: DENY` en `_headers` y limitada por datos estáticos): incorporada vista previa interactiva `.doc-sheet` (clara/oscura) y exportador PDF 1.4 en cliente (`src/lib/livePdf.ts`) sincronizado en vivo con `web_plans`, `web_projects` y `web_site_settings`, más excepción `/docs/*` en `public/_headers`. Verificado con `tsc`, `vitest` (39/39 archivos, 378/378 pruebas) y `vite build`.
- Ampliadas las ilustraciones de «Qué desarrollamos» en `/resumen` (`152 px` en tarjetas y `112x82 px` en detalle) y añadido **PequeModas-Juguetería** (`https://pequemodas.vercel.app/`) con captura `public/portfolio/pequemodas-desktop.webp` en el respaldo, esquema SQL y tabla en vivo `web_projects` de Supabase.
- Renovado `/admin` con barra lateral izquierda colapsable por botón hamburguesa, nuevo panel `Resumen` con 4 KPIs y últimos prospectos, buscadores/filtros, edición en línea de proyectos, exportación CSV de prospectos y control activar/pausar embajadores.
- Duplicadas (`x2`) las comisiones de los 5 rangos oficiales de embajadores (`6.000 / 7.000 / 8.000 / 9.000 / 10.000 CUP`) en frontend y SQL (`migration_embajadores_tiers_config.sql`), conectadas a `web_site_settings` (`ambassador_tiers`) y editables en vivo desde `/admin` (`RankTiersEditor`). Validado con `tsc`, `vitest` (`381/381`), `vite build` y pruebas SQL en producción.
- Integrado oficialmente el proyecto **AVS · Segundo Espacio en Android** (`https://studiolexair.ddns.net/avs/`) con sus activos (`public/avs/`, `public/downloads/AVS-1.1.0-release-signed.apk`, `public/portfolio/avs-desktop.webp`), reglas `/avs/*` y `/downloads/*` en `_headers`, bypass en `sw.js`, entrada en `sitemap.xml`, `FALLBACK_PROJECTS` (`repo.ts`), `supabase_schema.sql` y tabla en vivo `web_projects` de Supabase.


## 2026-11-17 — Lexair Download en ruta propia
El usuario solicita `studiolexair.ddns.net/lexairdownload`. Se prepara la integración modular de la web en la ruta dedicada del sitio principal sin modificar pagos, autenticación ni datos. Typecheck, pruebas y build correctos; vista previa Cloudflare y navegador comprobados. Publicado y verificado en https://studiolexair.ddns.net/lexairdownload/; portada y ruta /avs/ comprobadas.
- Completada la integración de **Lexair Download** (`https://studiolexair.ddns.net/lexairdownload/`) dentro del portafolio oficial: captura `public/portfolio/lexairdownload-desktop.webp`, reglas `/lexairdownload/*` (`SAMEORIGIN`) en `public/_headers`, metadatos SEO en `lexairdownload/index.html` y `public/sitemap.xml`, `FALLBACK_PROJECTS` (`repo.ts`), `supabase/supabase_schema.sql` y tabla en vivo `web_projects` (`sort_order: 8`).

### Panel `/admin`: formularios, Deshacer en rangos, menú PC hover y `Bases y límites` (2026-11-17)
- Corregido el estilo visual de `Clientes` (`Propuestas`, `Tickets`, `Vínculos`) y formularios de `/admin` con campos unificados y cuadrícula responsiva.
- Añadido `Deshacer` (hasta 30 pasos) y `Descartar` en `Embajadores > Rangos y comisiones` conservando exactamente los 5 rangos oficiales.
- Barra lateral inteligente: en PC con ratón arranca colapsada solo con iconos y se despliega al pasar el cursor (sin desplazar las tablas; hamburguesa para fijar/soltar); en Android y pantallas táctiles mantiene el botón hamburguesa.
- Desplegada la Edge Function `admin-infra-metrics` (autenticada por JWT + rol `ADMIN` con secreto `INFRA_SB_PAT`) y nueva sección `Bases y límites` con tablas de Supabase, los 10 shards Cloudflare D1, inspección de detalle por tabla/base, consumo de disco/peticiones/ancho de banda y límites reales del plan Free de ambas plataformas.

### Sistema centralizado de anuncios multi-proyecto (`web_ads` + `ads.js` + `/admin > Anuncios`, 2026-11-17)
- Aplicada `supabase/migration_web_ads.sql` en producción: tabla `public.web_ads`, RPC segura `record_ad_event` y bucket público `ads-media` (15 MB máx.).
- Implementado módulo `/admin > Anuncios` (`src/admin/AdsAdmin.tsx`) con subida a Storage o URL externa, soporte de imagen/GIF/vídeo, vista previa en vivo, carga rápida de proyectos, selector por proyecto (`Todos` o específicos), ajustes anti-molestia por anuncio y generador de snippet de 1 línea (`https://studiolexair.ddns.net/ads.js`).
- Integrado renderizador no intrusivo `<SiteAds />` en StudioLexair principal y `<script src="/ads.js" ...>` en `/avs/` y `/lexairdownload/`, con `Cross-Origin-Resource-Policy: cross-origin` para `/ads.js` y `media-src` en `public/_headers`.

### Ads v2: alcance único, anti-repetición, Edge Function `ads-feed` y limpieza `/admin` (2026-11-17)
- Limpiados los registros de prueba en `web_leads` (6) y `web_quotes` (9 `"Prueba"`), conservando intacta la cotización real `COT-2026-2U728W` (`Airien Yolexis Rojas Roque`).
- Aplicada `supabase/migration_web_ads_v2.sql` y desplegada la Edge Function pública `ads-feed`: mide **personas alcanzadas** (`unique_users` / `unique_clicks`), evita repetir el mismo anuncio a la misma persona entre visitas y proyectos (`frequency_mode` + `web_ad_reach` + huella SHA-256 sin guardar IPs en claro), usa `keepalive: true` para no perder clics y ofrece API JSON (`GET`/`POST`) para proyectos fuera del repo sin `ads.js`.
- Rediseñado `/admin > Anuncios` con tarjetas de iconos, menos texto, auto-refresco al volver al panel y pestañas de integración (`Web 1 línea` / `Apps API JSON` / `Estado`).

### Plataforma v2: pilares 1–6 y ecosistema completo (2026-11-17)
- Aplicada `supabase/migration_platform_v2.sql` y desplegadas `app-updates`, `ads-feed`, `catalog-links` y `telegram-agent` en producción (`ywrspyrplgwxkwdboaiz`), más cron diario `studiolexair-health-check` (`0 13 * * *`).
- Activada conversión en 1 clic desde `Prospectos` y `Cotizaciones` hacia `Contratos` y `/para/:slug`, creación inmediata de anuncio tras publicar proyecto, importador CSV/WhatsApp + vista móvil `390 px` + comparativa 24h vs permanente + comprobación de `/slug` y envío directo a StudioLexair desde `/editor`, y demos coincidentes / casos `Antes → Después` en `/planes` y `/portafolio`.
- Incorporado generador de historias `9:16` con QR para embajadores, simulador por mezcla de planes y barra opcional de reto mensual en `/admin` (5 rangos base intactos); Ads v3 (`A/B` 50/50, dispositivo/idioma, desglose por proyecto, QA `?ad_preview=` y reinicio de prueba); contadores y `SHA-256` en `/avs/`, seguimiento honesto de interés en `/lexairdownload/`, auditoría administrativa y recordatorios diarios en Telegram y `/admin > Resumen`.

### Panel dedicado de embajadores (`/embajadores/panel`, 2026-11-17)
- Separado el dashboard de embajadores de la página pública `/embajadores` hacia su propia ruta dedicada `/embajadores/panel` (sin cabecera/pie públicos y `noindex`, con la misma barra lateral inteligente que `/admin`: `Resumen`, `Enlace y Kit 9:16`, `Referidos`, `Rangos y simulador` y `Datos de cobro`).
- Al iniciar sesión o completar el registro de tarjeta/teléfono en `/embajadores`, el usuario pasa automáticamente a `/embajadores/panel`, y `/embajadores` conserva un puente directo limpio cuando la sesión ya está activa.

### Verificación real de proyectos en Anuncios + corrección visual `/admin` (2026-11-17)
- Reemplazado el estado estático en `/admin > Anuncios > Conectar proyectos > Estado` por verificación real vía `ads-feed?op=verify` + `web_ad_project_pings` (`migration_ads_verify.sql`), combinando inspección de HTML/bundles JS en producción con tráfico y pings reales de cada sitio o app.
- Corregidos los iconos faltantes en `Icon.tsx` (`activity`, `filter`, `sliders`, `layout`, `zap`, `checkCircle`, `upload`, `trash`), el ancho completo de la tabla `Campañas` (`.adm-ads-form-grid` vs. `.adm-ads-grid`) y el contraste de `.adm-status-pill` (`is-ok`, `is-ready`, `is-muted`, `is-err`).

### Panel dedicado de colaboradores (`/colaboradores/panel`, 2026-11-17)
- Integrado el dashboard independiente `/colaboradores/panel` (sin cabecera/pie públicos y `noindex`, con la misma barra lateral adaptable que `/admin` y `/embajadores/panel`: `Resumen`, `Analíticas`, `Kit QR`, `Estado y entrega`, `Ajustes y mejoras` y `Vincular proyecto`).
- Al iniciar sesión o entrar a `/colaboradores` con sesión activa, redirige automáticamente a `/colaboradores/panel`, manteniendo `/colaboradores#como-empezar` accesible con puente directo cuando el usuario consulta la guía.

### Pantalla de carga editorial, reseñas verificadas en portada y mejoras de confianza/catálogo (2026-11-17)
- Aplicada `supabase/migration_reviews.sql` en producción (`web_reviews` + RPC `submit_verified_review` exclusiva para usuarios autenticados de StudioLexair, con rol verificado automáticamente en base de datos).
- Añadido `<ReviewsSection />` en `LandingPage.tsx` (`/#resenas`), franja en vivo `TrustStrip`, sección de garantías `#garantias`, acceso `Dejar reseña` desde `/colaboradores/panel` y `/embajadores/panel`, y pestaña de moderación `Reseñas` en `/admin > Clientes`.
- Incorporada pantalla de carga animada `<PageLoader />` (una vez por pestaña en portada/públicas), precarga `fetchPriority="high"` de `hero-editorial.webp`, filtros y buscador en `/catalogo/plantilla`, llamada bajo `Repository` y demostraciones enriquecidas en las 12 plantillas (`productFilters`, badges `oferta`/`nuevo`, precio tachado, ventajas y horario).

### Modal de actualización dinámico y pantalla de carga de 4 s en cada recarga (2026-11-17)
- Añadido `/release-notes.json` (`no-store`) y lectura en tiempo real desde `PwaStatus.tsx` para renovar automáticamente los textos del cartel de actualización sin repetir mensajes antiguos de versiones anteriores.
- Ajustado `<PageLoader />` para mostrarse en cada carga o recarga del sitio durante un mínimo de 4 segundos con doble anillo giratorio, halo y progreso por etapas.

### Plataforma v3: UX/CRO, SEO por rubro, portales v2 y operación en tiempo real (2026-11-17)
- Aplicada `supabase/migration_platform_v3.sql`, actualizados `ads-feed` (`target_paths`) y `telegram-agent` (registro de latencia e historial diario en `web_health_checks`), y añadida la función `functions/r/[code].ts` para enlaces sociales de embajadores (`/r/EMB-XXXXXX`).
- Integrados `RoiCalculator` y `CurrencySwitch` en `#precios`, chips de rubro en portada, rutas `/webs-para/:rubro`, JSON-LD estructurado, buscador rápido `Ctrl+K`, esqueletos de carga, tooltips en comparativa, barra móvil inferior, configurador guiado en 3 pasos, `/para/:slug` mejorado, informe PNG mensual y aprobación de fases en colaboradores, Top 3 + guiones de embajadores, barras CTR A/B en anuncios y alertas Realtime + exportaciones CSV/JSON en `/admin`.

### Integración de Stock Desk 2 en Studio Lexair (`/stockdesk`, 2026-11-17)
- Aplicada `supabase/migration_stockdesk.sql` en `ywrspyrplgwxkwdboaiz` (`stockdesk_enabled`, `stockdesk_access_status`, `web_stockdesk_snapshots` con RLS y `web_projects.slug = 'stock-desk'` embebible en `/stockdesk`).
- Integrada la app completa de `StudioLexair/Stock-Desk-2/app/` en `public/stockdesk/app/` con verificación obligatoria de colaborador/admin (sin acceso gratuito online), respaldo en nube y conexión a `/admin > Anuncios` (`stock-desk` / `stockdesk`).
- Añadida la vista `/stockdesk` (`StockDeskPage.tsx`), enlace en `/colaboradores/panel`, interruptor por cliente en `/admin > Clientes`, reglas CSP en `public/_headers`, exclusión PWA en `public/sw.js` y preservación intacta de `/avs/` 1.5.0 (`9a1696d6`) durante el despliegue.

### Unificación StockDesk v1, firma dual en comprobantes y retiro de landing antigua (2026-11-17)
- Implementada firma caligráfica vectorial de Studio Lexair (`Yolexis · Studio Lexair`) + logotipo en cabecera y sello no solapado en `comprobante-*.png` (`src/lib/contractCanvas.ts`, `src/components/SignContract.tsx`).
- Migrado el contenido comercial de `stockdesk-lexair.vercel.app` (planes en CUP *Esencial/Profesional/Negocio*, FAQs, flujo offline en desarrollo y formulario de consulta) a `/stockdesk` bajo el nombre unificado **StockDesk** (`slug: 'stockdesk'`), eliminando referencias a `Stock Desk 2`.
- Aplicada `supabase/migration_stockdesk_v1_unify.sql` (deduplicación segura de reintentos en `record_ad_event` + normalización `stockdesk` preservando campañas/métricas), desplegada `ads-feed` (`no-store` + resolución HTTPS de medios + normalización `stockdesk`), añadidas cabeceras CORS en `/portfolio/*` y `/brand/*` + `X-Frame-Options: DENY` en `/stockdesk/app/*`, preservado `/avs/` `1.5.0` en Cloudflare Pages y eliminado `stockdesk-lexair` (`prj_h2M74YtRJEUPiswxqFFHzTpRTYkt`) en Vercel.

### Actualización rápida, protección uniforme en `/admin` y sistema anticlonación (2026-11-17)
- Activada detección inmediata de nuevas versiones (`__APP_VERSION__` + `/release-notes.json` sin caché + `reg.update()` en foco/visibilidad/red/30s) con `<PwaStatus />` global en `AppRoutes` y aviso único por versión.
- Eliminadas las exenciones de `/admin` y `/colaboradores` en `ContentGuard` y CSS (`selectstart`/`copy`/`cut`/`contextmenu`/`dragstart`/`user-select: none` aplicados en toda la web, `/admin`, portales, `/stockdesk/app/` y `/lexairdownload/`).
- Añadidos `functions/_middleware.ts` (bloqueo de archivadores/clonadores como `SaveWeb2Zip`/`HTTrack`/`SiteSucker`, rutas fuente/`.map` y hotlink de `/assets/*` con `X-Robots-Tag: noarchive`) y `src/lib/antiClone.ts` (bloqueo de ejecución en dominios no autorizados o `file://` y limpieza de metadatos en `vite.config.ts`).

### StockDesk como página de producto directa, acceso limitado de 3 meses y corrección global de CSS (2026-11-17)
- Movida `/stockdesk` a ruta propia fuera de `<Layout />` con cabecera/pie dedicados de **StockDesk**, vista interactiva de módulos (`Inventario`, `Ventas`, `Reportes`) en lugar de captura/previsualizador y preservación de `<SiteAds projectSlug="stockdesk" />`.
- Aplicada `supabase/migration_stockdesk_collaborator_90d.sql` en `ywrspyrplgwxkwdboaiz` (`stockdesk_expires_at`, 90 días gratis para colaboradores desde la activación, `has_stockdesk_access()`, `stockdesk_access_status()`, gestión en `/admin > Clientes` y control en `/stockdesk/app/`), dejando documentado que las claves de firma y base de datos propia de StockDesk viven aisladas en `stockdesk-app-lexair` / `stockdesk-consola-lexair`.
- Corregidos estilos faltantes en toda la plataforma (`src/styles.css` + `src/admin/AdsAdmin.tsx` + `src/components/StockDeskPage.tsx`): `.field select`, `<select>`, `.badge`, `.tag`, `.grid-2`/`.grid-3`/`.grid--2`/`.grid--3`, `.btn-primary`/`.btn-outline`/`.btn-sm`, `.adm-tabs`, `.adm-tab`, `.adm-alert`, `.adm-form-stack`, `.adm-empty` y `.adm-card__head`.

### Contraste en botones presionados y sistema de mapeo funcional de controles (2026-11-17)
- Corregida la regla `.tool-tabs .seg__btn` en `src/polish.css` (y reforzados `.seg__btn`, `.espejo__pick .seg__btn`, `.repo-filter`, `.btn--*`, `.adm-nav__item`, `.adm-tab` y `.sd-showcase__tab`) para eliminar el estado blanco sobre blanco en botones activos/presionados y conservar contraste alto en hover, active y selección.
- Creado el sistema de mapeo funcional de controles (`src/lib/controlMap.ts` + `src/components/ControlMapModal.tsx`) integrado en la web pública (`Layout.tsx`), herramientas (`/planes`), `/admin`, `/colaboradores/panel`, `/embajadores/panel` y `/stockdesk`, con ejecución directa, atajos personalizables, protección contra colisiones/teclas reservadas y actualización en `public/release-notes.json` (`2026.11.17-controles-y-contraste`).

### Configuración en Más (`/configuracion`), tokens multi-equipo y descargas StockDesk (2026-11-17)
- Reubicados los botones de controles fuera de la cabecera superior hacia **Más -> Configuración** (`/configuracion` con `<ControlMapPanel />`, selector de tema y comprobación de actualizaciones) y hacia la sección lateral de ajustes en `/admin`, `/colaboradores/panel`, `/embajadores/panel`, pie de `/stockdesk` y menú de `/stockdesk/app/`.
- Aplicada `supabase/migration_stockdesk_tokens.sql` en `ywrspyrplgwxkwdboaiz` para soportar planes `esencial`/`profesional`/`negocio` (`2/6/11` equipos), emisión/activación/revocación de tokens `SDK-XXXX-XXXX-XXXX` con huella SHA-256, control desde `/admin > Clientes` y manifiesto PWA en `/stockdesk/app/`.
- Ejecutado `verificar-prototipo.yml` (`alcance: "cliente"`, run `#44077849300`) en `StudioLexair/stockdesk-flutter` sin modificar su repositorio; publicados `stockdesk-cliente-arm64-ensayo.apk` (`41,56 MiB`) y `stockdesk-cliente-windows-x64-ensayo.zip` (`15,26 MiB`) en `StudioLexair/stockdesk-releases` (`ensayo-2026-11-17`) y enlazados en `/stockdesk#descargas-stockdesk` junto a `/stockdesk/app/` (PWA) y `https://stockdesk-cuenta-lexair.vercel.app/cuenta` (`.licencia` `ES256`/`SDL1`).

### Blindaje Service Worker v3, reseñas con rango y pantallas de error (2026-11-17)
- Resuelto el fallo de importación dinámica entre despliegues (`sw.js:119` y `TypeError: error loading dynamically imported module` en `/embajadores` y `/colaboradores`): `public/sw.js` valida `content-type` en `/assets/` y usa `no-cache` al navegar; `src/lib/lazyRetry.ts` + `src/App.tsx` limpian cachés obsoletas y recargan con control anti-bucle de 15 s.
- Aplicada `supabase/migration_reviews_v2.sql` en `ywrspyrplgwxkwdboaiz` (`ambassador_rank`, `ambassador_tier_name`, `verified_account`, trigger `web_referrals_sync_review_rank_tg` y backfill de `Yolexis` a `Rango 1 · Inicial`), con rediseño visual de tarjetas, sello de cuenta verificada e insignias de rango en `/#resenas` y `/admin > Clientes`.
- Rediseñadas `ErrorState`, `NotFoundPage`, `LoadingState`, `.portal-note` y `.adm-alert` para mostrar causa comprensible, pasos de recuperación, botón `Actualizar y recargar` y contraste legible en ambos temas (`public/release-notes.json` -> `2026.11.17-sw-resenas-errores`).

### Desbloqueo directo por Token SDK en caja y oferta para todo negocio en StockDesk (2026-11-17)
- Aplicada `supabase/migration_stockdesk_machine_unlock.sql` en `ywrspyrplgwxkwdboaiz`: `stockdesk_activate_machine_token()` desbloquea cajas/equipos directamente con `SDK-XXXX-XXXX-XXXX` sin requerir credenciales del titular, y `stockdesk_machine_status()` valida estado activo y revocación en servidor.
- Añadida pestaña visible **Token SDK (Caja)** en `/stockdesk/app/` (`licencia.js`, `studiolexair-cloud.js`) y en `/stockdesk` (`StockDeskPage.tsx`) para pegar `SDK-XXXX-XXXX-XXXX`, mostrando de forma explícita los planes **Esencial/Profesional/Negocio** para todo tipo de negocio frente a los **3 meses gratis** de colaboradores Studio Lexair; corregida además la lectura de tokens/equipos en `src/lib/stockdesk.ts` y `settings.js`.

### Sincronización automática Madre ↔ Cajas y unificación visual de `/stockdesk` (2026-11-18)
- Aplicada `supabase/migration_stockdesk_sync.sql` en `ywrspyrplgwxkwdboaiz` (`stockdesk_sync_pull`, `stockdesk_sync_push`, `stockdesk_sync_child_sale` idempotente por `sync_uid`). La Máquina Madre publica catálogo/precios automáticamente y las cajas Token SDK descargan cambios y devuelven ventas al inventario compartido incluso recuperando cola offline.
- Rediseñado `/stockdesk` (`StockDeskPage.tsx` + `src/styles.css`) con la paleta naranja/pizarra de StockDesk, acceso ordenado sin desbordes y cabecera de una fila en escritorio con menú hamburguesa limpio en pantallas estrechas/móviles (`< 1040px`).

### Web visual de StockDesk y Dashboard Administrativo `/stockdesk/panel` con Árbol y Tokens con ojo (2026-11-18)
- Aplicada `supabase/migration_stockdesk_tree_links.sql` en `ywrspyrplgwxkwdboaiz` (`parent_device_id`, `rope_label`, `stockdesk_set_device_link`) y creada ruta dedicada `/stockdesk/panel` (`StockDeskAdminDashboard.tsx`) fuera del POS `/stockdesk/app/`.
- `/stockdesk` renovado con ilustraciones propias (`/brand/stockdesk/*.webp`), menos texto técnico, simulador interactivo, acordeón FAQ y salto directo al Dashboard Administrativo cuando detecta cuenta verificada; el dashboard incluye bóveda de tokens ocultos con ojo + copiar y árbol interactivo Semilla Madre ↔ Cajas con sogas editables y Kardex en vivo.

### Menú hamburguesa con panel deslizante y configuración modal aislada por aplicación (2026-11-18)
- Corregido el solapamiento del menú lateral en `/stockdesk/app/` sustituyendo la barra `hover:w-52` por una barra superior limpia con botón hamburguesa (`#sd-pos-burger`) y panel deslizante (`#sd-pos-drawer`) disponible en PC, tablet y móvil; mismo panel lateral deslizante añadido a `/stockdesk` y `/stockdesk/panel`.
- Eliminadas las redirecciones a `/configuracion` desde StockDesk POS (`components-layout.js`, `settings.js`), `/admin`, `/colaboradores/panel` y `/embajadores/panel`; ahora cada aplicación abre su propio modal de Configuración y Controles dentro de sí misma (`ControlMapModal` con pestaña de ajustes propios en React y `#sd-controls-modal` en StockDesk POS), conservando `/configuracion` exclusivamente en la plataforma principal de Studio Lexair (`Más → Configuración`).

### Restauración de `/stockdesk/app/` y preservación de AVS `1.9.0` (2026-11-18)
- Detectado que el despliegue `353bb444` (publicación directa de AVS `1.9.0`) había omitido `public/stockdesk/app/`, haciendo que `/stockdesk/app/` cayera en el fallback SPA `/* /index.html 200` (`Error 404` / bloqueo de acceso).
- Blindados `_redirects` (`/stockdesk/app -> /stockdesk/app/ 301`), `_headers` (`no-cache, must-revalidate` para el HTML de `/stockdesk/app/`), `sw.js` (`NAV_TIMEOUT_MS = 8000`, exclusión explícita de apps independientes) y `App.tsx` (`StaticAppBridge`), desplegando conjuntamente `/stockdesk/app/` y `AVS 1.9.0`.

### Fin del bucle en pantalla de carga, logotipo incrustado y `POS_CACHE` offline-first (2026-11-18)
- Tras el despliegue externo `8c1b5c7a` (AVS `2.0.0`) que volvió a omitir `/stockdesk/app/`, `StaticAppBridge` recargaba en bucle impidiendo que cargara el logotipo; corregido `StaticAppBridge` (verificación previa con `manifest.webmanifest` y tope de un intento), incrustado `logo-square-256.webp?inline` en `PageLoader` (omitido sobre `/stockdesk/app*`), añadida caché offline-first aislada `POS_CACHE` en `sw.js` y preservado AVS `2.0.0` completo.

### Restauración junto a AVS `2.1.0` y limpieza de advertencias en consola (2026-11-18)
- El despliegue externo `809f1b1e` (AVS `2.1.0`) copió los `.js`/`.css` pero volvió a omitir `/stockdesk/app/index.html` y `/stockdesk/app/manifest.webmanifest`. Restaurado `/stockdesk/app/` íntegro junto con AVS `2.1.0`, eliminados los `<link rel="preload">` globales de `index.html` que daban avisos en otras rutas y reforzado `clearOfflineAndOpen` en `src/App.tsx`.

### Menú estricto por permisos y edición de permisos de roles en StockDesk POS (2026-11-18)
- Unificado el control de permisos entre `router.js`, `components-layout.js` y `users-management.js` (`Router.DEFAULT_ROLES` y `Router.canAccessRoute()`): el rol `Cajero` deja de mostrar `Notificaciones`, `Dashboard Administrativo`, accesos de `Ajustes` y atajos fuera de sus permisos mientras el Administrador no se los autorice explícitamente desde `Usuarios → Roles → Editar permisos` (`UsersManagement.editRole`).

### Aislamiento de StockDesk en su propia BD, gestor en `/admin` y descuentos en vivo (2026-11-18)
- Migrada toda la operativa comercial y POS de StockDesk hacia su proyecto Supabase dedicado (`bfuywgwaabzigghhonyq · stockdesk-licencias`) mediante `stockdesk-pos-sync` y el puente admin `stockdesk-admin-bridge`.
- Creado en `/admin` el módulo separado `Apps conectadas (DB aparte) → App StockDesk` para editar los 6 planes CUP, precios USD, campañas/cupones de descuento con contador regresivo, pedidos/licencias e importación aislada de datos POS sin mezclar tablas con Studio Lexair.
- Actualizados `/stockdesk`, `/stockdesk/panel` y `/stockdesk/app/` (`?v=1003`) para consumir en vivo precios, promociones, cupones y sincronización desde la BD de StockDesk.


## 2026-12-01 · Bazar: publicación canónica y repositorio propio
- El usuario corrigió el enlace: `bazarmenu.pages.dev`, con No-IP `bazarmenu.ddns.net` apuntando al mismo. No se debe cambiar por `bazar-menu-oficial.pages.dev` ni confundirlo con `bazar.ddns.net`.
- Creado el repositorio privado `StudioLexair/bazarmenu` para conservar todo el código y el historial de avances; README específico y documentación de infraestructura añadidos. Se mantiene el código histórico compartido sin ejecutarlo en el arranque independiente de Bazar.
- Publicada y verificada la aplicación independiente sobre el proyecto Pages `bazarmenu`: despliegue `4ce54963-c0ac-407f-ab0a-cf4951adccc9`. Ambos dominios devuelven 200 con el núcleo oficial nuevo y no contienen conexiones a los Supabase de Studio/StockDesk en el runtime.
- Por pertenecer el nombre Pages a la cuenta anterior, D1 permanece en la cuenta oficial y los endpoints administrativos usan un relay servidor a servidor con autorización del administrador. Verificados 10/10 bindings, soporte aislado y auditoría en D1.
- 581 pruebas en 74 archivos, TypeScript, build y navegador correctos; paridad de datos reales preservada y datos temporales de QA retirados. Infraestructura antigua retenida sin reimportación automática. Sin cambios de facturación ni activación de R2.

## 2026-12-01 · Preferencia operativa: GitHub Actions
- El propietario solicita que las pruebas se ejecuten en GitHub Actions y que el repositorio Bazar sea público.
- Configurado CI en push, pull request y ejecución manual, con permisos de lectura, actions fijadas por SHA y pruebas de producción de solo lectura.
- No se publican credenciales del workspace ni respaldos de migración. La publicación del código no modifica la infraestructura ni los saldos.
