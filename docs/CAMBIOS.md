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


## 2026-11-11 · Prueba real del flujo de catálogo · agente: Arena
- **Qué cambia:** se añade `tests/e2e/test-catalog-ui.mjs`, prueba de solo lectura parametrizada con `CATALOG_TEST_URL`. Se creó, con autorización del usuario, una cuenta separada de prueba y un catálogo temporal real, sin modificar la cuenta existente.
- **Verificación real:** inicio de sesión y publicación desde el editor en producción, enlace `/catalogo/lexair-prueba-cf9258c9de` con respuesta 200; duración registrada aproximadamente 24 h. El test comprueba escritorio y móvil emulado, añadir producto, abrir carrito y ausencia de desbordamiento móvil y errores de página. Capturas en `/home/user/studiolexair-evidencias/`. La primera versión de la prueba buscaba un texto incorrecto en el carrito; se corrigió al texto real «Tu carrito» y se volvió a ejecutar.
- **Limitaciones:** no se ha probado aún renombrar ni invalidar enlaces reales, tampoco en teléfono físico. La cuenta de prueba permanece creada; el catálogo es temporal. Las capturas están fuera del repositorio y no contienen credenciales. La prueba necesita Playwright instalado aparte, y un catálogo de prueba vivo.
- **Pendientes:** revisar navegación y flujo completo, almacenamiento de imágenes, embajadores, WhatsApp, AppSec y limpieza; cambios de autenticación requieren confirmación. Despliegue a producción solicitado; su resultado se documentará por separado.


## 2026-11-11 · Despliegue solicitado y comprobación · agente: Arena
- Se publicó el build del commit `bebd9c3` en Cloudflare Pages, proyecto `studiolexair`, rama `main`; despliegue `18bed114`. No se desplegaron funciones de autenticación ni Supabase.
- Comprobación posterior: en la URL del despliegue, pruebas simuladas v5 10/10 y v4 15/15; en `studiolexair.ddns.net` el catálogo real de prueba volvió a pasar la prueba de escritorio y móvil de carrito, sin errores de página. Capturas nuevas en `/home/user/studiolexair-evidencias/catalogo-desplegado-{escritorio,movil}.png`.
- Limitaciones: la URL inmutable `18bed114.studiolexair.pages.dev` no puede consultar catálogos reales por CORS (el backend autoriza los dominios de producción, no subdominios de despliegue). Una ejecución inicial contra el dominio principal agotó el tiempo de espera, pero una repetición posterior pasó; investigar posible intermitencia. No se amplió CORS. La cuenta de prueba sigue creada y el catálogo caduca tras aproximadamente 24 h.
- Pendientes: revisión cruzada, navegación adicional y cambio de nombre en cuenta de prueba previa confirmación si implica borrar el enlace, prueba en móvil real, imágenes, embajadores, WhatsApp, AppSec y limpieza.


## 2026-11-11 · Adaptación automática del catálogo y del editor · agente: Arena
- **Pedido:** corregir el catálogo y el editor en móvil, demasiado grandes y sin adaptación práctica.
- **Cambios:** vista pública y modo Probar detectan cambios de ancho hasta 899 px; recomponen el contenido y muestran productos en dos columnas en teléfonos y tres en tabletas a partir de 600 px. Textos y controles tienen tamaños mínimos, imágenes conservan proporción, el menú no ocupa una pantalla entera y el carrito permanece fijo. Las formas grandes usadas como banda de cabecera se presentan como fondo. El lienzo del editor cabe en la pantalla en vez de exigir 720 px; su panel móvil se abre desde la izquierda. El modelo guardado y el diseño de escritorio no cambian.
- **Archivos:** `src/editor/catalog.css`, `src/editor/CatalogRender.tsx`, `src/components/CatalogPage.tsx`, `src/components/EditorPage.tsx`, `tests/e2e/cx-responsive.mjs`, `tests/e2e/cx-v4-test.mjs`, `docs/CAMBIOS.md` y `docs/BITACORA.md`. La aserción antigua de lienzo ≥720 px se sustituyó porque exigía el comportamiento anterior que el usuario pidió corregir.
- **Verificación:** TypeScript OK; Vitest 335/335; build OK; navegador v3 17/17, v4 15/15, v5 10/10, editor local 17/17 y contraste OK. Nueva prueba adaptable en 320, 390, 600, 768, 899, 900 y 1440 px: sin desbordamiento, columnas, menú, carrito fijo, navegación y panel izquierdo; cambio de tamaño en vivo. Capturas de escritorio/móvil y de la tableta en `/home/user/studiolexair-evidencias/`. Se comprobó también con una copia interceptada del catálogo real de prueba.
- **Límites:** la adaptación reordena automáticamente por posición; composiciones con solapamientos o fondos muy elaborados pueden necesitar controles móviles independientes en el futuro. En edición se conserva la composición de escritorio escalada; «Probar» muestra la composición móvil. No se ha probado en teléfono físico. Sigue pendiente investigar el HTTP 500 intermitente de la función de catálogos, observado al consultar el catálogo de prueba, sin cambiar el backend.


## 2026-11-11 · Despliegue de adaptación móvil · agente: Arena
- **Despliegue:** Cloudflare Pages `studiolexair`, rama `main`, build de `46457b9`, despliegue `fe00c77a`.
- **Verificación:** `cx-responsive.mjs` pasó en la URL del despliegue para 320–1440 px, incluida la navegación simulada, carrito y editor. En el dominio público, el catálogo de prueba cargó con el nuevo diseño móvil y se guardó captura `responsive-produccion-movil.png`; una ejecución posterior de la prueba real comprobó carrito en escritorio y móvil. Dos intentos anteriores de dicha prueba agotaron el tiempo de espera; en otra consulta anterior el backend devolvió HTTP 500. No se atribuye al CSS y queda pendiente su diagnóstico.
- **Pendientes:** comprobar en dispositivo físico, revisar casos con composiciones complejas y diagnosticar intermitencia de la función de catálogos. Las pruebas de datos reales dependen de un catálogo temporal, y la URL inmutable de Pages no tiene CORS del backend.


## 2026-11-11 · Paquete 1, primera parte: vistas y duplicar páginas · agente: Arena
- **Pedido:** comenzar el paquete de mecánicas del editor.
- **Cambios:** en «Probar» se puede elegir automático, móvil, tableta o escritorio, con presentación adaptable al contenedor; duplicar página conserva sus objetos y enlaces, crea identificadores y etiqueta nuevos y redirige los enlaces a la propia página hacia la copia. Respetados límite de 12 páginas e historial deshacer/rehacer. Duplicar objetos ya existía.
- **Archivos:** `src/components/EditorPage.tsx`, `src/editor/catalogModel.ts`, `src/editor/catalogModel.test.ts`, `src/editor/catalog.css`, `tests/e2e/cx-vista-duplicar.mjs`, `tests/e2e/cx-responsive.mjs`, registros en docs.
- **Verificación:** TypeScript OK, Vitest 337/337, build OK; navegador: v3 17/17, v4 15/15, v5 10/10, editor 17/17; pruebas responsive y vista/duplicación OK. Una aserción responsive se corrigió para esperar el evento asíncrono `matchMedia` en lugar de comprobar inmediatamente; no se eliminó la verificación. Captura en `/home/user/studiolexair-evidencias/vista-previa-movil.png`.
- **Límites y pendientes:** esta entrega no implementa capas, selección múltiple, alineación/distribución, ajustes por dispositivo ni contenedores inteligentes. La vista móvil/tableta se reduce si no hay espacio y el carrito sigue fijo a la ventana, no al marco simulado; no sustituye pruebas en un dispositivo real. Pendiente diagnóstico del backend intermitente y revisión cruzada.


## 2026-11-11 · Despliegue de primera parte del paquete 1 · agente: Arena
- Cloudflare Pages `studiolexair`, rama `main`, build de `9011fc0`, despliegue `1db71893`.
- Comprobación en URL del despliegue: `cx-vista-duplicar.mjs` y `cx-responsive.mjs` OK, con datos simulados. No se cambió el backend.
- Pendientes: resto del paquete 1, teléfono real, carrito de vista previa dentro del marco simulado y diagnóstico de intermitencia del backend.


## 2026-11-11 · Paquete 1: capas, selección múltiple y alineación · agente: Arena
- **Cambios:** nueva pestaña «Capas» en el panel izquierdo: ordenar adelante/atrás, bloquear/desbloquear y ocultar/mostrar. Las capas ocultas tampoco aparecen en la vista pública; el carrito no puede ocultarse desde el panel y continúa fijo. Casillas para seleccionar varios objetos y alinear seis bordes/centros o distribuir horizontal/verticalmente. Los cambios se pueden deshacer. El fondo, carrito, capas ocultas y bloqueadas se excluyen de estas operaciones. Bloqueado impide edición directa y arrastre, no el orden de capa.
- **Modelo:** propiedades opcionales `hidden` y `locked` en los objetos; documentos antiguos sin ellas se mantienen visibles y editables. No se cambiaron autenticación ni backend.
- **Archivos:** `src/editor/catalogModel.ts`, `catalogModel.test.ts`, `CatalogRender.tsx`, `catalog.css`, `src/components/EditorPage.tsx`, `tests/e2e/cx-capas.mjs`, registros.
- **Verificación:** TypeScript OK; Vitest 341/341; build OK. Navegador v3 17/17, v4 15/15, v5 10/10, editor local 17/17, contraste, responsive, vista/duplicación y nueva prueba de capas OK; prueba en escritorio y móvil emulado, sin errores de página. Captura `/home/user/studiolexair-evidencias/capas-editor.png`.
- **Pendientes:** selección por Mayús/clic y mover o agrupar varios objetos a la vez no están implementados; tampoco ajustes independientes por dispositivo ni contenedores inteligentes. La selección múltiple actual se hace desde casillas de Capas y sirve para alinear/distribuir. Pendientes revisión cruzada, teléfono físico y diagnóstico backend intermitente.


## 2026-11-11 · Despliegue de capas y alineación · agente: Arena
- Cloudflare Pages `studiolexair`, rama `main`, build de `9bd6c42`, despliegue `5d238d72`.
- Verificación tras despliegue con datos locales/simulados: `cx-capas.mjs` y `cx-responsive.mjs` OK. Sin modificaciones de backend o autenticación.
- Pendientes: configuración responsive por dispositivo y contenedores inteligentes; selección múltiple directa y movimiento en grupo; revisión en teléfono real y diagnóstico de intermitencia. Ocultar es una opción visual, no una medida de privacidad: los datos del objeto siguen en el documento.


## 2026-11-11 · Selección y movimiento conjunto en el lienzo · agente: Arena
- **Cambios:** Mayús + clic añade o quita objetos a una selección múltiple; también pueden marcarse desde Capas. Arrastrar un seleccionado desplaza todos con la misma distancia, manteniendo sus posiciones relativas, imán y guías cuando corresponden. Se respeta el borde del lienzo; un solo deshacer/rehacer revierte o recupera el movimiento. Escape limpia la selección. En táctil se selecciona desde Capas y se arrastra tras cerrar el panel.
- **Límites:** no es un grupo permanente ni permite redimensionar varios objetos como uno. Fondos, carritos, objetos ocultos y bloqueados no forman parte de la selección múltiple. Pendientes contenedores inteligentes, ajustes responsive independientes y prueba física.
- **Archivos:** `src/components/EditorPage.tsx`, `tests/e2e/cx-grupo-mover.mjs`, registros de docs. No se cambió el modelo guardado.
- **Verificación:** TypeScript OK; Vitest 341/341; build OK. Navegador: v3 17/17, v4 15/15, editor local 17/17, v5 10/10, contraste, responsive, vista/duplicación, capas y nueva prueba de movimiento (escritorio y eventos táctiles emulados) OK. La primera ejecución v5 en paralelo falló esperando una ventana del banner; pasó 10/10 al repetirse por separado: posible intermitencia, no se borró ni se cambió la prueba. Captura `/home/user/studiolexair-evidencias/seleccion-multiple.png`.


## 2026-11-11 · Despliegue de movimiento conjunto · agente: Arena
- Cloudflare Pages `studiolexair`, rama `main`, build de `354cadd`, despliegue `2b7952bc`.
- Tras desplegar, `cx-grupo-mover.mjs` y `cx-capas.mjs` pasaron en la URL del despliegue con datos locales y eventos táctiles emulados. No se cambió backend ni autenticación.
- Pendientes: grupos persistentes, contenedores inteligentes, ajustes responsive por dispositivo, teléfono físico, revisión cruzada y diagnóstico de intermitencias.


## 2026-11-11 · Ajustes independientes de móvil y tableta · agente: Arena
- **Cambios:** en propiedades del objeto se puede ocultar en móvil o tableta por separado, situarlo antes/después del contenido y escoger ancho 50/75/100 % de su columna (en tipos compatibles). El escritorio mantiene geometría y visibilidad originales. El carrito no se puede ocultar y sigue fijo. Detecta cambios de tamaño/orientación; la vista «Probar» aplica el dispositivo elegido. La composición responsive mantiene el orden de capas original del documento.
- **Modelo:** metadatos opcionales `responsive.mobile`/`responsive.tablet`; normalización valida valores, documentos anteriores sin ajustes conservan distribución automática. Las opciones ocultas siguen dentro del documento, no son privacidad.
- **Archivos:** `src/editor/useCatalogDevice.ts`, `catalogModel.ts`, `catalogModel.test.ts`, `CatalogRender.tsx`, `catalog.css`, `src/components/EditorPage.tsx`, `CatalogPage.tsx`, `tests/e2e/cx-ajustes-dispositivo.mjs`, docs.
- **Verificación:** TypeScript OK, Vitest 343/343, build OK. Navegador: v3 17/17, v4 15/15, v5 10/10, editor local 17/17, contraste, responsive, capas, selección/arrastre, vistas y ajustes independientes OK. Prueba nueva cubre persistencia, móvil/tableta/escritorio y vista pública simulada. Captura `/home/user/studiolexair-evidencias/ajustes-tableta.png`.
- **Pendientes:** esto no implementa posición y dimensiones libres independientes, ni contenedores inteligentes o grupos permanentes; revisión en teléfono físico y del backend intermitente. Antes de despliegue no se modifica ningún catálogo publicado.


## 2026-11-11 · Despliegue de ajustes por dispositivo · agente: Arena
- Cloudflare Pages `studiolexair`, rama `main`, build de `99a4e77`, despliegue `aecd99ef`.
- `cx-ajustes-dispositivo.mjs` pasó en el dominio principal y en la URL del despliegue; allí también pasaron responsive y movimiento conjunto. Las pruebas usan documentos simulados y no modifican catálogos de clientes. No se desplegó backend ni se cambiaron pagos o autenticación.
- Pendientes: coordenadas y dimensiones libres por dispositivo, contenedores inteligentes, grupos persistentes, teléfono físico y diagnóstico de intermitencias del backend.


