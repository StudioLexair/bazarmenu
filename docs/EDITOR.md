# Editor de catálogos: arquitectura y guía de trabajo

## Archivos principales
| Archivo | Qué contiene |
|---|---|
| `src/editor/catalogModel.ts` | Tipos de objetos, `makeObject`, `normalizeObject` (migraciones), `parseDoc`, páginas, imán a cuadrícula, historial. |
| `src/editor/CatalogRender.tsx` | Renderizador compartido: edición (`edit`) y vista pública. Incluye botones, productos, ficha, menú, carrito y bloques. |
| `src/editor/catalog.css` | Estilos de la vista pública (`cx-`) y del editor (`cxe-`). El bloque final es v5. |
| `src/components/EditorPage.tsx` | Pantalla del editor: pestañas Añadir / Páginas / Objeto / Negocio, arrastre, panel de propiedades, vista «Probar». |
| `src/components/CatalogPage.tsx` | Vista pública `/catalogo/:slug`. Navegación entre páginas, ficha de producto y carrito. |
| `src/editor/catalogModel.test.ts` | Pruebas unitarias (Vitest). |
| `tests/e2e/*.mjs` | Pruebas de navegador (Playwright). `cx-v5-test.mjs` es la más reciente. |

## Tipos de objeto (`ObjType`)
`fondo`, `texto`, `imagen`, `boton`, `navbar`, `forma`, `producto`, `carrito`, `icono`, `emoji`, `hamburguesa`, `detalle` (ficha de producto) y `bloque`.

### Bloques (v5)
`bloque` es un solo tipo con un campo `kind` que elige una de 20 plantillas (`BLOQUE_KINDS`): título, cita, beneficios, pasos, pregunta frecuente, testimonio, estadística, cuenta atrás, cupón, insignia, separador, banner, tarjeta, redes sociales, ubicación, vídeo, tabla de precios, llamar, franja de texto y característica.
- Los textos por defecto, el tamaño, el icono y si usa enlace están en `BLOQUE_INFO`.
- Campos comunes: `titulo`, `texto` (una línea por elemento, o `Nombre | valor`), `bg`, `color`, `accent`, `link`.
- Un `kind` desconocido se normaliza a `titulo`.

## Cómo añadir un tipo o un bloque nuevo
1. Añade el tipo a `CatalogObj` y a `OBJ_TYPES` (si es un tipo nuevo), y su etiqueta en `OBJECT_LABELS`.
2. En `makeObject` crea el objeto con valores por defecto. En `normalizeObject` corrige valores heredados.
3. En `CatalogRender.tsx` añade el caso en `ObjectView` (o un componente como `BloqueView`).
4. En `EditorPage.tsx` añade el icono (`ICON`), la ayuda (`HINT`), el caso del panel en `ObjectProps` y, si aplica, el mosaico en «Añadir».
5. Pruebas: un caso en `catalogModel.test.ts` y una comprobación en `tests/e2e/`.

## Gotchas conocidos
- **Tema oscuro global** (`src/styles.css`): `h1–h3` y los campos heredan color claro. El bloque final de `catalog.css` lo corrige con `color: inherit` y colores fijos. Si añades un contenedor nuevo, usa esas clases.
- **Escala**: el lienzo se diseña a 1200 px. `U(v)` convierte unidades de diseño a píxeles (`--cu`). No pongas píxeles fijos en el lienzo.
- **Vista pública**: `openLink` y `runAction` son las únicas funciones que abren enlaces. Usan `safeUrl`; no abras URLs sin pasar por ahí.
- **Pruebas e2e**: las vistas públicas se prueban con `page.route` sobre `**/functions/v1/catalog-links**`. No se usan datos reales.
- **Migraciones**: un cambio de formato debe conservar los documentos guardados. Añade la migración en `normalizeObject` o `parseDoc`, y una prueba.

## Pendientes conocidos (v5)
- «Mecánicas» del editor: el usuario debe confirmar qué quiere (ver `docs/CAMBIOS.md`).
- Subida de imágenes: hoy se guardan como data URL dentro del documento. Decidir almacenamiento aparte.
- Probar el flujo completo con un catálogo publicado de verdad (requiere sesión).
- Revisar la vista móvil en un teléfono real.


