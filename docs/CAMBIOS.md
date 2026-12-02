# Cambios de Bazarmenu

## Infraestructura independiente y dominios
- Core para identidad, negocios, pedidos, billeteras y libro de movimientos; servicios para soporte e incorporación.
- Diez D1 propias de Bazar. Relay administrativo autenticado para conservar `bazarmenu.pages.dev` y `bazarmenu.ddns.net` sin mover el nombre de Pages.
- Datos y saldos migrados con paridad; ver comprobaciones sin datos personales en `infra/bazar/`.

## Funciones conservadas
- Directorio y vitrinas, categorías e iconografía, registro y acceso.
- Panel comercial, productos, fotos optimizadas, borradores locales recuperables y confirmación de borrado.
- Billeteras BAZR/BAZ, intercambios idempotentes, agente y administración.

## GitHub Actions
- Repositorio público por instrucción del propietario.
- Suite y build en Actions, Chromium/Firefox sobre los dos dominios. La ejecución previa a la limpieza `46883867666` aprobó 581 pruebas del árbol compartido y los cinco jobs.

## Limpieza exclusiva de Bazarmenu
- Retirados Lexair Download, StockDesk, editor externo, sitio corporativo, bots Telegram, portfolio, APKs, PDFs y sus tests/docs exclusivos.
- Extraídas categorías y formato de precios usados por Bazar; retirados anuncios y fallbacks a backends de otras aplicaciones.
- Base CSS reducida a variables, controles y reglas utilizadas por Bazar, manteniendo sus estilos específicos.
- Comandos npm, TypeScript y Vitest exclusivos de Bazar. Las pruebas de Bazar se conservan; la prueba middleware se adapta al middleware realmente publicado.
- Actions amplía la prueba de navegador al build generado en el runner, además de producción. El resultado de la revisión nueva se consulta en la ejecución del commit correspondiente.
- La limpieza no modifica bases de datos ni sus saldos. La historia Git remota se conserva, sin reescritura forzada.

## Auditoría del frontend servido por Cloudflare
- El despliegue anterior al saneamiento aún servía logos de Studio, imágenes de portales y plantillas por la copia antigua de carpetas completas.
- El build copia ahora solo tres recursos de marca de Bazar, su manifiesto y las notas de versión. Inventario estricto con hashes SHA-256 antes de publicar.
- Las rutas de aplicaciones/recursos retirados y las marcas ajenas devuelven 404, no HTML de la SPA simulando archivos presentes.
- Publicación manual desde GitHub Actions, con suite completa y Chromium/Firefox antes y después; conserva los diez bindings D1 y los secretos del servidor. No migra ni modifica datos.
- La verificación compara todos los archivos servidos con el inventario del artefacto en los dos dominios públicos y el proyecto secundario.