## 2026-11-11 · Contenedores inteligentes básicos · agente: Arena
- **Cambios:** desde Capas se seleccionan dos o más objetos y se crea un contenedor responsive persistente; se configura columna o fila adaptable y separación, y se puede quitar sin borrar sus miembros. En escritorio se mantiene la geometría; en móvil/tableta los elementos se reorganizan juntos. Fondos y carrito quedan fuera; el carrito sigue fijo. Máximo 20 contenedores por página, sin anidamiento ni pertenencia múltiple.
- **Modelo y compatibilidad:** `Page.flowGroups` opcional, validación de referencias y límites, limpieza al borrar objetos y remapeo al duplicar página. Los ajustes de visibilidad y ancho individual siguen aplicándose. No se cambiaron backend, pagos ni autenticación.
- **Archivos:** `src/editor/catalogModel.ts`, `catalogModel.test.ts`, `CatalogRender.tsx`, `catalog.css`, `src/components/EditorPage.tsx`, `tests/e2e/cx-contenedores.mjs`, documentación.
- **Verificación:** TypeScript OK; Vitest 346/346; build OK. Navegador v3 17/17, v4 15/15, v5 10/10, editor local 17/17, contraste, responsive, capas, arrastre conjunto, duplicación y ajustes por dispositivo OK. La prueba nueva cubre creación, fila móvil, escritorio intacto, persistencia, deshacer, duplicación y catálogo simulado en 320–1024 px. Captura `/home/user/studiolexair-evidencias/contenedor-movil.png`.
- **Pendientes:** solo hay una versión básica: sin anidamiento, composición independiente por dispositivo ni control de posición libre dentro del contenedor; la agrupación no permite mover sus miembros como objeto único en escritorio. Continúan pendientes teléfono físico, diagnóstico del backend intermitente y revisión cruzada.


## 2026-11-11 · Despliegue de contenedores inteligentes básicos · agente: Arena
- Cloudflare Pages `studiolexair`, rama `main`, build `41a9c36`, despliegue `5e9edadc`.
- Prueba de contenedores y ajustes por dispositivo OK en la URL del despliegue; prueba de contenedores OK en dominio principal con catálogo simulado. Un primer intento en el dominio principal agotó el tiempo de espera del contenido; la repetición pasó, causa no determinada. No se tocaron autenticación, pagos, backend ni catálogos de clientes.
- Paquete 1 parcialmente completado: faltan posiciones y dimensiones libres por dispositivo y capacidades avanzadas de contenedores/grupos, teléfono físico, revisión cruzada y diagnóstico de intermitencias. Paquetes 2 y 3 sin iniciar.


## 2026-11-11 · Base de geometría independiente por dispositivo · agente: Arena
- **Cambios:** se añade al modelo una estructura opcional para modo libre por página y rectángulos separados por dispositivo, con normalización y límites, y conversión inicial desde escritorio. Todavía no hay controles ni renderizado para estas propiedades; la distribución actual no cambia.
- **Archivos:** `src/editor/catalogModel.ts`, `src/editor/catalogModel.test.ts`, documentación.
- **Verificación:** TypeScript OK, Vitest 349/349, build OK; regresiones de contenedores, ajustes por dispositivo y responsive en navegador OK. Tres pruebas unitarias nuevas comprueban datos incompletos y malformados, límites, persistencia, separación del escritorio y duplicación. No hay cambio visual ni despliegue de esta fase.
- **Pendiente:** conectar selector de modo por página, controles y vista libre al renderizador compartido, definir comportamiento de contenedores y altura, comprobar contenido, desplazamiento, historial, vista pública y teléfono físico antes de considerar terminado el modo libre.


## 2026-11-11 · Modo libre por página para móvil y tableta · agente: Arena
- **Cambios:** selector automático/libre por dispositivo en propiedades de página; en libre, las propiedades del objeto permiten editar X/Y/ancho/alto por separado. Renderizador compartido representa el lienzo escalado en «Probar» y catálogo público, con altura según contenido. Al activar el modo se inicializa la geometría desde escritorio y se conserva al cambiar de modo; los objetos nuevos y las copias reciben geometría. Carrito fijo y fondo de página protegidos.
- **Límites:** edición numérica, no arrastre directo en vista de dispositivo; el contenido o las cajas pueden solaparse y requerir ajuste manual. Referencia 390/768 unidades, que se escala al ancho real. En libre los contenedores y orden/ancho automático no actúan, aunque siguen guardados; ocultación por dispositivo sí se aplica. Escritorio y documentos anteriores mantienen sus diseños. El tamaño del texto sigue sus propias propiedades y hay que comprobar que cabe en las cajas.
- **Archivos:** `src/components/EditorPage.tsx`, `src/editor/catalogModel.ts`, `catalogModel.test.ts`, `CatalogRender.tsx`, `catalog.css`, `tests/e2e/cx-libre-dispositivo.mjs`, `cx-libre-interacciones.mjs`, documentación.
- **Verificación:** TypeScript, Vitest 350/350, build OK; e2e nueva de posición y dimensiones, recarga, deshacer/rehacer, escalado, cambio automático/libre y catálogo público simulado; e2e carrito fijo y contenedor preservado; regresiones v3, v4, v5, editor, contraste, capas, grupo, responsive, vistas, ajustes y contenedores OK. Captura `/home/user/studiolexair-evidencias/modo-libre-movil.png`.
- **Pendientes:** arrastre y redimensionado visual en lienzo específico, ajuste de contenidos complejos, validación en móvil físico, diagnóstico de intermitencias y revisión cruzada. La prueba pública usó respuesta simulada; no se cambiaron catálogos de clientes ni backend.


## 2026-11-11 · Despliegue inicial de modo libre por dispositivo · agente: Arena
- Cloudflare Pages `studiolexair`, rama `main`, build `256c444`, despliegue `19343f0e`.
- `cx-libre-dispositivo.mjs` pasó en dominio principal y despliegue con catálogo simulado; `cx-libre-interacciones.mjs` y `cx-contenedores.mjs` también pasaron en despliegue. No se cambiaron backend, autenticación, pagos ni catálogos existentes.
- Pendientes: arrastre y redimensionado visual en vistas de dispositivo, revisión de contenidos complejos para evitar recortes, prueba física móvil e investigación de intermitencias.


## 2026-11-11 · Paquete 2, primera fase: galería y oferta de producto · agente: Arena
- **Cambios:** cada producto admite una imagen principal y hasta cuatro fotos adicionales; la ficha permite seleccionar miniaturas y deslizar táctilmente. Precio anterior opcional y etiqueta «Nuevo»/«Oferta» aparecen en tarjeta y ficha. El precio anterior se muestra solo si supera el actual; el carrito sigue usando el precio actual, sin crear descuentos automáticos. Editor y pública comparten renderizador.
- **Compatibilidad y límites:** propiedades opcionales normalizadas, las imágenes adicionales aceptan solo `safeImage` y se limita el número; fotos guardadas en el propio documento siguen sujetas al límite aproximado de 950.000 caracteres. La galería se muestra en la ficha y no en la tarjeta, y necesita una escena de ficha. No se cambiaron pagos, autenticación ni almacenamiento.
- **Archivos:** `src/editor/catalogModel.ts`, `catalogModel.test.ts`, `CatalogRender.tsx`, `catalog.css`, `src/components/EditorPage.tsx`, `tests/e2e/cx-producto-galeria-oferta.mjs`, documentación.
- **Verificación:** TypeScript, Vitest 352/352 y build OK; nueva prueba de carga de fotos, persistencia, miniaturas, gesto táctil simulado, importe del carrito, etiqueta y catálogo simulado en 320/390/768/1024; regresiones v3/v4/v5, editor, contraste, responsive, modo libre, capas, agrupación y contenedores OK. Captura `/home/user/studiolexair-evidencias/producto-galeria.png`.
- **Pendientes:** selectores de talla/color y su integración con carrito; buscador y categorías; cuadrícula automática; almacenamiento escalable de imágenes; prueba en dispositivo físico y carga real. Este cambio está en GitHub, no desplegado aún. El paquete 1 conserva limitaciones de edición visual móvil y contenedores.


## 2026-11-11 · Paquete 2: selección de talla y color · agente: Arena
- **Cambios:** se configuran tallas y colores por producto, hasta 12 de cada tipo. La tarjeta y la ficha exigen seleccionar cada dimensión configurada antes de añadir; combinaciones diferentes quedan en líneas separadas y el pedido incluye talla/color. Productos sin opciones conservan su funcionamiento y el id anterior. No se modificaron pagos ni autenticación.
- **Alcance:** todos los valores usan el mismo precio; no hay existencias, combinaciones restringidas, fotos ni precios por variante. No se afirma que exista control de inventario.
- **Archivos:** `src/editor/catalogModel.ts`, `catalogModel.test.ts`, `CatalogRender.tsx`, `catalog.css`, `src/components/EditorPage.tsx`, `tests/e2e/cx-producto-variantes.mjs`, documentación.
- **Verificación:** TypeScript OK, Vitest 354/354, build OK. Prueba de navegador cubre configuración, selección obligatoria, tarjeta/ficha, dos combinaciones, importe, persistencia de carrito y vista pública simulada; unitarias comprueban texto de pedido y opciones inválidas. Regresiones de galería/oferta, v3/v4/v5, editor, contraste, responsive, vistas, modo libre, selección y contenedores OK. Captura `/home/user/studiolexair-evidencias/talla-color.png`.
- **Pendientes:** buscador/categorías y cuadrícula automática, almacenamiento de imágenes, prueba en móvil físico y carga real. Galería/oferta se incluyó en la compilación pero aún no se había desplegado antes de esta fase.


## 2026-11-11 · Despliegue parcial del paquete 2 · agente: Arena
- Cloudflare Pages `studiolexair`, rama `main`, build `60e76a9`, despliegue `119b3411`, incluye `3acbf5d` (galería/oferta) y selección de talla/color.
- Pruebas de variantes y galería/oferta OK en URL del despliegue; variantes OK en dominio principal. En ambos casos el catálogo fue simulado, sin alterar datos de clientes. No se cambiaron pagos, autenticación ni backend.
- Paquete 2 sigue incompleto: buscador/categorías y cuadrícula automática pendientes. Sin inventario ni precios por variante; teléfono físico, almacenamiento de imágenes y diagnóstico de intermitencia también pendientes.


## 2026-11-11 · Paquete 2: buscador y categorías por página · agente: Arena
- **Cambios:** campo de categoría en propiedades de producto y activación opcional de buscador y filtro de categorías en propiedades de página. Busca por nombre sin distinguir tildes o mayúsculas, permite combinar consulta y categoría e informa resultados. Respeta visibilidad del dispositivo y mantiene el carrito; vista pública y prueba comparten `CatalogRender`.
- **Alcance:** filtra solo productos visibles de la página actual, en memoria; no es un buscador global, ni protege datos ocultos. En escritorio/modo libre pueden quedar huecos y en automático el contenido se recompone. Los catálogos antiguos no activan controles automáticamente.
- **Archivos:** `src/components/EditorPage.tsx`, `src/editor/catalogModel.ts`, `catalogModel.test.ts`, `CatalogRender.tsx`, `catalog.css`, `tests/e2e/cx-buscar-categorias.mjs`, documentación.
- **Verificación:** TypeScript OK, Vitest 357/357 y build OK. La prueba e2e nueva cubre editor, categorías, tildes, filtros combinados, cero resultados, ocultación móvil, carrito, compatibilidad y catálogo simulado en 320/390/768/1024; regresiones de productos, responsive, v3/v4/v5, contraste, modo libre, capas y contenedores OK. Captura `/home/user/studiolexair-evidencias/buscador-categorias.png`.
- **Pendientes:** cuadrícula automática de productos, buscador global si se desea, prueba en móvil físico, catálogo real y almacenamiento escalable de fotos. No se tocaron pagos, autenticación ni backend; sin despliegue de este cambio.


## 2026-11-11 · Paquete 2: cuadrícula automática de productos · agente: Arena
- **Cambios:** nuevo objeto «Cuadrícula de productos», movible/redimensionable, con columnas para escritorio; organiza productos visibles de su página sin duplicar datos y reemplaza sus tarjetas individuales en prueba y vista pública. Integra buscador/categorías, talla/color, carrito y ficha. Al ocultar/quitar la cuadrícula reaparecen las tarjetas originales. Una cuadrícula por página; se conserva al duplicar página.
- **Límites:** solo productos de la misma página, sin catálogo central ni ordenación avanzada; flujo adaptable crece, en escritorio y modo libre la caja puede tener desplazamiento interno. Las opciones de tamaño/ancho del objeto y la visibilidad por dispositivo aplican; los datos ocultos no son privacidad. No se cambiaron pagos, autenticación ni backend.
- **Archivos:** `src/editor/catalogModel.ts`, `catalogModel.test.ts`, `CatalogRender.tsx`, `catalog.css`, `src/components/EditorPage.tsx`, `tests/e2e/cx-cuadricula-productos.mjs`, documentación.
- **Verificación:** TypeScript OK, Vitest 359/359, build OK. Prueba de navegador cubre objeto único, datos sin duplicar, columnas móviles, filtros, variantes/carrito, ficha, modo oculto y catálogo simulado en 320/390/768/1024. Regresiones de búsqueda, galería, oferta, variantes, v3/v4/v5, responsive, editor, contraste, libre, capas y contenedores OK. Captura `/home/user/studiolexair-evidencias/cuadricula-productos.png`.
- **Pendientes:** prueba en teléfono físico y catálogo real; investigar intermitencia de carga y almacenamiento escalable de imágenes. No hay inventario o precio por variante, ni búsqueda global. El paquete 2 ya tiene versiones básicas de sus cinco puntos; sus limitaciones siguen documentadas.


## 2026-11-11 · Despliegue de buscador y cuadrícula · agente: Arena
- Cloudflare Pages `studiolexair`, rama `main`, build `14308fe`, despliegue `a3632074`; incluye `e7335d4` para buscador y categorías.
- Pruebas de cuadrícula y búsqueda OK en URL de despliegue y dominio principal; variantes OK en URL de despliegue. Catálogo público simulado, sin tocar datos de clientes. No se cambiaron backend, pagos ni autenticación.
- Los cinco apartados del paquete 2 tienen versión básica. Persisten límites documentados: búsqueda y cuadrícula por página, sin stock/precio por variante, desplazamiento interno en escritorio/libre; faltan prueba física, catálogo real, almacenamiento de imágenes y diagnóstico del backend intermitente.