## Ajustes por dispositivo
- `useCatalogDevice.ts` detecta ancho: móvil ≤599 px, tableta 600–899 px, escritorio ≥900 px y responde a cambios. La vista «Probar» permite elegir explícitamente el dispositivo.
- `CatalogObj.responsive` es opcional y puede guardar `mobile` y `tablet`: `hidden`, `order` (`first`/`last`) y `width` (50/75/100). La normalización descarta valores no admitidos y los documentos antiguos mantienen el comportamiento automático. Los ajustes no cambian coordenadas de escritorio. El carrito sigue visible y fijo.
- El orden afecta a la composición responsive, no cambia el orden de capas; el ancho se mide respecto a la columna asignada. Por ahora no hay coordenadas libres ni tamaño independiente por dispositivo.


## Contenedores inteligentes básicos
- `Page.flowGroups` agrupa referencias a objetos existentes para la vista adaptable. Cada grupo tiene id, nombre, miembros, dirección (columna/fila adaptable) y separación en píxeles. Se crea desde Capas tras seleccionar al menos dos objetos; no admite fondos, carritos ni membresía doble.
- En escritorio los objetos mantienen su posición original; en móvil/tableta el renderizador compartido los inserta en un contenedor CSS de cuadrícula. El orden interno sigue el orden responsive; los ajustes de ocultar y ancho individuales siguen aplicándose. Quitar un contenedor no borra sus objetos.
- `normalizeFlowGroups` valida pertenencias, límites y referencias; `duplicatePage` remapea los ids, `removeObject` limpia grupos inválidos. Los documentos anteriores sin grupos siguen funcionando. No hay anidamiento, edición por arrastre dentro del contenedor ni agrupación permanente de edición.


## Diseño libre por dispositivo (versión inicial)
- `deviceLayout` en página puede conservar `free` por móvil/tableta; su ausencia significa distribución automática. `responsive.<dispositivo>.rect` conserva `x`, `y`, `w`, `h` de forma independiente; referencia móvil 390 unidades y tableta 768. `normalizeDeviceRect` descarta valores incompletos o no finitos y limita tamaño y posición. `defaultDeviceRect` calcula una posición inicial a partir del escritorio sin modificarlo. Duplicar página conserva datos.
- En «Página → Diseño por dispositivo» se activa el modo libre independientemente para móvil/tableta. Al activarlo se copian posiciones iniciales desde escritorio; no altera el diseño de escritorio. En «Objeto → Adaptación por dispositivo» se editan X, Y, ancho y alto mediante números; «Probar» y el catálogo usan `CatalogRender`. El lienzo escala proporcionalmente según el ancho; su altura crece hasta el objeto visible más bajo. Al volver a automático se conservan las coordenadas guardadas.
- En modo libre los contenedores y ajustes automáticos de orden/ancho no se aplican, pero no se borran. La ocultación individual sigue funcionando; el fondo cubre la página y el carrito permanece fijo. Los nuevos objetos reciben una posición inicial; las copias desplazan la geometría. La primera versión no permite arrastrar directamente en vista móvil/tableta, puede requerir reajustar textos y contenidos y no evita superposiciones.


## Productos: galería y oferta (paquete 2, primera fase)
- `ProductoObj.image` sigue siendo la imagen principal; `gallery` opcional admite hasta cuatro imágenes adicionales válidas. En propiedades del producto se añaden/quitan imágenes procesadas con el mismo mecanismo de imagen existente. Las imágenes se guardan dentro del documento y cuentan para el límite global; no se ha creado almacenamiento externo.
- `DetailView` muestra miniaturas con botones accesibles y deslizamiento táctil; el producto y la ficha se dibujan con `CatalogRender`. `previousPrice` es opcional y solo aparece tachado cuando es mayor que `price`; `badge` admite `nuevo` u `oferta`. El precio del carrito y el pedido sigue siendo `price`. La etiqueta por sí sola no calcula descuento.
- Los documentos anteriores sin estas propiedades siguen funcionando. `normalizeObject` filtra imágenes no admitidas, limita cantidad y descarta importe o etiqueta inválidos. En la primera versión la tarjeta conserva solo la foto principal; la galería requiere una escena con ficha de producto.