## 2026-11-11 · Paquete 3: preguntas desplegables · agente: Arena
- **Cambios:** nuevo objeto «Preguntas desplegables» editable, con título, colores y hasta 10 preguntas/respuestas. Controles nativos `details`/`summary` funcionan con clic, táctil y teclado; en flujo adaptable el objeto crece al desplegar respuestas y en escritorio/modo libre puede desplazarse dentro de su caja. Se conserva el bloque FAQ estático anterior.
- **Datos:** tipo nuevo `faq_lista`; se acotan longitudes y se filtran registros inválidos al cargar; texto renderizado sin interpretar HTML. Un documento que use este objeto necesita una versión del sitio que lo reconozca. Sin cambios de backend, pagos ni autenticación.
- **Archivos:** `src/editor/catalogModel.ts`, `catalogModel.test.ts`, `CatalogRender.tsx`, `catalog.css`, `src/components/EditorPage.tsx`, `tests/e2e/cx-preguntas-desplegables.mjs`, documentación.
- **Verificación:** TypeScript, Vitest 361/361, build OK; nueva e2e de edición, añadir/quitar, deshacer/rehacer, recarga, teclado, respuesta larga sin solapar contenido, carrito y catálogo simulado en 320/390/768/1024. Regresiones de productos, búsqueda/cuadrícula, editor, v3/v4/v5, contraste, responsive, modo libre, capas y contenedores OK. Captura `/home/user/studiolexair-evidencias/preguntas-movil.png`.
- **Pendientes:** horario, ficha de contacto, compartir producto y reserva por WhatsApp; prueba en teléfono físico y catálogo real, diagnóstico de intermitencia y almacenamiento de imágenes. Este cambio no se ha desplegado.


## 2026-11-11 · Paquete 3: horario de atención · agente: Arena
- **Cambios:** nuevo objeto «Horario de atención» con siete días, una franja por día, zona horaria explícita e indicador abierto/cerrado actualizado cada 30 s. Admite intervalos nocturnos, zona IANA y cambios de horario de verano. Comienza sin días activos; se propone zona del navegador al crearlo y se pide confirmarla. Datos incompletos o zona inválida muestran «Horario no válido», no un estado inventado.
- **Límites:** reloj del visitante, no reloj fiable del servidor; sin festivos, excepciones, varias franjas al día ni horarios de 24 h con horas iguales. En escritorio/modo libre el contenido puede desplazarse en su caja. No hay cambios de pagos, autenticación ni backend.
- **Archivos:** `src/editor/businessHours.ts`, `businessHours.test.ts`, `catalogModel.ts`, `CatalogRender.tsx`, `catalog.css`, `src/components/EditorPage.tsx`, `tests/e2e/cx-horario-atencion.mjs`, documentación.
- **Verificación:** TypeScript, Vitest 365/365 y build OK. Unitarias prueban límites, medianoche, zona y transición de verano. E2e prueba editor, persistencia, zona inválida, turno nocturno y cambios de estado con reloj y catálogo simulados en 320/390/768/1024; regresiones de preguntas, productos, responsive, v3/v4/v5, editor, contraste y capas OK. Captura `/home/user/studiolexair-evidencias/horario-movil.png`.
- **Pendientes:** ficha de contacto, compartir producto y reserva por WhatsApp; teléfono físico, catálogo real e intermitencia del backend. El horario no se ha desplegado en esta fase.


## 2026-11-11 · Despliegue de preguntas desplegables · agente: Arena
- Cloudflare Pages `studiolexair`, rama `main`, build independiente del commit `67a8a37`, despliegue `88d303b5`. Este despliegue no incluye el horario posterior `670194a`, que permanece sin desplegar.
- Prueba de preguntas OK en URL de despliegue y dominio principal, y prueba de cuadrícula OK en despliegue; catálogo simulado. No se tocaron backend, pagos, autenticación ni catálogos de clientes.
- Pendiente desplegar horario cuando se autorice y completar ficha de contacto, compartir y reserva por WhatsApp; prueba en teléfono físico y diagnóstico de intermitencia.


## 2026-11-11 · Despliegue de horario de atención · agente: Arena
- Cloudflare Pages `studiolexair`, rama `main`, build `670194a`, despliegue `f7e023b8`.
- Horario probado en dominio principal y URL del despliegue con reloj y catálogo simulados; preguntas desplegables también OK en la URL del despliegue. No se cambiaron backend, pagos, autenticación ni datos de clientes.
- Pendientes: ficha de contacto, compartir producto, reserva por WhatsApp, revisión en teléfono físico y diagnóstico de intermitencia. El horario no contempla festivos ni varios turnos.


## 2026-11-11 · Paquete 3: ficha de contacto · agente: Arena
- **Cambios:** nuevo objeto «Ficha de contacto» con título, dirección, teléfono, correo y colores. Muestra enlaces a mapa, llamada y correo cuando los datos son válidos; los campos comienzan vacíos. Vista pública y «Probar» usan renderizador compartido.
- **Seguridad y privacidad:** URLs construidas de forma restringida; se codifica la dirección y la parte local del correo, se rechazan teléfonos/correos inválidos y caracteres de control. Google Maps solo se abre al pulsar; no hay formulario ni envío automático. La validación de correo es conservadora y puede rechazar formatos poco comunes. Los datos publicados son públicos. Sin cambios de pagos, autenticación ni backend.
- **Archivos:** `src/editor/contact.ts`, `contact.test.ts`, `catalogModel.ts`, `CatalogRender.tsx`, `catalog.css`, `src/components/EditorPage.tsx`, `tests/e2e/cx-ficha-contacto.mjs`, documentación.
- **Verificación:** TypeScript OK, Vitest 369/369 y build OK. Nueva prueba de navegador: edición, validación, enlaces, foco de teclado, persistencia, ausencia de carga automática de mapa y catálogo simulado en 320/390/768/1024; tests unitarios de codificación, datos inválidos y duplicación. Regresiones de horario, preguntas, productos, responsive, v3/v4/v5, editor, contraste, capas y contenedores OK. Captura `/home/user/studiolexair-evidencias/ficha-contacto.png`.
- **Pendientes:** compartir producto y reserva por WhatsApp; teléfono físico, prueba con catálogo real, intermitencia del backend y almacenamiento de imágenes. Esta ficha aún no se ha desplegado.

## 2026-11-11 · Despliegue de ficha de contacto · agente: Arena
- Cloudflare Pages `studiolexair`, rama `main`, build `593c6bb`, despliegue `602e76b0`: https://602e76b0.studiolexair.pages.dev.
- Build correcto; prueba `cx-ficha-contacto.mjs` OK tanto en la URL del despliegue como en `https://studiolexair.ddns.net`, con datos y respuesta del catálogo simulados, sin llamar a Google, teléfono ni correo.
- Pendientes: prueba en teléfono físico y catálogo real, diagnóstico de intermitencia y las funciones de compartir producto y reserva por WhatsApp. El aviso de chunk mayor de 500 KB y las 3 vulnerabilidades moderadas reportadas por `npm ci` siguen pendientes de evaluación.

## 2026-11-11 · Paquete 3: compartir producto · agente: Arena
- **Cambios:** enlace directo a la ficha de producto en catálogo público, botón para compartir mediante API nativa o copiar al portapapeles y campo seleccionable si falla. El fragmento identifica el producto, respeta visibilidad para el dispositivo y admite recarga e historial. Conserva la ruta de enlaces antiguos; omite parámetros de consulta en el enlace compartido. El renderizador visual sigue compartido; no se muestra compartir en la prueba del editor porque no tiene URL pública.
- **Archivos:** `src/components/CatalogPage.tsx`, `src/editor/CatalogRender.tsx`, `src/editor/catalog.css`, `tests/e2e/cx-compartir-producto.mjs`, documentación.
- **Verificación:** TypeScript, 369/369 Vitest y build OK; nueva e2e en preview con catálogo simulado prueba enlace con ruta token, omisión de parámetros, compartir nativo simulado, copia y fallo de portapapeles, selección manual, recarga, atrás/adelante, enlaces inválidos, producto oculto y 320/390/768/1024. Regresiones de galería, variantes, cuadrícula, búsqueda, contacto, horario, preguntas, responsive, modo libre, editor, v3/v4/v5, contraste, contenedores, capas y duplicación OK. Una prueba del editor agotó espera durante build concurrente; repetida aisladamente pasó 17/17.
- **Limitaciones/pendientes:** depende de ficha visible y de la vida útil del catálogo; sin metadatos enriquecidos, selección de variantes ni enlace independiente. El token de un enlace antiguo se comparte con el destinatario. No se probó en teléfono físico ni catálogo real. Falta reserva por WhatsApp; sigue pendiente la revisión por otro agente. Código en GitHub; no desplegado.

## 2026-11-11 · Biblioteca de 12 plantillas de catálogo · agente: Arena
- **Petición:** ejemplos públicos persistentes, por rubro, con imágenes, enlaces propios y posibilidad de cargar copia editable; se acordó mantener caducidad normal y no crear cuentas.
- **Cambios:** galería `/catalogo/plantilla` y ejemplos en `/catalogo/plantilla/<slug>` para repostería, uñas, electrodomésticos, ropa, zapatos, dulces, barbería, restaurante, floristería, joyería, ferretería y cosmética. Documentos v2 locales con tres variantes ilustrativas, ficha, carrito de demostración, preguntas y colores propios; render público compartido, identificadores estables y enlaces de producto. Desde el ejemplo se abre el editor con confirmación antes de reemplazar borrador y deshacer en sesión. Los catálogos normales y sus 24 h no cambian; no se crearon cuentas ni se cambió backend, pagos o autenticación.
- **Imágenes:** diez generadas con IA; ferretería de Ono Kosuki y cosmética de Misolo Cosmetic, ambas Pexels (fuentes en `docs/EDITOR.md` y galería). Una imagen por rubro repetida para sus tres variantes: son ejemplos y no fotografías específicas para cada artículo. Precio y negocio ficticios, sin número WhatsApp real. Las imágenes locales en copias editadas dependen de conservar recursos en la aplicación; confirmar derechos/marcas antes de reutilizarlas comercialmente.
- **Archivos:** `src/App.tsx`, `src/components/{CatalogPage,EditorPage,TemplatesPage}.tsx`, `src/components/templates.css`, `src/editor/{catalogModel,templates}.ts`, `src/editor/templates.test.ts`, `public/plantillas/*.jpg`, `tests/e2e/cx-plantillas.mjs`, documentación.
- **Verificación:** TypeScript OK, Vitest 371/371 y build OK; e2e de las 12 rutas con imágenes cargadas, 320/390/768/1024/1440, enlace de producto y recarga, carrito de prueba, copia/cancelación/deshacer, edición y plantilla inválida, sin peticiones a backend. Regresiones de compartir, galería, variantes, cuadrícula, buscador, contacto, horario, preguntas, responsive, modo libre, editor y v3/v4/v5/contraste OK. Capturas en `/home/user/studiolexair-evidencias/plantillas-galeria.png` y `plantilla-ropa-movil.png`.
- **Pendientes:** despliegue y pruebas en URL pública; móvil físico, publicación de copia en catálogo real y revisión de otro agente. Las rutas son permanentes por diseño solo mientras la aplicación y sus recursos se mantengan publicados. La reserva por WhatsApp queda pendiente. Avisos previos de build y 3 vulnerabilidades moderadas sin cambios.

## 2026-11-11 · Despliegue de plantillas y compartir producto · agente: Arena
- Cloudflare Pages `studiolexair`, rama `main`, build `6209597`, despliegue `61c52087`: https://61c52087.studiolexair.pages.dev. Incluye compartir producto `5458a74`.
- `cx-plantillas.mjs` pasó en el despliegue, dominio principal y preview local: 12 rutas, cinco anchos, carga de imágenes, ficha y copia editable. `cx-compartir-producto.mjs` pasó en despliegue y dominio con backend simulado.
- Primer intento remoto comprobó la foto antes de finalizar su descarga y falló; se corrigió la prueba para esperar a la carga real sin ocultar fallos; ambas repeticiones pasaron. Sin móvil físico ni publicación real de la copia. Permanencia depende de conservar aplicación, dominio y recursos; catálogos normales mantienen caducidad. Pendiente revisión por otro agente y reserva por WhatsApp.

## 2026-11-11 · Corregir legibilidad del editor y copias de plantillas · agente: Arena
- **Problema comunicado:** copia de repostería con carrito sobre marca y título sobre descripción; tarjetas en edición cortadas y con imágenes reducidas respecto a vista pública; controles con texto demasiado claro.
- **Cambios:** ajustar geometría de portada en los 12 documentos de plantilla y posición del carrito editable; la cuadrícula mantiene el contorno pero ya no dibuja texto superpuesto a las tarjetas fuente. En páginas que contienen una cuadrícula, tarjetas fuente en edición usan proporción 4:3, títulos multilínea y tamaños de texto semejantes a la cuadrícula pública. Mayor contraste en controles deshabilitados, ayudas y enlace Plantillas. La vista de edición no es una reproducción exacta del catálogo: hay contorno de cuadrícula y los objetos siguen siendo editables. Se utiliza CSS `:has()` (navegador moderno).
- **Protección de datos:** no se modifica automáticamente ningún borrador existente. Los ajustes geométricos solo aparecen al cargar de nuevo una copia con confirmación; esa acción sustituye el borrador local, por lo que hay que guardar o finalizar primero lo que se quiera conservar. La mejora de estilos de editor también actúa sobre copias ya cargadas.
- **Archivos:** `src/editor/templates.ts`, `src/editor/catalog.css`, `tests/e2e/cx-plantillas-editor-legible.mjs` y documentación.
- **Verificación:** `npx tsc --noEmit`, 371/371 Vitest, `npx vite build` OK; nueva prueba e2e de las 12 copias en el editor mide solapamiento de título/subtítulo y carrito/marca, tamaño de imagen y texto multilínea, contraste de campo y botón deshabilitado; captura `/home/user/studiolexair-evidencias/plantilla-editor-corregida.png`. Regresiones de plantillas, compartir, cuadrícula, galería, variantes, responsive, modo libre, editor, capas, v3/v4/v5 y contraste OK. No se probaron móviles físicos ni copias editadas reales.
- **Pendientes:** revisión de otro agente, pruebas con usuarios y móvil físico; reserva por WhatsApp e intermitencia backend. No se cambió autenticación ni pagos.

## 2026-11-11 · Despliegue de corrección de plantillas en editor · agente: Arena
- Cloudflare Pages `studiolexair`, rama `main`, build `c99302e`, despliegue `31d86461`: https://31d86461.studiolexair.pages.dev.
- E2e `cx-plantillas-editor-legible.mjs` OK en despliegue y dominio principal para las 12 copias y controles; `cx-contraste-v5.mjs` OK en despliegue; `cx-plantillas.mjs` OK en dominio principal con datos de ejemplo. Las pruebas usan un navegador aislado y no alteran borradores de clientes.
- Pendientes: móvil físico, revisión por otro agente y reserva por WhatsApp. Las copias anteriores no se migran automáticamente; recargar una plantilla sustituye el borrador solo con confirmación. Aviso de build por chunk mayor de 500 KB y 3 vulnerabilidades moderadas de npm siguen pendientes.