## Tallas y colores (paquete 2)
- `ProductoObj.sizes` y `.colors` son listas opcionales de hasta 12 nombres cada una, de hasta 30 caracteres. Se editan en propiedades, una opción por línea; se normalizan, eliminan duplicados y caracteres de control.
- Cuando hay opciones, la tarjeta y la ficha exigen elegir talla/color antes de añadir. Cada combinación es una línea independiente en el carrito y el nombre de la línea incluye las selecciones, por lo que aparecen también en el texto de pedido. Los productos sin opciones siguen usando el id anterior y no exigen selección.
- Esta versión no maneja inventario, disponibilidad por combinación, fotos por variante ni precios por variante. Todas las combinaciones usan el mismo precio del producto; no cambia pagos ni autenticación.


## Buscador y categorías por página (paquete 2)
- Cada producto tiene `category` opcional, texto normalizado de hasta 40 caracteres. En propiedades de página `productFilters` activa un buscador y un selector de categorías encima del lienzo de vista pública y «Probar». La búsqueda compara nombres sin distinguir tildes, espacios o mayúsculas.
- Las categorías se generan a partir de los productos visibles de la página actual en el dispositivo; no busca en otras páginas ni convierte la ocultación en un mecanismo de privacidad. Filtra en memoria, sin backend. Oculta tarjetas que no coinciden pero no afecta al carrito ni al resto de objetos; en modo automático el flujo se recompone, en escritorio y modo libre pueden quedar espacios. Al cambiar de página el filtro se restablece.
- Documentos anteriores sin `productFilters` no muestran controles. La cuadrícula automática aún no está implementada.


## Cuadrícula de productos (paquete 2)
- `cuadricula` es un objeto de página, movible y redimensionable en el editor; se admite una por página y `columns` configura 2/3/4 columnas para contenedores anchos. En vista adaptable se ajusta a 2 o 3 según el ancho del contenedor.
- En «Probar» y catálogo, la cuadrícula visible reutiliza los objetos producto visibles de esa misma página y sustituye sus tarjetas individuales, sin copiar ni borrar datos. Sus tarjetas conservan tallas/colores, oferta, carrito y apertura de ficha. Búsqueda y categoría filtran sus contenidos. Si se oculta o quita la cuadrícula, se ven de nuevo las tarjetas individuales.
- En escritorio y modo libre la cuadrícula tiene la altura de su caja y puede desplazarse internamente; en distribución automática crece con el contenido. Productos ocultos no se incluyen; la ocultación no garantiza privacidad. Compatibilidad: documentos sin cuadrícula mantienen comportamiento; si hay varias en datos externos solo se usa la primera visible. Un documento con el nuevo tipo requiere una versión del sitio que lo conozca.


## Preguntas desplegables (paquete 3)
- `faq_lista` es un objeto independiente del bloque `faq` estático existente. Admite título, colores y hasta diez pares pregunta/respuesta; se edita desde la pestaña Objeto y se puede duplicar. Se normalizan longitudes y entradas inválidas al cargar.
- `CatalogRender` utiliza elementos HTML `details`/`summary`, cerrados por defecto, accesibles con teclado y tacto. En composición automática crece al abrir respuestas; en escritorio o modo libre se desplaza dentro de su caja. El bloque FAQ antiguo no cambia. Las preguntas se muestran como texto, sin interpretar HTML.


## Horario de atención (paquete 3)
- `horario` es un objeto de página con título, colores, zona horaria y 7 días. Cada día tiene una sola franja; cierre anterior a apertura significa día siguiente y horas iguales no son válidas. Los días empiezan sin habilitar; al crear el objeto en el editor se propone la zona horaria del navegador y el negocio debe confirmarla.
- `businessHoursStatus` calcula abierto/cerrado por zona IANA mediante `Intl`, incluidos cambios de horario de verano y turnos nocturnos. La vista compartida actualiza el estado cada 30 s usando el reloj del visitante. Si faltan horarios muestra «sin configurar»; si hay datos incompletos o zona inválida, «no válido». No soporta festivos, excepciones ni varios turnos por día.
- El lienzo adaptable crece con el contenido; en escritorio y modo libre el objeto puede desplazarse internamente. Documentos anteriores no cambian; los que usen este nuevo tipo necesitan una versión que lo reconozca.