## 2026-11-11 · Bots: tolerancia a errores de Telegram y respuestas de botones · agente: Arena
- **Antes:** con fallos simulados de red en `answerCallbackQuery`, el agente detenía la acción; en pedidos, una excepción al actualizar la base o editar la tarjeta dejaba el callback sin respuesta. Tres pruebas nuevas fallaban y una de autenticación interna pasaba.
- **Cambio:** `tgWith` transforma fallos de red o respuesta HTTP/API inválida en resultado fallido sin registrar URL/token ni lanzar; el flujo de pedidos intenta responder una vez con error si una excepción sucede antes del acuse. No se altera el léxico generado. No se han desplegado cambios.
- **Verificación:** `npx vitest run tests/bots/telegram-agent.test.ts`, 4/4 con `fetch` y Deno simulados, red externa bloqueada. No se encontraron `/home/user/e2e-tools/test_agent.py` ni scripts de despliegue; línea base general 371/371 antes del cambio. Prueba remota y segundo agente pendientes.
- **Pendientes:** bloqueo distribuido del planificador, auditoría de acciones de pedidos, validación de códigos, revisión de moderación y envío de alertas; consultar `INFORME-BOTS.md` cuando esté completo.

## 2026-11-11 · Bots: autorización y auditoría de pedidos · agente: Arena
- **Antes:** un usuario autorizado podía accionar tarjetas en otro chat; pedidos se cambiaban sin auditoría y se confirmaba éxito incluso si no se actualizaba ninguna fila; un `callback_data` fabricado podía saltar límites de tasa. Tres pruebas nuevas reproducen estos errores.
- **Cambio:** acciones de tarjetas requieren emisor y chat de administración; se registra intento antes de actualizar y se comprueba la fila modificada; los botones de tasa respetan los mismos límites que el comando. El registro previo deja constancia del intento, no prueba su éxito; para auditoría transaccional de resultado se necesita trabajo adicional en base de datos. Alertas enviadas a otros chats dejan de ser accionables allí, por la regla de administración del titular.
- **Verificación:** prueba aislada `tests/bots/telegram-agent.test.ts` 7/7; red y datos simulados. Antes de esta corrección 4/4, luego tres casos nuevos fallaron. Sin despliegue; falta e2e real y revisión por otro agente.

## 2026-11-11 · Bots: validar código LEX como en la base · agente: Arena
- La validación anterior aceptaba letras G–Z aunque la restricción de `web_collaborator_links` solo admite A–F y dígitos; prueba nueva falló con `LEX-ZZ12-CD34` antes y pasa después de alinear la expresión regular. Folio COT y formatos inválidos comprobados; mensajes de código inexistente revisados en código.
- Verificación: Vitest aislado de bots 8/8 con servicios simulados; línea base anterior 7/7. No se modifican autenticación ni datos; no desplegado. Pendientes: consulta COT exige revisar privacidad (la web solicita últimos cuatro dígitos del teléfono y el bot no), pruebas reales y revisión por otro agente.

## 2026-11-11 · Bots: exclusión del planificador · agente: Arena
- **Antes:** dos `tick` simultáneos leían los mismos trabajos pendientes y enviaban dos veces; reproducido con dos peticiones concurrentes y base/Telegram simulados (2 envíos). Las operaciones internas respondían 200 aun ante excepción.
- **Cambio preparado:** lock persistente de una fila con inserción atómica y dueño UUID; otro tick se omite, y el dueño libera en `finally`. Fallos internos devuelven 500, sin registrar mensajes de excepción que pudieran contener datos sensibles. `supabase/migration_agent_tick_lock.sql` crea la tabla y restringe permisos; no se ha aplicado ni desplegado. La migración debe estar instalada antes de la función o tick fallará cerrado.
- **Límites:** si se interrumpe una instancia, el lock queda persistente; un operador debe confirmar que ya no hay ninguna ejecución antes de liberarlo manualmente. No garantiza exactamente una entrega: una caída tras enviar y antes de marcar puede provocar duplicados al reanudar. Requiere revisión de operaciones, prueba con Postgres/PostgREST real y autorización expresa antes de producción.
- **Verificación:** Vitest aislado 10/10 con red simulada: antes concurrencia falló, después un único envío; error de base libera el lock y responde 500. Línea base previa 8/8; sin despliegue ni alteración de datos reales.

## 2026-11-11 · Bots: levantar restricciones y avisos veraces · agente: Arena
- **Cambio:** `/levantar ID_NUMÉRICO` solo desde `ADMIN_CHAT` consulta permisos generales del grupo y registra el intento antes de aplicarlos; no borra avisos. Para respetar la regla del titular, los comandos enviados en el grupo ya no se ejecutan reenrutados al privado. Fallos de Telegram al restringir o borrar ya no se presentan como acciones exitosas y se notifica al administrador. El intento de restricción queda registrado.
- **Verificación:** pruebas aisladas de bot 14/14; antes fallaban los casos de falta de comando, restricción rechazada y borrado rechazado. Se comprobó que la consulta usa una ventana móvil de 24 h, no un contador permanente. No se probaron permisos reales en Telegram, concurrencia de avisos ni valores reales de grupo; el comando restablece permisos generales, no permisos individuales anteriores.
- **Pendientes:** pruebas reales en grupo aislado con autorización, límites de concurrencia y auditoría transaccional completa. No desplegado.

## 2026-11-11 · Bots: informe y pruebas adicionales · agente: Arena
- Añadido `INFORME-BOTS.md` con reproducción y estado de hallazgos, commits, cinco propuestas con flujos y confirmaciones necesarias. Dos pruebas adicionales comprueban rechazo de webhook sin secreto y mensajes para LEX/COT válidos inexistentes con base simulada.
- Verificación final: 16/16 pruebas aisladas de bots, 387/387 Vitest total, `npx tsc --noEmit`, `npx vite build` y `npx --yes deno check supabase/functions/telegram-agent/index.ts` OK. Script `e2e-tools/test_agent.py` ausente. No hubo acceso a producción ni despliegue.
- Pendientes críticos detallados en informe: privacidad COT, auditoría transaccional, alertas y borrados fallidos, concurrencia real y evaluación operativa de migración; revisión de otro agente.

## 2026-11-11 · Bots: comprobaciones reales de solo lectura · agente: Arena
- Con autorización del titular se comprobó la salud del proyecto, el estado de la función y cron, tablas/RLS, disparadores y métricas agregadas; Telegram confirmó el bot de pedidos y su webhook. Las cuatro rutas del webhook/operaciones rechazaron solicitudes sin secreto con 403. Ninguna consulta reveló datos personales ni modificó datos; no se desplegó ni se aplicó migración.
- El rol de consulta no pudo descifrar el token del agente en Vault; se requiere credencial adecuada para comprobar su identidad/webhook. No se han probado envíos, acciones de pedidos, moderación, cron autenticado ni D1 en producción; para pruebas con escritura se necesita un entorno aislado y autorización específica. Detalles y resultados en `INFORME-BOTS.md`.

## 2026-11-11 · Bots: verificación de segunda credencial · agente: Arena
- Con el nuevo archivo aportado por el titular, `getMe` y `getWebhookInfo` identificaron el bot agente; la credencial anterior permitió verificar también el bot de pedidos. Ambos webhooks usan la ruta y selector esperados, con cero actualizaciones pendientes y sin error registrado. Otra cadena del archivo nuevo fue rechazada por Telegram (401), sin identificar bot. Sin enviar mensajes, modificar configuración, rotar claves ni desplegar; detalles en `INFORME-BOTS.md`.

## 2026-11-11 · Bots: pruebas reales controladas de escritura · agente: Arena
- Con autorización del titular se probó la función local contra Supabase real usando una identidad sintética sin colisiones: creación y eliminación de estado de conversación y consulta de LEX inexistente. Dos inserciones simultáneas sobre un registro sintético comprobaron exclusión por clave única en PostgREST. Registros propios eliminados con comprobación posterior; auditoría de prueba conservada.
- D1 real: esquema comprobado en 10 bases; en una, caso sintético insertado, leído, etiquetado y eliminado, con limpieza verificada y sin ejecutar aprendizaje. Ambos bots enviaron y editaron mensajes de prueba en el chat administrativo; una edición idéntica fue rechazada como no modificada. Dos botones de prueba enviados al mismo chat esperan pulsación/confirmación del titular. No se cambió webhook ni dato de clientes.
- Verificación: 387/387 Vitest, `npx tsc --noEmit`, build y Deno check OK. Dos fallos iniciales de comprobadores ante respuestas de texto/vacías se corrigieron y se repitieron; limpieza del primer intento verificada. Detalles y límites en `INFORME-BOTS.md`.
- Pendiente: migración/tick completos en base aislada, pruebas de moderación en grupo de pruebas, pulsaciones reales de botones y revisión de privacidad COT/auditoría. No se aplicó migración ni desplegaron cambios, para no arriesgar el planificador sin prueba integral; el titular autorizó desplegar cuando sea seguro.

## 2026-11-11 · Bots: proteger consulta de cotizaciones · agente: Arena
- **Cambio preparado:** consulta COT en dos pasos: folio y cuatro últimos dígitos, usando la misma RPC de la web y su contador/bloqueo; errores y fallos no confirman la existencia del folio. Se registra el intento sin folio ni dígitos. El estado conserva temporalmente el folio, no los dígitos, y caduca a los diez minutos.
- **Verificación:** pruebas regresivas con servicios simulados, 22/22 bots, 393/393 Vitest, TypeScript, build y Deno check. Con función local y Supabase real se verificaron entrada inválida, dígitos incorrectos, contador, acceso correcto y limpieza del estado y cotización sintéticos; auditoría de prueba conservada. También se comprobó la RPC en transacción revertida. Sin mensajes a clientes.
- **Pendiente crítico:** no desplegado; la función completa incluye cambios de tick que dependen de una migración aún no aplicada y con recuperación operativa pendiente. Producción sigue permitiendo consulta COT solo por folio. Evaluar parche aislado sobre la versión desplegada y pruebas de cancelación, auditoría fallida y bloqueo. Los cuatro dígitos son una comprobación débil, no autenticación fuerte.

## 2026-11-11 · Bots: despliegue autorizado · agente: Arena
- El titular pidió desplegar todo. La migración de lock se ensayó con tabla sintética en transacción revertida; se comprobó que la tabla real no existía y se aplicó `migration_agent_tick_lock.sql`. RLS activada, permisos de servicio verificados, acceso de lectura anónimo denegado y cero locks.
- Se compiló primero la función con `bundleOnly=1` y se desplegó `telegram-agent` versión 10, activa y con `verify_jwt=false` como antes (los secretos propios de webhook siguen obligatorios). Los cuatro endpoints rechazaron peticiones sin secreto con 403; cron activo y último disparo exitoso, sin trabajos vencidos ni lock al comprobar. Ambos webhooks Telegram comprobados sin pendientes ni errores. Respuestas recientes de pg_net 200, sin identificación inequívoca por función. Pruebas predespliegue 393/393, TypeScript, build y Deno check correctos.
- La prueba de COT con base real se hizo con función local y datos sintéticos antes del despliegue; aún falta confirmar el flujo de punta a punta mediante Telegram real en la versión 10, . No se modificó webhook ni datos de clientes. No se probaron moderación en grupo real ni el tick completo concurrente en producción.
- **Operación:** el lock es persistente; una caída puede detener el planificador. Antes de eliminar una fila, un operador debe comprobar que ninguna instancia sigue ejecutándose. La exclusión no garantiza entrega exactamente una vez tras una caída. No se habilitó caducidad automática porque podría permitir ticks simultáneos.

## 2026-11-16 · Remediación completa tras auditoría de plataforma · agente: Arena
- **Pedido del usuario:** corregir los 6 hallazgos críticos y todas las mejoras restantes (precios unificados con la base viva `36.000 / 45.000 / 54.000 / 68.500 CUP` y distintivo único en `Web Avanzada`, Auth en `studiolexair.ddns.net` con confirmación por correo, limpieza de código huérfano conservando `web_orders` y `web_delivery_zones` en Supabase, endurecimiento SQL/cron/Edge Functions, optimización del bundle/PWA, y despliegue completo en GitHub, Supabase y Cloudflare Pages).
- **Cambios en código y configuración:**
  - **Precios y PDFs:** actualizados `src/data/repo.ts`, `src/data/pricing.ts`, `src/lib/tools.ts`, `supabase/supabase_schema.sql`, `supabase/migration_precios.sql` y pruebas; corregido `scripts/build-pdfs.py` (incluye `src/data/repo.ts` y `src/data/pricing.ts` vía `esbuild`) y regenerados los 6 PDF en `public/docs/*.pdf`.
  - **Auth y sesiones:** en `src/lib/supabase.ts` activado `detectSessionInUrl: true`; en `src/lib/collab.ts` traducido `Email not confirmed` y añadido `emailRedirectTo` en `signUp()`.
  - **Limpieza huérfana:** eliminados `FormPage` (`src/SalesPages.tsx`, actualizado texto del paso 2 en `ResumenPage`), `src/formText.ts`, `src/components/DeliveryPicker.tsx`, `src/lib/delivery.ts`, `src/data/delivery.ts`, `src/data/botScenarios.ts`, sus pruebas unitarias y `vercel.json`; eliminado `/formulario` de `public/sitemap.xml` y `'formulario'` de `LeadSource` (`src/lib/leads.ts`).
  - **SEO, seguridad y rendimiento:** añadido `X-Robots-Tag: noindex, nofollow` en `public/_headers` para `/admin`, `/editor` y `/contrato/*`, ampliado `isPrivatePath()` (`src/lib/pageMeta.ts`), actualizados imports dinámicos de `canvasCards` en `src/components/Quotes.tsx` y `src/components/SignContract.tsx`, configurados `manualChunks` y exclusión de `AdminPage` en `PRECACHE` (`vite.config.ts`), actualizado `scripts/set-site-url.mjs`, y actualizado `vitest` / `@vitest/coverage-v8` a `4.1.12` (0 vulnerabilidades en `npm audit`).
- **Cambios en backend (`supabase/`):**
  - Nueva migración idempotente `supabase/migration_audit_fixes.sql` (y sincronizadas `migration_agent_tick_lock.sql`, `migration_catalogos_purga.sql`, `migration_herramientas.sql`, `migration_guard.sql`, `tests_herramientas.sql`):
    - `web_plans`: precios `36000 / 45000 / 54000 / 68500` y `badge = null` en `sistema` (solo `avanzada` con `'Más popular'`).
    - Lock atómico con TTL de 120 s (`acquire_bot_tick_lock`) en `telegram-agent` (recuperación automática si muere un worker).
    - `catalog-purge`: `timeout_milliseconds := 20000` en `pg_cron` y consultas en paralelo a los 10 shards D1 en `catalog-links/index.ts`, con comparación en tiempo constante (`safeEqual`) de `x-purge-key` y CORS para vistas previas `*.studiolexair.pages.dev`.
    - `quote_new_folio()` en zona horaria `America/Havana`.
    - Mínimo privilegio en `web_catalog_links`, revocación de `TRUNCATE`/`TRIGGER`/`REFERENCES` a `anon`/`authenticated` en tablas `public`, y revocación de `EXECUTE` a `anon` en RPC autentificadas/admin y triggers.
- **Verificación local:** `npx tsc --noEmit` (0 errores), `npx vitest run` (38 archivos / 370 pruebas OK, incluyendo 23/23 en `tests/bots/telegram-agent.test.ts` con recuperación por TTL), `npx vite build` (sin avisos de chunk ni imports mixtos, `index` 374.35 kB, `sw.js` 43 entradas / `1386.6 KB`, sin `AdminPage`), `npm audit` (0 vulnerabilidades), PDFs verificados con precios `36.000 / 45.000 / 54.000 / 68.500 CUP`. No se ejecutó Playwright E2E localmente al no haber binario de navegador preinstalado en el entorno.

## 2026-11-16 · Rediseño editorial limpio, eliminación de preloader y activos ligeros · agente: Arena
- **Pedido del usuario:** sustituir la estética tech/neón (degradados cian/violeta, brillos, halos, mockups oscuros y animaciones invasivas) por un diseño editorial claro (`#ffffff` / `#f8fafc`, texto `#0f172a`, acento azul sobrio `#0b5ed7`, modo oscuro opcional sobrio), eliminar la pantalla de carga inicial, recortar textos largos y mejorar la jerarquía en todas las páginas públicas y portales.
- **Cambios aplicados:**
  - **Sin preloader:** eliminados `src/components/Preloader.tsx`, `src/components/Preloader.test.tsx`, `src/imagePreload.ts` y estilos `.preloader*`; carga inmediata.
  - **Sistema visual y CSS (`src/{styles,portal,polish,portal-visual,bento-copiloto,embajadores,plan-destacado,registro}.css`, `index.html`):** tema claro editorial por defecto (`theme-color: #ffffff`), paleta sin brillos neón ni halos radiales ni degradados en títulos/precios, eliminada la atenuación por scroll (`section-in`), botón flotante de WhatsApp sin pulso neón, y estilos para `.tool-tabs`, `.amb-access--top` y `.colab-info`.
  - **Activos gráficos ligeros:** eliminados `public/brand/hero-devices-*`; generadas ilustraciones planas con fondo transparente (`public/brand/{portal-colab,portal-embajadores,panel-central}.webp`, 9.9–16 KB) y regenerado `public/og-image.jpg` (`1200x630`, 80.3 KB) acorde con el diseño claro y el precio oficial desde `36.000 CUP`. Sustituidas `Art.tsx`, `PortalVisual.tsx`, `BentoOneplace.tsx` y `ComparisonVisual` por ilustraciones planas y tarjetas limpias.
  - **Jerarquía y recorte de textos (`src/{landing,content}.ts`, `src/{LandingPage,Pages,SalesPages}.tsx`, `src/components/{Repository,EmbajadoresTeaser,Colaboradores,Embajadores,Configurator,Plans}.tsx`):** textos directos sin repeticiones; corregida la referencia antigua al «formulario inicial» en `/proceso` y sincronizados los 6 PDF en `public/docs/*.pdf`; consolidadas las 4 herramientas de `/planes` en pestañas interactivas (`PLAN_TOOL_TABS`); en `/colaboradores` y `/embajadores` se colocó el acceso/panel directamente debajo de la cabecera por delante de la documentación compacta.
- **Verificación:** `npx tsc --noEmit` (0 errores), `npx vitest run` (37 archivos / 366 pruebas OK), `npx vite build` limpio (`dist/sw.js` actualizado sin `hero-devices` ni `AdminPage`), `public/docs/*.pdf` regenerados con `scripts/build-pdfs.py`, y despliegue completo en GitHub (`main`) y Cloudflare Pages (`https://studiolexair.ddns.net`).
- **Corrección visual posterior (`ComparisonVisual` y utilidades):** restauradas las reglas `.cmp__row`, `.cmp__phone`, `.cmp__item`, `.cmp__tag`, `.cta-banner`, `.cta-inner`, `.portal-head__actions`, `.biz-preview__mark` y `.h4` en `src/styles.css` (que habían quedado fuera al limpiar la hoja, causando el apilado vertical sobredimensionado en la comparativa de portada) y corregido contraste en `PersonalizadorNegocio` (`src/components/SalesTools.tsx`). Verificado de nuevo con `tsc`, `vitest`, `vite build` y redespliegue en `main` y `studiolexair.ddns.net`.
- **Gamificación, iconos y simulador en Embajadores (`RankBadge.tsx`, `EmbajadoresTeaser.tsx`, `Embajadores.tsx`, `ascenso.webp`):**
  - Corregida la alineación de `.amb-table` en portada (estaba sin sus estilos en `polish.css`) e integrados los emblemas vectoriales por rango (`RankEmblem` niveles 1–5) y el icono de dinero CUP (`CupMoneyIcon`).
  - Regenerada `public/brand/embajadores/ascenso.webp` transparente estilo editorial con los 5 trofeos/insignias ascendentes y billetes/monedas.
  - Añadida mecánica interactiva de progreso por niveles (selección directa de rango, deslizador y botones `-`/`+1` con barra de experiencia XP y cálculo progresivo real de comisiones acumuladas según `commissionForNextPayment`) tanto en el resumen de portada como en `/embajadores`, y aplicados los emblemas e iconos CUP dentro de `AmbassadorDashboard`. Verificado con `tsc`, `vitest` (368/368) y `vite build`.
- **Refinamiento visual e interactivo en portada, Embajadores, Proceso y pie global:**
  - **Portada (`LandingPage.tsx`, `Repository.tsx`, `Art.tsx`, `styles.css`):** añadido soporte editorial con trama de puntos sutil y la ilustración transparente `/brand/hero-editorial.webp` en el hero; reordenada la portada para mostrar el repositorio tras los planes (`Hero -> BentoOneplace -> Comparison -> Plans -> Repository -> EmbajadoresTeaser -> Rubros -> Configurator -> FinalCta`) y renovada su barra de búsqueda/filtros (`.repo-toolbar`); transformados los tres teléfonos propios de `ComparisonVisual` en mini vistas interactivas animadas de catálogo, PWA y panel con bot 24/7.
  - **Embajadores (`Embajadores.tsx`, `embajadores.css`):** para visitantes sin sesión la documentación y mecánicas aparecen primero y el formulario «Entra o regístrate como embajador» queda al final en `#acceso` (con sesión activa el panel personal sigue primero); convertidos los tres pasos de «Cómo funciona» en pestañas interactivas con las ilustraciones `/brand/embajadores/paso-1..3.webp`; añadidos iconos vectoriales para Tarjeta CUP, Transfermóvil y EnZona en «Método de pago»; convertido «Seguimiento de tu cliente» (etapas 1–5) en un recorrido interactivo con avance automático pausable y panel de detalle.
  - **Proceso y pie global (`Art.tsx`, `Layout.tsx`, `styles.css`, `polish.css`):** sustituidas las 4 fases de `/proceso` por las ilustraciones dedicadas `/brand/proceso/fase-1..4.webp`; rediseñado el pie global con bloque de comunidad, tarjetas de contacto y cuadrícula compacta de enlaces en 2 columnas con margen inferior para evitar solapamiento con controles flotantes en móvil. Verificado con `tsc`, `vitest` (37/37 archivos, 370/370 pruebas) y `vite build`.

## 2026-11-17 · Modal editorial para actualizaciones PWA · agente: Arena
- **Pedido del usuario:** reemplazar el aviso pequeño «Hay una nueva versión disponible» bajo la cabecera por un modal centrado, casi cuadrado, atractivo, con imagen y una explicación breve de las novedades.
- **Cambios:** `src/components/PwaStatus.tsx` ahora muestra una ventana modal accesible con ilustración `/brand/hero-editorial.webp`, descripción de la renovación y tres aspectos («Portada más visual», «Embajadores interactivos», «Proceso más claro»). Incluye acción principal «Actualizar ahora» (conserva el flujo `SKIP_WAITING` del service worker), «Ahora no», botón de cierre, clic en el fondo, Escape, captura/liberación del foco y bloqueo temporal del scroll. Los avisos de conexión e instalación mantienen su comportamiento.
- **Diseño responsive:** `src/styles.css` añade overlay centrado con fondo desenfocado, tarjeta editorial, patrón discreto, detalles de estado, lista de novedades y botones; contempla tema claro/oscuro, ventanas pequeñas, móvil y reducción de movimiento.
- **Pruebas:** añadido `src/components/PwaStatus.test.tsx` (4 pruebas: aparición, imagen y contenido, posponer, Escape y aplicar) y `tests/e2e/pwa-update-modal.mjs`. `npx tsc --noEmit` correcto; Vitest: 38 archivos / 374 pruebas aprobadas; `npx vite build` correcto. E2E en `vite preview` con Chromium headless aprobado: centrado, accesibilidad, tamaños 320/390/768/1280 px, cierre y `SKIP_WAITING`. Inspección visual de escritorio y móvil sin desbordamiento.
- **Despliegue:** commit `4432711` enviado a `main` y publicado en Cloudflare Pages (`https://b815c92f.studiolexair.pages.dev`). Verificados `HTTP 200` en portada, `/faq`, la ilustración usada por el modal y `/sw.js`; el CSS live contiene `.pwa-update*` y el service worker precarga la imagen.
- **Ilustración dedicada del modal (`public/brand/update-modal.webp`, `PwaStatus.tsx`, `styles.css`):** generada ilustración editorial propia transparente (`720x683`, `42 KB`) para reemplazar la imagen repetida del hero dentro del modal PWA, ajustado el ancho a proporción más cuadrada (`490 px`) y añadido estado visual giratorio «Actualizando…» al pulsar el botón; actualizados `PwaStatus.test.tsx` y `tests/e2e/pwa-update-modal.mjs`.
- **Actualización de Embajadores, Servicios, Condiciones y Resumen PDF en vivo:**
  - **Eliminación total de EnZona (`src/lib/ambassadors.ts`, `src/components/Embajadores.tsx`, `src/components/Embajadores.test.tsx`):** `PAYOUT_METHODS` queda únicamente con `Tarjeta CUP` y `Transfermóvil`, actualizando textos, validaciones, iconos (`2` iconos) y etiquetas del formulario.
  - **Servicios (`/servicios`, `src/Pages.tsx`, `public/brand/servicios/*.webp`, `src/polish.css`):** generadas 4 ilustraciones planas editoriales (`catalogos.webp`, `bots.webp`, `sistemas.webp`, `apps.webp`), badges con precio en vivo desde `usePlans()`, recorrido interactivo en vivo por tarjeta (`Ver cómo funciona en vivo`) y selector interactivo para las 8 capacidades de «También desarrollamos» con enlace directo a WhatsApp.
  - **Condiciones (`/condiciones`, `src/Pages.tsx`, `public/brand/condiciones/*.webp`, `src/polish.css`):** generadas 2 ilustraciones editoriales (`acuerdo.webp`, `propiedad.webp`), simulador interactivo de pagos por fases sincronizado con `usePlans()` (`Pago único 50/50` vs `Inicial + cuotas`), cajas diferenciadas de garantía y simulador interactivo de casos frecuentes («Simulador de reglas»).
  - **Resumen comercial y PDF sincronizados con Supabase (`src/SalesPages.tsx`, `src/lib/livePdf.ts`, `public/_headers`):** reemplazado el visor `<object>` bloqueado por `X-Frame-Options: DENY` por una vista previa viva en formato editorial (`doc-sheet` clara y oscura) conectada a `usePlans()`, `useProjects()` y `useRates()`, junto con un generador PDF 1.4 puro en TypeScript (`buildLivePdfBytes`, `generateLivePdfBlob`) que exporta y abre en tiempo real los 3 documentos con los precios y cifras vigentes de Supabase; añadida además excepción `/docs/*` (`! X-Frame-Options`, `! Content-Security-Policy`) en `public/_headers`, estadísticas en vivo, tarifas interactivas y stepper de 5 pasos.
  - **Verificación:** `npx tsc --noEmit` (0 errores), `npx vitest run` (39 archivos / 378 pruebas OK, incluyendo `src/lib/livePdf.test.ts`), `npx vite build` limpio y validación de offsets `xref` en los 6 PDF generados en vivo.
- **Ampliación de ilustraciones en `/resumen` y alta de `PequeModas-Juguetería` (`src/SalesPages.tsx`, `src/polish.css`, `src/data/repo.ts`, `supabase/supabase_schema.sql`, `public/portfolio/pequemodas-desktop.webp`):**
  - Ampliado el tamaño de las ilustraciones dentro de **Qué desarrollamos** en `/resumen` (`resumen-service__art` a `152 px` con trama sutil y miniatura `resumen-service-detail__art` de `112x82 px` en el panel de detalle).
  - Incorporado el proyecto oficial **PequeModas-Juguetería** (`https://pequemodas.vercel.app/`, categoría `Catálogo Avanzado`, vista previa `public/portfolio/pequemodas-desktop.webp`) en `FALLBACK_PROJECTS`, `supabase/supabase_schema.sql`, la tabla en vivo `web_projects` de Supabase y las pruebas (`App.test.tsx`, `repo.test.ts`).
- **Rediseño del panel `/admin` con barra lateral colapsable y escala de embajadores x2 editable en vivo:**
  - **Barra lateral con botón hamburguesa (`src/AdminPage.tsx`, `src/styles.css`):** reemplazada la fila horizontal de pestañas por una barra lateral izquierda colapsable con secciones agrupadas (`General`, `Catálogo`, `Operación`, `Sistema`), insignias con contadores reales en vivo, botón de hamburguesa en cabecera que contrae/expande el ancho en escritorio (y abre cajón deslizante en móvil), enlace directo «Ver web» e indicador de base conectada.
  - **Nuevo resumen ejecutivo y mejoras operativas (`src/admin/OverviewAdmin.tsx`, `src/AdminPage.tsx`):** añadida portada `Resumen` con 4 tarjetas KPI clicables (`Prospectos`, `Proyectos activos`, `Pendiente de transferir`, `Contratos firmados`), últimos prospectos, escala activa y accesos rápidos; añadidos buscadores/filtros y edición en línea en `Proyectos`, filtros + exportación CSV segura en `Prospectos`, y botón Activar/Pausar + filtros en `Embajadores`.
  - **Comisiones de embajadores x2 y editables (`supabase/migration_embajadores_tiers_config.sql`, `src/lib/ambassadors.ts`, `src/data/settings.ts`, `src/admin/RankTiersEditor.tsx`, `src/admin/AmbassadorsAdmin.tsx`, `src/components/{Embajadores,EmbajadoresTeaser,RankBadge,Layout}.tsx`):** conservados exactamente los 5 rangos oficiales (`Inicial`, `Bronce`, `Plata`, `Oro`, `Máximo Élite`) duplicando sus pagos por cliente a `6.000 / 7.000 / 8.000 / 9.000 / 10.000 CUP`, almacenados en `web_site_settings` (`ambassador_tiers`) con restricción SQL `ambassador_tiers_are_valid()`, leídos en vivo por `ambassador_tier()` / `ambassador_rank()` al aprobar pagos y editables directamente desde `/admin` (`Rangos y comisiones`).
  - **Verificación:** migración aplicada y probada en Supabase (`ambassador_tier(0..20)` = `6000..10000`, `anon` lectura OK / escritura rechazada con `401`/`42501`), `npx tsc --noEmit` (0 errores), `npx vitest run` (39/39 archivos, 381/381 pruebas OK incluyendo `AdminPage.test.tsx` y `ambassadors.test.ts`), y `npx vite build` limpio.