## Ficha de contacto (paquete 3)
- `contacto` es un objeto de página con título, dirección, teléfono, correo y colores. Empieza sin datos; se editan en propiedades, y el objeto se puede mover, duplicar, ocultar y ajustar por dispositivo. La vista compartida presenta enlaces solo cuando la información pasa las comprobaciones.
- `contactPhoneHref` acepta teléfono con formato conservador y 5–15 dígitos; `contactEmailHref` valida un formato de correo conservador y codifica el local para evitar inyección. `contactMapHref` construye únicamente una búsqueda en Google Maps con dirección codificada; no se solicita Google hasta pulsar el enlace. Los enlaces de llamada/correo dependen de aplicaciones instaladas en el dispositivo.
- Sin formulario, persistencia de mensajes ni integración backend. En escritorio/modo libre puede desplazarse en su caja; en flujo automático crece. Los datos de contacto que se publiquen son públicos.

## Compartir un producto
- En un catálogo publicado, al abrir un producto que tenga ficha visible aparece «Compartir producto» y un campo con su enlace. Usa el diálogo nativo cuando esté disponible; si no, intenta copiarlo. Si falla, se puede seleccionar y copiar el campo manualmente. No se crea enlace desde «Probar» ni se envían datos automáticamente.
- La URL conserva la ruta del catálogo (incluidos enlaces antiguos con token), omite parámetros de consulta y añade `#producto=<id>`. La vista pública resuelve el producto y la primera ficha visible para el dispositivo; atrás/adelante, recarga y «Volver» funcionan. Si no existe o está oculto para el dispositivo, se muestra el inicio. El producto y la ficha deben seguir existiendo y siendo visibles.
- El enlace tiene la misma caducidad y disponibilidad que el catálogo; no crea un enlace independiente ni conserva talla/color, filtros o carrito. Compartir un enlace antiguo con token también comparte ese token con el destinatario. No hay vista previa enriquecida específica por producto para redes sociales.

## Biblioteca de plantillas permanentes
- `/catalogo/plantilla` presenta 12 ejemplos versionados con la aplicación. Cada ruta `/catalogo/plantilla/<slug>` construye un documento v2 local y lo muestra con `CatalogRender`, sin cuenta, Supabase ni enlace temporal. Son estables mientras se conserven sus rutas, recursos y despliegue; no es una garantía independiente del servicio ni un sistema de almacenamiento externo.
- El botón «Usar esta plantilla» abre `/editor?plantilla=<slug>`. El editor pide confirmación antes de sustituir el borrador local; cancelar lo conserva y cargar permite deshacer durante la sesión. Se crea una copia independiente. Las publicaciones hechas por el usuario siguen las reglas normales de cuenta y caducidad de 24 h; las plantillas no cambian.
- Ejemplos, nombres, precios y servicios son ficticios; WhatsApp está vacío. Cada rubro usa una sola foto ilustrativa repetida en sus tres variantes: debe sustituirse por fotografías reales del cliente antes de publicar. Ropa y otras fichas comparten identificadores estables para enlaces de producto de la plantilla. No hay inventario ni reservas reales.
- Imágenes: 10 generadas con IA; ferretería, Ono Kosuki / Pexels https://www.pexels.com/photo/professional-joiner-with-electric-screwdriver-5974354/ ; cosmética, Misolo Cosmetic / Pexels https://www.pexels.com/photo/a-person-holding-a-bottle-with-dropper-6767822/ . Son material ilustrativo; revisar derechos de marca y condiciones de uso para reutilización comercial. `safeImage` admite exclusivamente rutas locales con forma `/plantillas/<nombre>.jpg`, además de formatos previamente permitidos.

### Legibilidad de las copias de plantillas
- Las nuevas copias sitúan el carrito fuera de la marca y reservan espacio entre título y subtítulo. En edición, si hay cuadrícula, las tarjetas fuente se muestran con proporciones y tipografía parecidas a la cuadrícula pública; siguen siendo objetos seleccionables. La cuadrícula conserva su contorno para poder seleccionarla, incluso mediante Capas. Usa `:has()` de CSS, que requiere un navegador moderno.
- Por seguridad no se migran ni sustituyen borradores existentes: volver a cargar una plantilla pide confirmación y reemplaza el borrador actual. Guardar o finalizar primero el trabajo que se desee conservar. La vista de edición sigue siendo un lienzo editable, no una réplica exacta de «Probar».