- **Integración oficial de AVS (`https://studiolexair.ddns.net/avs/`):**
  - Incorporados al repositorio los archivos estáticos de la landing oficial y APK (`public/avs/index.html`, `public/avs/avs.js`, `public/portfolio/avs-desktop.webp`, `public/downloads/AVS-1.1.0-release-signed.apk`).
  - Añadidas reglas `/avs/*` (`X-Frame-Options: SAMEORIGIN` y `frame-ancestors 'self'`) y `/downloads/*` (`Content-Disposition: attachment`) en `public/_headers`, exclusión de `/avs`, `/avs/*` y `/downloads/*` en `public/sw.js` y URL `/avs/` en `public/sitemap.xml`.
  - Registrado **AVS · Segundo Espacio en Android** (`slug: 'avs'`, `sort_order: 0`, `Herramienta Digital`, `embeddable: true`, `featured: true`) en `src/data/repo.ts`, `supabase/supabase_schema.sql`, tabla en vivo `web_projects` de Supabase y pruebas (`src/data/repo.test.ts`, `src/App.test.tsx`).

## 2026-11-17 · Ruta Lexair Download · agente: Arena
- Se integra la web modular de Lexair Download bajo `/lexairdownload/`, con su fuente en `lexairdownload/` y compilación Vite separada dentro del build principal. La URL sin barra redirige a la ruta con barra.
- El service worker de Studio deja pasar esta ruta a red para no confundir el HTML de Lexair Download con el shell de la web principal.
- La web de la nueva versión sigue indicando que está en desarrollo y no incluye un ZIP Windows inexistente. No se cambia lógica de pagos, autenticación ni datos.
- Verificación: typecheck, Vitest y build correctos; en preview Cloudflare se verificaron ruta, recursos y portada. Prueba Playwright en móvil y escritorio: correcta, incluido el aviso cuando no hay ZIP. Producción publicada en Cloudflare y comprobada en https://studiolexair.ddns.net/lexairdownload/; portada y /avs/ conservadas.
- **Incorporación de `Lexair Download` al portafolio, Supabase, cabeceras y SEO:**
  - Generada captura editorial `public/portfolio/lexairdownload-desktop.webp` (`1280x800`) para las tarjetas del portafolio y etiquetas Open Graph / Twitter (`lexairdownload/index.html`).
  - Añadida regla `/lexairdownload/*` en `public/_headers` (`! X-Frame-Options`, `X-Frame-Options: SAMEORIGIN`, `! Content-Security-Policy` con `frame-ancestors 'self'` y fuentes Google Fonts) para permitir su previsualización integrada en `RepoViewer`, más entrada `/lexairdownload/` en `public/sitemap.xml`.
  - Registrado **Lexair Download** (`slug: 'lexairdownload'`, `sort_order: 8`, categoría `Herramienta Digital`, `embeddable: true`, `featured: true`) en `src/data/repo.ts`, `supabase/supabase_schema.sql`, tabla en vivo `web_projects` de Supabase y pruebas (`src/data/repo.test.ts`, `src/App.test.tsx`).

## 2026-11-17 · Mejoras visuales en /admin, Deshacer en rangos, menú PC por cursor y consola Bases y límites · agente: Arena
- **Estilos y alineación de formularios en `/admin` (`src/admin/ClientsAdmin.tsx`, `src/styles.css`):** unificados los estilos de campos, selectores, textareas, cuadrículas `.adm-form-grid`, barras de filtros `.adm-toolbar`, botones de fila `.adm-row-actions` y cajas vacías `.adm-empty-box` en `Clientes` (`Alta rápida`, `Propuestas`, `Tickets`, `Vínculos`), `Contratos` y todo el panel.
- **Historial `Deshacer` en Embajadores (`src/admin/RankTiersEditor.tsx`, `src/components/Icon.tsx`, `src/styles.css`):** conservados los 5 rangos oficiales (`Inicial` a `Máximo Élite`) y añadido historial paso a paso (`Deshacer`, hasta 30 pasos), `Descartar` cambios sin guardar, aviso visual `Cambios sin guardar` e insignias CUP por rango para revertir al instante botones como `Multiplicar x2 actual`.
- **Barra lateral adaptativa PC vs táctil (`src/AdminPage.tsx`, `src/styles.css`):** en PC con puntero fino y hover (`(hover: hover) and (pointer: fine)` en ancho `>= 960px`) inicia automáticamente colapsada mostrando los iconos y se expande al pasar el cursor (sin mover el contenido; el botón hamburguesa permite fijar o soltar); en Android y pantallas táctiles conserva el control por clic en el botón hamburguesa.
- **Consola `Bases y límites` (`supabase/functions/admin-infra-metrics/index.ts`, `src/admin/InfraAdmin.tsx`, `src/admin/OverviewAdmin.tsx`):** nueva Edge Function protegida por sesión + rol `ADMIN` (`INFRA_SB_PAT`, `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`) y vista en `/admin` con todas las tablas reales de PostgreSQL en Supabase, las 10 bases D1 (`lexair-shard-01`..`lexair-shard-10`), inspección de columnas/filas al pulsar cada tabla/base, buckets de Storage, consumo de disco, caché, peticiones 24h, builds mensuales de Cloudflare Pages y los límites reales confirmados de los planes gratuitos de Supabase y Cloudflare.
- **Verificación:** `npx tsc --noEmit` (0 errores), `npx vitest run` (39/39 archivos, 384/384 pruebas OK incluyendo `AdminPage.test.tsx`), `npm run build` (`dist/` + `dist/lexairdownload/`) y Edge Function `admin-infra-metrics` desplegada en vivo.

## 2026-11-17 · Sistema centralizado de anuncios multi-proyecto (`web_ads` + `ads.js`) · agente: Arena
- **Base de datos y Storage (`supabase/migration_web_ads.sql`):** creada tabla `public.web_ads` con reglas RLS (lectura pública solo de anuncios activos y en ventana temporal; escritura exclusiva para `is_admin()`), función RPC `public.record_ad_event(p_ad_id, p_event)` para contar impresiones y clics con seguridad, y bucket público `ads-media` (máx. 15 MB, imágenes/GIF/MP4/WebM).
- **Motor compartido y renderizador no intrusivo (`src/lib/ads.ts`, `src/components/SiteAds.tsx`, `src/components/Layout.tsx`, `public/ads.js`):**
  - Soporta anuncios propios o promociones rápidas de proyectos existentes con imagen, GIF o vídeo (con inicio en silencio y botón opcional de audio).
  - Formatos y cortesía 100 % ajustables por anuncio desde `/admin`: `corner` (esquina flotante), `banner` (barra superior/inferior), `inline` (bloque integrado en página) y `modal` (ventana ocasional), con retardo al entrar (`delay_seconds`), descanso tras cerrar en `localStorage` (`cooldown_hours`), tope por sesión, auto-ocultado opcional, máximo 1 anuncio flotante simultáneo, guardia mientras el usuario escribe en formularios y exclusión de rutas sensibles (`/admin`, `/editor`, `/contrato`, `/checkout`, `/pago`).
  - Script universal `public/ads.js` con Shadow DOM aislado para proyectos externos (`PequeModas`, `Cataloga`, `Stock Desk`, `CarimarShow`, `LexiAI`, `ForgeAPK`, `Meñi's Cake`, etc.) e integrado en `/avs/` y `/lexairdownload/`, junto con cabeceras CORS/CORP/CSP en `public/_headers` (`Cross-Origin-Resource-Policy: cross-origin` en `/ads.js` y `media-src`) y exclusión en `public/sw.js`.
- **Gestor en `/admin > Anuncios` (`src/admin/AdsAdmin.tsx`, `src/AdminPage.tsx`, `src/admin/OverviewAdmin.tsx`, `src/styles.css`):** creación/edición completa con subida a Storage o URL externa, carga rápida de proyectos, selector de proyectos destino (`Todos` o seleccionados + slugs nuevos), vista previa interactiva en vivo, métricas (`Impresiones`, `Clics`, `CTR`) y generador de código `<script>` de 1 línea listo para copiar.
- **Verificación:** migración aplicada y probada en Supabase (`web_ads` + bucket `ads-media`, `anon` `SELECT` 200 / `INSERT` 401), `npx tsc --noEmit`, `npx vitest run` (incluyendo `ads.test.ts`, `SiteAds.test.tsx` y `AdminPage.test.tsx`) y `npm run build`.

## 2026-11-17 · Ads v2: alcance único, anti-repetición entre proyectos, API externa y limpieza de pruebas · agente: Arena
- **Limpieza de datos de prueba en Supabase (`web_leads` y `web_quotes`):** eliminados los 6 prospectos vacíos/cerrados de prueba (`web_leads` → 0 filas) y las 9 cotizaciones de prueba (`"Prueba"` en `web_quotes`), conservando íntegra la cotización real `COT-2026-2U728W` (`Airien Yolexis Rojas Roque`, `68000` CUP).
- **Base de datos y Edge Function (`supabase/migration_web_ads_v2.sql`, `supabase/functions/ads-feed/index.ts`):**
  - Añadidas columnas `unique_users`, `unique_clicks`, `frequency_mode` (`'once' | 'cooldown' | 'session'`) y `dedupe_across_projects` en `public.web_ads`, más tabla `public.web_ad_reach` (`RLS` solo admin) y RPC atómica `record_ad_event(p_ad_id, p_event, p_visitor_key, p_project, p_ip_hash)`.
  - Desplegada la Edge Function pública `ads-feed` (`GET` con filtro por proyecto + deduplicación de visitante/IP anónima SHA-256 entre proyectos; `POST` para registrar impresiones/clics de forma fiable desde cualquier web o app externa).
- **Clics fiables, anti-repetición y proyectos fuera del repo (`src/lib/ads.ts`, `src/components/SiteAds.tsx`, `public/ads.js`):**
  - Registro de clics con `fetch(..., { keepalive: true })` (respaldo `sendBeacon` / RPC) para que no se pierdan al abrir el enlace, más marcado inmediato en `localStorage` al mostrar (`lexair_ad_seen_`) y al pulsar (`lexair_ad_clicked_`) según `frequency_mode`.
- **Rediseño visual `/admin > Anuncios` (`src/admin/AdsAdmin.tsx`, `src/components/Icon.tsx`, `src/styles.css`):**
  - KPIs con iconos (`Personas alcanzadas`, `Vistas totales`, `Clics únicos`, `CTR`), tarjetas visuales con iconos para `Formato` y `Multimedia`, selector visual de frecuencia (`1 vez / persona`, `Cada X horas`, `Por visita`), recarga automática al volver a la pestaña y panel `Conectar proyectos` con pestañas `Web (1 línea)`, `Apps / API JSON` (para apps Android/Windows o sitios sin `ads.js`) y `Estado`.
- **Verificación:** migración v2 aplicada en vivo, Edge Function `ads-feed` desplegada y probada por HTTP `200`, `npx tsc --noEmit` (0 errores), `npx vitest run` (41/41 archivos, 395/395 pruebas OK) y `npm run build`.

## 2026-11-17 · Plataforma v2: conversión, editor, embajadores, Ads v3, apps nativas y automatización · agente: Arena
- **Base de datos y Edge Functions (`supabase/migration_platform_v2.sql`, `app-updates`, `ads-feed`, `catalog-links`, `telegram-agent`):**
  - Añadido origen `'editor'`, `catalog_slug`, `follow_up_at`, `follow_up_note` en `web_leads`/`web_quotes`, y vínculo `converted_contract_id` en `web_quotes`.
  - Añadido `is_permanent` en `web_catalog_links` y comprobación unificada contra `web_projects` en `catalog_claim_link` y `catalog-links?check=...`.
  - Añadidos triggers `web_contracts_signed_bot_card` (contrato firmado → Telegram) y `web_referrals_stage_bot_card` (avance de etapa en referidos → Telegram), recordatorios automáticos de seguimiento en `tickUnlocked()`, monitoreo diario `?op=health` vía `pg_cron` (`studiolexair-health-check`) para sitios caídos y cuotas Supabase/D1 (`get_infra_quota_snapshot()`), más `catalog_slug` en tarjetas de prospecto.
  - Ads v3: columnas `ab_group`, `variant_label`, `target_devices`, `target_langs` en `web_ads`, tabla `web_ad_project_stats`, soporte A/B 50/50, dispositivo/idioma y vista QA `?preview=`/`?ad_preview=` en `ads-feed`, `ads.ts`, `SiteAds.tsx` y `public/ads.js`.
  - Ecosistema de apps y auditoría: `web_app_releases` (`avs` `1.1.0` + `lexairdownload` `0.1.0-dev`), RPC `record_release_metric`, Edge Function `app-updates` (`GET`/`POST`), tabla `web_admin_audit`, y `ambassador_monthly_goal` en `web_site_settings`.
- **Conversión comercial (`/admin`, `/editor`, `/planes`, `/portafolio`):**
  - En `/admin > Prospectos`, conversión en 1 clic a contrato (`/contrato/:id`) o propuesta (`/para/:slug`) desde prospectos y cotizaciones con folio, más agenda de seguimiento (`follow_up_at`).
  - Tras publicar un proyecto en `/admin > Publicar`, aviso «¿Crear anuncio para…?», prellenando `/admin > Anuncios`.
  - En `/planes` (`SalesTools.tsx`), coincidencia de demos reales en vivo del portafolio y plazo estimado tras el diagnóstico; en `/portafolio` (`Repository.tsx`), tarjetas verificadas con resumen `Antes` / `Después` y enlace directo `?ver=<slug>`.
- **Editor (`/editor`) y rutas personalizadas (`EditorPage.tsx`, `CatalogLinkPanel.tsx`, `listImport.ts`):**
  - Importador rápido de listas CSV/WhatsApp (`Nombre - Precio - Categoría`), acceso directo «Móvil 390 px», comparativa clara «Prueba gratis 24 h vs. Plan permanente», comprobación de `/slug` en vivo y botón «Solicitar esta web exacta a Studio Lexair» (`source: 'editor'`).
- **Embajadores (`/embajadores` y `/admin`):**
  - Kit descargable de historias 9:16 (PNG 1080×1920 con QR y código `EMB-`, `src/lib/ambassadorKit.ts`), simulador interactivo por mezcla de planes, detalle por etapa y barra opcional de reto mensual configurable en `/admin > Embajadores` conservando intactos los 5 rangos oficiales.
- **Apps nativas (`/avs/`, `/lexairdownload/` y `/admin > Resumen`):**
  - `/avs/` expone notas de versión, `SHA-256` copiable y contador anónimo de descargas sincronizado con `app-updates`.
  - `/lexairdownload/` se mantiene honesta («en desarrollo — aún no hay un paquete publicado») con notas del estado actual y botón «Me interesa cuando salga» conectado a `app-updates` (`event: 'interest'`).
  - `/admin > Resumen` incorpora panel «A quién escribir hoy y vencimientos», gestión de versiones/contadores de apps nativas y registro reciente de auditoría (`web_admin_audit`).
- **Verificación:** migración aplicada (`201`) y 4 Edge Functions desplegadas y probadas en vivo; `npx tsc --noEmit`, `npx vitest run` (incluyendo `listImport.test.ts` y extensiones en `ads.test.ts`, `leads.test.ts`, `AdminPage.test.tsx`) y `npm run build` (`vite build` + `vite build lexairdownload`).

## 2026-11-17 · Panel dedicado de embajadores (`/embajadores/panel`) · agente: Arena
- **Ruta independiente sin cabecera ni pie públicos (`src/components/AmbassadorPortalPage.tsx`, `src/App.tsx`, `src/embajadores.css`, `src/lib/ads.ts`):**
  - Creada la ruta `/embajadores/panel` (`noindex, nofollow`, excluida de anuncios en `DEFAULT_EXCLUDE_PATHS`) con barra lateral colapsable en PC al pasar el cursor y menú hamburguesa en móvil (misma arquitectura limpia que `/admin`).
  - Organiza el panel del embajador en secciones limpias sin amontonar tarjetas en columnas estrechas: `Resumen` (rango, progreso, reto mensual, KPIs y acciones rápidas), `Enlace y Kit 9:16` (enlace personal, mensaje WhatsApp y vista previa + descarga PNG `1080×1920`), `Referidos` (alta rápida + seguimiento de 5 etapas), `Rangos y simulador` (`RankScaleAndSimulator` compartido) y `Datos de cobro` (`PayoutCard`).
- **Redirección automática y sin parpadeos tras entrar o completar registro (`src/components/Embajadores.tsx`):**
  - Al iniciar sesión desde `/embajadores#acceso`, entrar a `/embajadores#acceso` con sesión activa o terminar `Completa tu registro`, se envía automáticamente al usuario a `/embajadores/panel`.
  - Corregido el estado de carga de perfil por `userId` (`waitingProfile`) para evitar el parpadeo breve de `Completa tu registro` mientras carga el perfil real desde Supabase.
- **Verificación:** `npx tsc --noEmit`, `npx vitest run` (actualizado `src/components/Embajadores.test.tsx` cubriendo redirección, registro completo -> `/embajadores/panel` y pestañas del portal) y `npm run build`.

## 2026-11-17 · Verificación real de proyectos en Anuncios + corrección de iconos y tabla (`/admin`) · agente: Arena
- **Verificación en vivo multi-capa (`supabase/migration_ads_verify.sql`, `ads-feed?op=verify`, `public/ads.js`, `src/lib/ads.ts`, `src/admin/AdsAdmin.tsx`):**
  - Creada la tabla `public.web_ad_project_pings` y la función segura `public.record_ad_ping(p_project, p_source)` para registrar automáticamente cada llamada entrante (`ads.js`, `web`, `api`, `app`) sin depender solo de inspecciones HTML.
  - Ampliado `ads-feed` con `GET ?op=verify`: consulta los proyectos activos de `web_projects`, `web_ad_project_stats` y `web_ad_project_pings`, e inspecciona en paralelo el HTML y los chunks JS publicados de cada sitio para reportar el estado real (`Conectado`, `Código listo`, `Sin detectar` o `Sin respuesta`).
  - Reemplazada la lista estática `BUILTIN_INTEGRATED` en `AdsAdmin.tsx` por la comprobación real automática al abrir `Estado` (y botón `Verificar ahora`), fusionando proyectos en vivo de `web_projects`.
- **Corrección visual en `/admin > Anuncios` (`src/components/Icon.tsx`, `src/styles.css`, `src/admin/AdsAdmin.tsx`):**
  - Añadidos los glifos faltantes (`sliders`, `layout`, `zap`, `checkCircle`, `upload`, `trash`, `activity`, `filter`) en `Icon.tsx` para eliminar el icono de globo repetido en KPIs, tarjetas de formato/frecuencia, subida de archivos y botones.
  - Separada la cuadrícula de edición (`.adm-ads-form-grid` 2 columnas) de la vista inferior (`.adm-ads-grid` ancho completo `1fr`) y añadidos los estilos de contraste de `.adm-status-pill` (`.is-ok`, `.is-ready`, `.is-warn`, `.is-err`, `.is-muted`) y `.adm-ad-status-list`, eliminando el recorte de columnas `Clics` / `Acciones` en `Campañas`.
- **Verificación:** migración aplicada en Supabase (`201`), Edge Function `ads-feed` desplegada y probada en vivo (`?op=verify`), `npx tsc --noEmit`, `npx vitest run` y `npm run build`.

## 2026-11-17 · Panel dedicado de colaboradores (`/colaboradores/panel`) · agente: Arena
- **Dashboard independiente sin cabecera ni pie públicos (`src/components/portal/CollaboratorPortalPage.tsx`, `src/App.tsx`, `src/portal.css`):**
  - Creada la ruta `/colaboradores/panel` (`noindex, nofollow` en `pageMeta.ts` y `public/_headers`, excluida de anuncios en `DEFAULT_EXCLUDE_PATHS` y `ads-feed`) con la misma barra lateral colapsable en PC al pasar el cursor y menú hamburguesa en móvil que `/admin` y `/embajadores/panel`.
  - Organiza el portal del cliente en 6 vistas limpias: `Resumen` (KPIs, visor de web, estado actual y resumen de analíticas/ajustes), `Analíticas` (14 días y dispositivos), `Kit QR` (descarga PNG + copia de enlace), `Estado y entrega` (fases, barra de pago CUP y bóveda de entrega), `Ajustes y mejoras` (revisiones restantes, solicitudes y mejoras de plan) y `Vincular proyecto` (código `LEX-XXXX-XXXX` y cambio rápido entre proyectos).
- **Redirección automática al iniciar sesión (`src/components/Colaboradores.tsx`, `src/components/portal/Access.tsx`):**
  - Al iniciar sesión desde `/colaboradores` o entrar con sesión activa (excepto si se consulta explícitamente `/colaboradores#como-empezar`, donde aparece un acceso directo limpio), abre automáticamente `/colaboradores/panel` conservando el canje automático del código `LEX-`.
- **Verificación:** `npx tsc --noEmit`, `npx vitest run` (añadido `src/components/portal/CollaboratorPortalPage.test.tsx`) y `npm run build`.

## 2026-11-17 · Pantalla de carga editorial, reseñas verificadas, confianza y catálogo mejorado · agente: Arena
- **Reseñas y estrellas verificadas por cuenta (`supabase/migration_reviews.sql`, `src/lib/reviews.ts`, `src/components/ReviewsSection.tsx`, `src/admin/ClientsAdmin.tsx`):**
  - Creada la tabla `public.web_reviews` y la función segura `public.submit_verified_review(p_rating, p_author_name, p_business_name, p_comment)` (`SECURITY DEFINER`) restringida a cuentas autenticadas de StudioLexair, derivando en servidor el rol verificado (`Cliente verificado`, `Embajador verificado`, `Cliente y Embajador` o `Miembro StudioLexair`) desde `web_collaborator_links` y `web_ambassadors`.
  - Integrado `<ReviewsSection />` en la portada (`LandingPage.tsx#resenas`) con promedio real, desglose por estrellas (5 a 1), filtro por rol, estado vacío honesto y compositor autenticado (o botones directos a `/colaboradores` y `/embajadores#acceso` si no hay sesión).
  - Añadida la pestaña `Reseñas` en `/admin > Clientes` (`ClientsAdmin.tsx`) para mostrar/ocultar, destacar o eliminar reseñas con registro en auditoría.
  - Añadido acceso directo `Dejar reseña` (`/#resenas`) en `/colaboradores/panel` y `/embajadores/panel`.
- **Pantalla de carga animada y velocidad (`src/components/PageLoader.tsx`, `index.html`, `src/styles.css`):**
  - Añadida pantalla de carga editorial animada (una vez por sesión en páginas públicas, omitida en paneles privados, respetando `prefers-reduced-motion`, con botón `Saltar` y límite máximo no bloqueante).
  - Añadido `<link rel="preload" as="image" type="image/webp" href="/brand/hero-editorial.webp" />` y `fetchPriority="high"` en la imagen principal del hero.
- **Confianza, cierre de ventas y catálogo interactivo (`src/LandingPage.tsx`, `src/components/Repository.tsx`, `src/editor/templates.ts`, `src/components/TemplatesPage.tsx`, `src/components/templates.css`):**
  - Añadida la franja en vivo `TrustStrip` (proyectos activos, calificación real verificada, contrato/entrega por fases y acceso a las 12 plantillas) y la sección `TrustGuarantees` (`#garantias`) antes del configurador.
  - Enriquecidas las 12 plantillas de `templateDoc()` con filtros interactivos de producto (`productFilters: true`), cinta promocional, insignias `oferta` / `nuevo`, precio anterior tachado, lista de beneficios y bloque de horario de atención, además de filtro por rubro y buscador en `/catalogo/plantilla` y llamada directa bajo `Repository`.
- **Verificación:** migración aplicada en Supabase (`201`), comprobado bloqueo anónimo en `submit_verified_review` (`401`), `npx tsc --noEmit`, `npx vitest run` (incluyendo `PageLoader.test.tsx`, `ReviewsSection.test.tsx` y `templates.test.ts`) y `npm run build`.

## 2026-11-17 · Novedades dinámicas del modal PWA y pantalla de carga de 4 s en cada recarga · agente: Arena
- **Modal de actualización dinámico (`public/release-notes.json`, `src/components/PwaStatus.tsx`, `public/sw.js`, `public/_headers`):**
  - Reemplazadas las viñetas estáticas antiguas (`Portada más visual`, `Embajadores interactivos`, `Proceso más claro`) por `DEFAULT_RELEASE_NOTES` actualizado y carga en vivo desde `/release-notes.json` (`Cache-Control: no-store`, sin caché en `sw.js`) para mostrar las novedades reales de la versión entrante antes de pulsar **Actualizar ahora**.
- **Pantalla de carga en cada recarga con duración mínima de 4 segundos (`src/components/PageLoader.tsx`, `src/styles.css`):**
  - Eliminado el bloqueo por pestaña en `sessionStorage` para que la pantalla animada aparezca en cada carga o recarga con un mínimo garantizado de `4000 ms`, doble anillo giratorio, halo pulsante, pasos progresivos y barra de avance de `4 s`.
- **Verificación:** `npx tsc --noEmit`, `npx vitest run` (`PageLoader.test.tsx` y `PwaStatus.test.tsx`) y `npm run build`.

## 2026-11-17 · Integración integral Platform v3 (UX/CRO/SEO/Realtime/Ecosistema v2) · agente: Arena
- **Migración SQL y Edge Functions (`supabase/migration_platform_v3.sql`, `supabase/functions/ads-feed/index.ts`, `supabase/functions/telegram-agent/index.ts`, `functions/r/[code].ts`):**
  - Corregido `submit_verified_review` para consultar `web_collaborator_links.owner_user_id` y guardar automáticamente `project_slug` y `project_url`.
  - Añadidas columnas de aprobación por fase (`client_approved_phase`, `client_approved_at`) y RPC `approve_collaborator_phase(uuid, smallint)`, leaderboard anónimo `top_ambassadors_month()`, `web_ads.target_paths` con filtrado por ruta en `ads-feed`, vigencia/cupos (`valid_until`, `weekly_slots`) en `open_custom_proposal`, tabla `web_health_checks` alimentada por `runHealthCheck()`, y función `functions/r/[code].ts` para vista previa Open Graph de embajadores y redirección a `/?emb=...#precios`.
- **Portada, UX, CRO y SEO (`src/LandingPage.tsx`, `src/components/Layout.tsx`, `src/components/Plans.tsx`, `src/components/Configurator.tsx`, `src/components/ReviewsSection.tsx`, `src/components/RoiCalculator.tsx`, `src/components/CommandPalette.tsx`, `src/components/SectorLandingPage.tsx`, `src/components/PlansIdleNudge.tsx`, `src/ProposalPage.tsx`, `index.html`, `src/App.tsx`):**
  - Añadidos chips de rubro en Hero, cambio de moneda CUP/USD/MLC y `RoiCalculator` en `#precios`, tooltips contextuales `?` en `PlanCompare`, configurador guiado en 3 pasos, barra móvil inferior fija, buscador global `Ctrl+K` (`CommandPalette`), enlaces `Ver web de este cliente` en reseñas verificadas, esqueletos de carga (`Skeleton.tsx`), rutas SEO `/webs-para/:rubro`, JSON-LD `ProfessionalService` + `OfferCatalog` + `AggregateRating`, aviso discreto en `/planes` (`PlansIdleNudge`) y comparativa de valor + vigencia en `/para/:slug`.
- **Portales v2, Ads v2 y Operación `/admin` (`src/components/portal/CollaboratorPortalPage.tsx`, `src/components/AmbassadorPortalPage.tsx`, `src/admin/AdsAdmin.tsx`, `src/admin/ClientsAdmin.tsx`, `src/AdminPage.tsx`, `src/components/SiteStatus.tsx`, `src/lib/{exportData,reportCard,health}.ts`):**
  - Colaboradores v2: aprobación interactiva de fase, informe mensual descargable en PNG (`downloadMonthlyReport`), tarjeta de recomendación a embajadores y escucha Realtime.
  - Embajadores v2: Top 3 anónimo, enlace corto `/r/EMB-XXXXXX` y 3 textos listos para WhatsApp/Instagram.
  - Operación y Ads v2: alertas en tiempo real en `/admin`, buscador `Ctrl+K` interno, exportaciones CSV/JSON protegidas contra inyección de fórmulas, segmentación por `target_paths`, barras visuales de CTR A/B e historial de disponibilidad y latencia de 30 revisiones en `SiteStatus`.
- **Verificación:** `migration_platform_v3.sql` aplicada (`HTTP 201`), pruebas SQL transaccionales con `ROLLBACK`, deploy de `ads-feed` y `telegram-agent`, `npx tsc --noEmit`, `npx vitest run` (`46/46` archivos, `418/418` pruebas) y `npm run build`.

## 2026-11-17 · Integración completa de Stock Desk 2 en Studio Lexair (`/stockdesk` y `/stockdesk/app/`) · agente: Arena
- **Base de datos y acceso exclusivo (`supabase/migration_stockdesk.sql`):**
  - Añadida `web_collaborator_links.stockdesk_enabled`, helper `public.has_stockdesk_access(uuid)`, RPC `public.stockdesk_access_status()` y tabla `public.web_stockdesk_snapshots` con RLS restringido a colaboradores verificados y `ADMIN`.
  - Actualizado `public.web_projects` (`slug = 'stock-desk'`) con `project_url = 'https://studiolexair.ddns.net/stockdesk'` y `embeddable = true`.
- **Sub-aplicación Stock Desk 2 (`/stockdesk/app/`) con candado estricto y respaldo en la nube:**
  - Importados los 60 archivos de `StudioLexair/Stock-Desk-2/app/` en `public/stockdesk/app/` (+ `public/stockdesk/assets/`).
  - Reemplazada la antigua URL retirada (`bfuywgwaabzigghhonyq.supabase.co`) y referencias obsoletas (`EnZona`, texto gratuito) por `js/modules/studiolexair-cloud.js`, `js/pages/licencia.js`, `js/app.js`, `js/router.js`, `js/pages/landing.js` y `js/pages/settings.js`: el acceso en línea exige sesión válida en `ywrspyrplgwxkwdboaiz` verificada por `stockdesk_access_status()`, sin bypass por hash, e incluye guardado/restauración de respaldos en `web_stockdesk_snapshots` y etiqueta `<script src="/ads.js" data-project="stock-desk">`.
- **Portada dedicada, repositorio, portales, SW, headers y anuncios:**
  - Añadidos `src/components/StockDeskPage.tsx` (`/stockdesk`), `src/lib/stockdesk.ts`, acceso directo `Abrir Stock Desk Online` en `/colaboradores/panel`, interruptor `Acceso a Stock Desk Online incluido` en `/admin > Clientes`, entrada en menú `Más` / `Ctrl+K` / footer, compatibilidad de slugs `stock-desk`/`stockdesk` en `ads.js` / `ads.ts` / `ads-feed`, exclusión de `/stockdesk/app/` en `public/sw.js` y reglas `SAMEORIGIN`/`CSP` en `public/_headers` (sin alterar `/avs/` 1.5.0 ni `stockdesk-flutter`).
- **Verificación:** migración aplicada en `ywrspyrplgwxkwdboaiz` (`50` tablas públicas, `stockdesk_access_status()` anónimo devuelve `allowed: false`), `ads-feed` desplegada, `npx tsc --noEmit`, `npx vitest run` (`47/47` archivos, `424/424` pruebas), `node --check` sobre JS modificado y `npm run build`.

## 2026-11-17 · Unificación comercial de StockDesk v1, firmas PNG de marca y compatibilidad CORS Flutter · agente: Arena
- **Comprobante PNG con firma dual (`src/lib/contractCanvas.ts`, `src/components/SignContract.tsx`, `src/lib/contracts.test.ts`):**
  - Actualizado `drawComprobante()` con alto dinámico (`1080×1500+`), logotipo de Studio Lexair en la cabecera (`/brand/logo-square-256.webp` con respaldo tipográfico `SL`), bloque lado a lado de `Firma del cliente` y firma vectorial caligráfica `Firma de la marca` (`Yolexis · Studio Lexair`), sello `VERIFICADO` y pie sin solapamientos.
- **Migración comercial de `stockdesk-lexair.vercel.app` y unificación `StockDesk` (`src/components/StockDeskPage.tsx`, `src/data/repo.ts`, `src/components/Layout.tsx`, `src/components/Repository.tsx`, `src/admin/AdsAdmin.tsx`, `public/ads.js`, `public/stockdesk/app/`):**
  - Incorporada la oferta comercial completa en `/stockdesk`: héroe *Tu negocio, en orden.*, pilares `Inventario / Ventas / Reportes`, planes *Esencial / Profesional / Negocio* en modalidad `Mensual` (`7.500 / 9.000 / 11.000 CUP/mes`) y `Vitalicia` (`12.500 / 16.000 / 20.000 CUP`) marcados como en preparación (Transfermóvil/efectivo, sin pasarela automática ni descargas inventadas), hoja de ruta offline en desarrollo, 6 preguntas frecuentes y formulario preparador de consultas por WhatsApp (`+53 5267 8747`) o correo (`stockdesk.oficial@gmail.com`).
  - Eliminada toda nomenclatura de `Stock Desk 2` / `SD2` y consolidado todo bajo `StockDesk` (`slug = 'stockdesk'`), manteniendo el acceso web `/stockdesk/app/` restringido a colaboradores verificados y la base de datos propia de StockDesk intacta.
- **Base de datos, anuncios Flutter y cabeceras (`supabase/migration_stockdesk_v1_unify.sql`, `supabase/functions/ads-feed/index.ts`, `public/_headers`):**
  - Unificada la fila de `web_projects` (`slug = 'stockdesk'`, `title = 'StockDesk'`, `project_url = 'https://studiolexair.ddns.net/stockdesk'`), normalizadas campañas/alcance/estadísticas/pings heredados de `stock-desk` -> `stockdesk` sin perder cifras, actualizado el enlace del anuncio existente hacia `/stockdesk` y añadida deduplicación de reintentos en `record_ad_event` (`click` e `impression`).
  - Configurado `Access-Control-Allow-Origin: *` y `Cross-Origin-Resource-Policy: cross-origin` en `/portfolio/*` y `/brand/*` para carga directa de medios en clientes Flutter Web, y `X-Frame-Options: DENY` + `frame-ancestors 'none'` en `/stockdesk/app/*`.
- **Verificación y retiro de Vercel:** pruebas `tsc`, `vitest` y `npm run build`, despliegue de `ads-feed` y Cloudflare Pages preservando `/avs/` `1.5.0` (`9a1696d6`), comprobaciones en vivo de `ads-feed` GET/POST/reintento/CORS, y eliminación del proyecto independiente `stockdesk-lexair` (`prj_h2M74YtRJEUPiswxqFFHzTpRTYkt`) en Vercel una vez validado `/stockdesk` en producción.

## 2026-11-17 · Detección rápida de actualizaciones, protección uniforme en /admin y escudo anticlonación · agente: Arena
- **Detección inmediata de versiones (`src/pwa.ts`, `src/components/PwaStatus.tsx`, `src/App.tsx`, `src/components/Layout.tsx`, `vite.config.ts`, `src/vite-env.d.ts`):**
  - Movido `<PwaStatus />` al nivel raíz (`AppRoutes`) para detectar novedades también en `/admin`, `/colaboradores/panel`, `/embajadores/panel`, `/editor` y `/catalogo/...`.
  - Inyectado `__APP_VERSION__` desde `public/release-notes.json` en el build; `registerServiceWorker()` ahora consulta `/sw.js` con `updateViaCache: 'none'` y compara `/release-notes.json` (`cache: 'no-store'`) al montar, al enfocar/volver a la pestaña, al recuperar red y cada `30 s`, mostrando el aviso una sola vez por versión si se pospone en la sesión.
- **Misma protección anticopia e imágenes en `/admin` y toda la plataforma (`src/components/ContentGuard.tsx`, `src/styles.css`, `src/admin/AdsAdmin.tsx`, `public/stockdesk/app/index.html`, `lexairdownload/`):**
  - Eliminada la exención `OPEN_PREFIXES = ['/admin', '/colaboradores']` y `.allow-select`: ahora todas las rutas y sub-apps (`Studio Lexair`, `/admin`, portales, `/stockdesk/app/` y `/lexairdownload/`) bloquean selección de texto (`selectstart`, `user-select: none`), copia/corte (`copy`, `cut`), arrastre de imágenes/SVG/vídeo/canvas, menú contextual y teclas de inspección/guardado (`F12`, `Ctrl+U`, `Ctrl+S`, `Ctrl+Shift+I/J/C`), manteniendo operativos los campos de formulario, botones de copia programática y `[data-copiable]`.
- **Sistema anticlonación y antiarchivadores (`functions/_middleware.ts`, `src/lib/antiClone.ts`, `vite.config.ts`):**
  - Añadido middleware en el borde (`functions/_middleware.ts`) que bloquea descargadores/archivadores (`SaveWeb2Zip`, `HTTrack`, `Cyotek WebCopy`, `SiteSucker`, `wget`, `Scrapy`, etc.), bloquea rutas fuente/`.map`/`.git` y frena hotlinks externos a `/assets/*` y `/stockdesk/app/*` (conservando intactos `/portfolio/*`, `/brand/*`, `/ads.js`, `/r/*` y `/avs/*`), junto a cabecera `X-Robots-Tag: noarchive`.
  - Añadido `enforceOriginLock()` en el arranque y en `ContentGuard` (más guarda equivalente en `/stockdesk/app/` y `/lexairdownload/`) para invalidar copias ejecutadas desde `file://`, dominios ajenos o firmas de clonadores web, más `legalComments: 'none'` y `sourcemap: false` en Vite.
- **Verificación:** `npx tsc --noEmit`, `npx vitest run`, `npm run build`, despliegue en Cloudflare Pages preservando `/avs/` `1.5.0` y pruebas en vivo contra `https://studiolexair.ddns.net/`.

## 2026-11-17 · StockDesk como página directa de producto, límite de 3 meses gratis y corrección global de UI/CSS · agente: Arena
- **StockDesk como página de producto propia (`src/App.tsx`, `src/components/StockDeskPage.tsx`, `src/styles.css`):**
  - Movida la ruta `/stockdesk` fuera de `<Layout />` para que funcione como producto independiente dentro de la plataforma (como `/avs/` y `/lexairdownload/`), con cabecera y pie propios de **StockDesk · Producto de Studio Lexair**, enlace discreto a Studio Lexair y slots `<SiteAds projectSlug="stockdesk" />`.
  - Reemplazada la imagen tipo previsualizador (`/portfolio/stockdesk-desktop.webp`) por una vista funcional interactiva con pestañas (`Inventario`, `Ventas`, `Reportes`) directamente en portada, manteniendo la captura únicamente en la tarjeta del repositorio general.
- **Límite de 3 meses (90 días) gratis para colaboradores (`supabase/migration_stockdesk_collaborator_90d.sql`, `src/lib/stockdesk.ts`, `src/admin/ClientsAdmin.tsx`, `public/stockdesk/app/`):**
  - Añadida columna `stockdesk_expires_at` en `public.web_collaborator_links` y actualizadas `claim_project_with_code()`, `has_stockdesk_access()` y `stockdesk_access_status()` en Supabase (`ywrspyrplgwxkwdboaiz`) para conceder 90 días desde la activación (o desde `created_at` en vínculos existentes) y bloquear con `trial_expired` al vencer, mostrando días restantes en `/stockdesk` y control de renovación (`+90 días desde hoy`) en `/admin > Clientes`.
  - Verificado de solo lectura que la base de datos y claves de firma propias de StockDesk (`STOCKDESK_DATABASE_URL`, `STOCKDESK_DOCUMENT_HMAC_KEY`, etc.) pertenecen únicamente a `stockdesk-app-lexair` y `stockdesk-consola-lexair` en Vercel y no están incluidas en los tokens de Supabase de Studio Lexair, manteniéndolas intactas y sin copiar credenciales.
- **Corrección integral de estilos en `/stockdesk`, `/admin` y toda la plataforma (`src/styles.css`, `src/admin/AdsAdmin.tsx`, `src/components/StockDeskPage.tsx`):**
  - Añadidos estilos faltantes en `src/styles.css` para `.field select` y `<select>` dentro de tarjetas/secciones, `.badge` y `.tag`, `.grid--2`/`.grid--3` (junto a `.grid-2`/`.grid-3`), `.field--wide`, `.btn-primary`/`.btn-outline`/`.btn-sm`, `.adm-tabs`/`.adm-tab`, `.adm-alert`, `.adm-card__head`, `.adm-form-stack`, `.adm-empty` y `.adm-cup-inline`.
  - Normalizados los botones de `src/admin/AdsAdmin.tsx` a `btn--primary`, `btn--ghost` y `btn--small`.
- **Verificación:** migración SQL aplicada y comprobada en vivo, `npx tsc --noEmit`, `npx vitest run`, `npm run build` (`vite build` + `lexairdownload`), despliegue en Cloudflare Pages preservando `/avs/` `1.5.0` y comprobación HTTP en producción.

## 2026-11-17 · Contraste en botones presionados y mapa funcional de controles · agente: Arena
- **Corrección de contraste en botones/pestañas presionadas y activas (`src/polish.css`, `src/portal.css`, `src/styles.css`):**
  - Resuelta la colisión en la que `.tool-tabs .seg__btn` (`polish.css`) sobrescribía `background: var(--card)` sobre `.seg__btn.is-on` (`portal.css`) manteniendo `color: #ffffff`, dejando en blanco el botón presionado/activo (`image-49.png`).
  - Añadidas reglas explícitas con estados `:hover`, `:active`, `.is-on`, `[aria-selected="true"]` y `[aria-pressed="true"]` en `.tool-tabs .seg__btn`, `.seg__btn`, `.espejo__pick .seg__btn`, `.repo-filter`, `.btn--*`, `.adm-nav__item.is-active`, `.adm-tab.is-on` y `.sd-showcase__tab.is-on`.
- **Sistema de mapeo funcional de controles (`src/lib/controlMap.ts`, `src/components/ControlMapModal.tsx`, `src/components/Layout.tsx`, `src/Pages.tsx`, `src/AdminPage.tsx`, `src/components/portal/CollaboratorPortalPage.tsx`, `src/components/AmbassadorPortalPage.tsx`, `src/components/StockDeskPage.tsx`):**
  - Implementado motor de mapeo persistente en `localStorage` (`studiolexair_control_map_v1`) con resolución automática de colisiones, lectura por código físico (`Digit*`/`Key*` para combinaciones `Alt+*`), bloqueo automático de atajos reservados (`F12`, `Ctrl+C/V/X/A/S/U/R/W/T/N/P`, `Ctrl+Shift+I/J/C`) y suspensión automática al escribir en formularios o dentro de modales.
  - Añadidos botón y modal **Mapa funcional de controles** (`ControlMapButton` + `ControlMapModal`) con ejecución directa por clic, filtrado, captura interactiva de teclas y restablecimiento individual o total en la web global (`Alt+M`), herramientas de `/planes` (`Alt+T`, `Alt+1..4`, `Alt+Q`), `/admin` (`Alt+M`, `Alt+1..0`, `Alt+R`, `Alt+B`, `Alt+W`), Portal Colaborador (`Alt+M`, `Alt+1..6`, `Alt+S`, `Alt+R`, `Alt+B`), Panel Embajador (`Alt+M`, `Alt+1..5`, `Alt+C`, `Alt+P`, `Alt+R`, `Alt+B`) y `/stockdesk` (`Alt+M`, `Alt+1..3`, `Alt+T`, `Alt+P`, `Alt+A`, `Alt+Q`), además de buscador `Ctrl+K` en portales y badges `<kbd aria-hidden="true">` en escritorio.
- **Verificación:** `npx tsc --noEmit`, `npx vitest run` (`src/lib/controlMap.test.ts` + `src/components/ControlMapModal.test.tsx`), `npm run build` (`vite build` + `lexairdownload`), despliegue en Cloudflare Pages preservando `/avs/` `1.5.0` y comprobación HTTP en producción.










