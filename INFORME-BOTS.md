# Informe de revisión de los bots de Telegram

Fecha: 11 de noviembre de 2026. Alcance: `telegram-agent`, migración preparada y pruebas aisladas. **Sin despliegue ni migraciones aplicadas. Tras la autorización se hicieron pruebas reales de lectura y escritura con registros sintéticos y mensajes al chat administrativo.** No se modificó el editor. El léxico generado no se editó.

## 1. Errores encontrados: reproducción y estado

| Hallazgo y reproducción | Estado |
|---|---|
| Un fallo de red al responder un botón del agente detenía la acción. Simular `fetch` rechazado en `answerCallbackQuery` y pulsar `pub:lex`: no se creaba estado. | Corregido localmente; la acción continúa aunque el acuse falle. No se puede garantizar la entrega del acuse si Telegram no está disponible. |
| En pedidos, una excepción de base o de edición de botones dejaba el botón cargando. Simular error 500 al confirmar o fallo de red al editar. | Corregido localmente: se intenta responder una vez y se informa si el fallo ocurre antes del acuse. Un error después de un acuse temprano puede requerir consultar el resultado por separado. |
| Las tarjetas aceptaban un usuario de alertas desde otro chat; pedidos sin filas actualizadas se informaban como confirmados y faltaba registro. Simular un botón desde un grupo o una actualización vacía. | Corregido localmente: exige emisor y chat `ADMIN_CHAT`, registra intento antes de modificar y verifica filas. La auditoría no es transaccional: registra el intento, no demuestra éxito. Las tarjetas enviadas a otros chats dejarán de poder accionarse allí. |
| Un botón de tasa manipulado podía enviar valores fuera del intervalo permitido. Simular `tasa:set:999999`. | Corregido localmente con la validación del comando. |
| El validador LEX aceptaba letras G–Z, aunque la restricción SQL solo acepta hexadecimal. Probar `LEX-ZZ12-CD34`. | Corregido localmente. Un código válido inexistente produce mensaje de no encontrado; probado con respuesta de base simulada. |
| La documentación del código COT dice que excluye L, pero la expresión regular de la base y el generador la permiten. La web y la base usan la misma expresión que el bot. | Comentario inexacto, no se estrechó el formato para no rechazar folios existentes. COT inválido y código inexistente comprobados con simulación. |
| **Privacidad COT:** `publicCot` consulta la tabla con clave de servicio solo por folio y devuelve plan e importe, mientras la web exige folio más últimos cuatro dígitos del teléfono y limita intentos. Reproducción conceptual: introducir un folio válido en el flujo público del bot. | **Pendiente, prioridad alta.** No se ha probado contra datos reales ni modificado el mecanismo de autenticación sin autorización. Se recomienda acordar y aplicar la misma verificación y protección contra intentos de la web. |
| Dos llamadas internas `tick` podían leer el mismo trabajo pendiente y enviar dos veces. Una prueba con dos llamadas simultáneas y la base simulada produjo dos envíos. | Corrección y migración preparadas localmente: bloqueo persistente atómico con propietario; segunda llamada se omite. Aún sin probar con PostgreSQL/PostgREST real ni desplegar. **No garantiza entrega exactamente una vez** si el proceso muere tras enviar y antes de marcar el trabajo. |
| Si el proceso del tick queda interrumpido, el nuevo bloqueo persistente no se libera automáticamente. | Limitación deliberada de seguridad: requiere verificar que no quede una ejecución activa antes de una liberación manual. Una recuperación automática necesitaría diseño adicional para no introducir solapamientos. |
| Los errores internos de `tick`/`notify` se registraban y devolvían HTTP 200. | Corregido localmente para excepciones: HTTP 500. **Pendiente:** `notifyCard` no comprueba si Telegram respondió `ok:false`, por lo que puede seguir reportando 200 sin entregar la alerta; no se implementaron reintentos/idempotencia. |
| Tareas `borrar` y avisos temporales se marcan como borrados aunque Telegram rechace `deleteMessage`. | Pendiente: simular rechazo de Telegram durante el procesamiento del trabajo; revisar reintento seguro y mensaje ya inexistente antes de cambiar su estado. |
| Moderación decía «se eliminó» o «quedas restringido» aunque Telegram rechazara la acción; no había comando para levantar la restricción. | Corregido localmente: mensajes condicionales, aviso al admin y `/levantar ID` en el chat de administración. Restablece permisos generales del grupo, no permisos particulares previos; conserva avisos de las últimas 24 h. |
| Avisos: se consulta `web_bot_audit` desde `ahora − 24 h`; los anteriores quedan fuera sin necesidad de reiniciar un contador. | Ventana comprobada con reloj/DB simulados. Pendiente una prueba con tiempos de frontera y concurrencia real: inserción y conteo no son atómicos, por lo que ráfagas simultáneas pueden producir recuentos inesperados. |
| Comandos administrativos enviados en el grupo se reenrutaban al privado y se ejecutaban, pese a la regla de operar solo en el chat de administración. | Corregido localmente: ya no se ejecutan desde el grupo. Se siguen eliminando los comandos del grupo. |
| Auditoría incompleta: varias acciones administrativas modifican datos y solo después escriben auditoría; `moderationFeedback` modifica aprendizaje/D1 sin auditoría explícita. | **Pendiente, prioridad alta.** Si falla la escritura de auditoría tras el cambio, no queda registro fiable. Se requiere solución transaccional por almacén y decisión sobre los casos D1; no afirmar que la regla de auditoría completa está satisfecha. |
| La descripción detallada de errores en algunos bloques aún puede incluir datos proporcionados por servicios externos. | Pendiente auditar/sanear todos los logs y revisar retención de datos, sin imprimir secretos en pruebas ni informes. |

Las cabeceras de webhook y de llamadas internas rechazaron secretos ausentes o incorrectos en pruebas aisladas. No se auditó ni validó en producción la configuración actual de secretos o los derechos del bot en el grupo.

## 2. Cambios hechos y verificación

| Commit | Tema |
|---|---|
| `8e8b78b` | Errores de Telegram y acuse de botones. |
| `881fcab` | Autorización y registro previo de intentos para pedidos; límites de tasa. |
| `d41c6b4` | Validación hexadecimal de códigos LEX. |
| `97d4a4b` | Bloqueo del planificador y migración preparada `supabase/migration_agent_tick_lock.sql`. |
| `0c3f192` | Levantamiento de restricciones, avisos veraces y comandos solo en chat privado de administración. |

- La línea base previa fue **371/371 Vitest**. `tests/bots/telegram-agent.test.ts` usa Deno y `fetch` simulados, bloquea la red externa y reproduce fallos antes de las correcciones. Después de cada tema pasó la prueba aislada: 4, 7, 8, 10 y 14 casos; tras ampliar las comprobaciones, **16/16**.
- Verificación general final: **387/387 Vitest** (la anterior, antes de añadir dos casos, fue 385/385), `npx tsc --noEmit` y `npx vite build` correctos. `npx --yes deno check supabase/functions/telegram-agent/index.ts` correcto. Build mantiene el aviso previo de chunk grande y `npm ci` informó 3 vulnerabilidades moderadas, sin aplicar correcciones automáticas.
- `/home/user/e2e-tools/test_agent.py` y `deploy_agent*.py` **no existen en esta copia**; el directorio solo contiene carpetas de capturas. No fue posible ejecutar o comparar esa suite ni preparar sus scripts. Tampoco hay prueba de integración con PostgreSQL/PostgREST o Telegram reales. Los casos simulados no sustituyen esas pruebas.
- La migración es un archivo versionado, **no aplicada**. El orden propuesto para una eventual prueba aislada es: revisar respaldo y permisos; aplicar migración en proyecto aislado; desplegar función allí con secretos de prueba; ejecutar pruebas de concurrencia, fallo, bloqueo retenido y recuperación. No aplicar la migración ni desplegar en producción sin aprobación expresa.

### Comprobaciones reales de solo lectura (11 de noviembre de 2026)

En la primera fase, con autorización de solo lectura, se consultaron las APIs de gestión de Supabase y Telegram sin modificar la base, el grupo o los webhooks:

- Supabase informó proyecto activo y saludable, función `telegram-agent` activa, versión 9. En la base existen las cuatro tablas de estado, auditoría, trabajos y eventos; tienen RLS activado. La tabla nueva de bloqueo **no existe en producción**, como se esperaba: la migración preparada no se aplicó.
- El cron del bot aparece activo una vez; hay 10 trabajos en estado enviado y ningún otro estado en la consulta agregada. Hay 3 disparadores de alerta habilitados. Estas consultas no demuestran que se hayan entregado mensajes ni validan toda la lógica.
- Verificación agregada de formatos: 0 proyectos LEX registrados y 1 folio COT, sin formatos fuera de las restricciones comprobadas. No hay muestra real LEX con la que verificar una consulta. Avisos de grupo en las últimas 24 horas: 0; no fue posible validar el reinicio con eventos reales.
- Telegram confirmó `@StudioLexair_Bot` y webhook configurado en el dominio Supabase del proyecto, sin actualizaciones pendientes ni error reciente registrado. Sin enviar mensajes, no se ha probado la entrega ni las tarjetas.
- Los webhooks `agente` y `pedidos`, y las operaciones `tick` y `notify`, devolvieron **403** ante solicitudes sin secreto. Solo se probaron rechazos: no se invocaron operaciones autorizadas que pudieran modificar datos.
- Se confirmó la presencia del secreto del agente en Vault, pero el rol disponible no tiene permiso para descifrarlo. La única credencial de Telegram aportada que se pudo usar corresponde al bot de pedidos. Por tanto **no se verificó `getMe` ni el webhook del bot agente con su propia credencial**. No se intentó elevar privilegios ni acceder a D1.
- La función desplegada sigue siendo la anterior: las correcciones del repositorio no están desplegadas ni validadas en el sistema real. Para probarlas de extremo a extremo hacen falta un entorno/grupo de prueba, credenciales adecuadas y aprobación específica para cualquier escritura o despliegue.

### Credenciales adicionales verificadas (11 de noviembre de 2026)

El titular proporcionó otro archivo de credenciales. Mediante `getMe` y `getWebhookInfo`, sin enviar mensajes ni modificar configuración, Telegram confirmó **ambos bots**: `@StudioLexairAgent_Bot` y `@StudioLexair_Bot`. Los dos webhooks apuntan a la función correspondiente con el selector de bot correcto, sin actualizaciones pendientes ni error registrado. La credencial anterior del bot de pedidos sigue funcionando; de las dos cadenas reconocidas en el archivo nuevo, una fue rechazada por Telegram con HTTP 401 y no se identificó su bot. No se modificaron, rotaron ni revocaron credenciales.

Esto supera la limitación anterior de verificación de identidad del agente, pero no prueba envío, recepción, acciones, base de datos, moderación ni las correcciones locales. Los cambios siguen sin desplegarse. Las pruebas con efectos necesitan entorno aislado y autorización específica.

### Pruebas reales autorizadas de escritura (11 de noviembre de 2026)

- **Supabase y función local:** se ejecutó una copia local del código actual con conexión a Supabase real y al bot agente real. Una identidad numérica sintética, previamente comprobada inexistente, creó el estado `pub_lex`; después se consultó un LEX sintético confirmado inexistente y la función retiró ese estado. La limpieza se verificó en la base. La función local rechazó un secreto incorrecto. Telegram no entregó mensajes a la identidad sintética; esto **no verifica** la conversación real con un cliente.
- **Concurrencia real:** dos escrituras simultáneas de prueba sobre un identificador sintético en `web_bot_state`, con `on_conflict` y `ignore-duplicates`, obtuvieron una sola inserción. Se verificó la eliminación del registro propio. Esto prueba el comportamiento de clave única de PostgREST/Supabase, **no** la migración ni la concurrencia completa del `tick`.
- **D1:** se verificó el esquema de `moderation_cases` en las 10 bases. En una base seleccionada se insertó, leyó y etiquetó un caso sintético; se eliminó únicamente dicho caso y se verificó su limpieza. No se ejecutó aprendizaje ni se modificaron casos de clientes.
- **Telegram real:** cada bot envió y editó un mensaje de prueba en el único chat privado identificado por acciones administrativas previas. La segunda edición idéntica fue rechazada por Telegram como «mensaje no modificado», resultado esperado. Se enviaron además dos tarjetas con botones de prueba: el del agente abre el menú y el de pedidos responde con acción no válida; **pendiente que el titular los pulse y confirme el resultado**. No se contactó a clientes ni se modificó el webhook.
- **Auditoría y limpieza:** quedaron registros de auditoría que describen los intentos de prueba y mensajes de prueba en el chat administrativo. Los registros de estado y el caso D1 sintéticos se limpiaron y verificaron; no se eliminaron datos de clientes. El primer intento de la prueba local falló porque el comprobador esperaba JSON de una respuesta de texto; se verificó la limpieza, se corrigió el comprobador y la repetición pasó. La primera verificación de auditoría de envío no reconoció una respuesta HTTP vacía; no envió mensaje en ese intento y la repetición pasó.
- **Verificación final:** 387/387 Vitest, TypeScript, build y Deno check correctos. No se desplegaron las correcciones ni aplicó la migración. Quedan sin probar la migración y el `tick` completos en base aislada, pulsaciones de botones reales y moderación con un grupo de prueba. Las pruebas no establecen que todas las acciones estén libres de riesgo.

## 3. Capacidades propuestas, sin implementar

### 1. Estado de pedido para el cliente
1. El cliente solicita el estado e introduce su código de pedido.
2. El bot verifica identidad con el mecanismo acordado y consulta únicamente la información autorizada.
3. Muestra estado y, cuando exista una relación verificada con el proyecto, su fase; evita revelar pedidos ajenos.
**Confirmación necesaria:** qué código identifica el pedido, qué verificación usar y cómo relacionarlo con proyectos. Puede requerir cambios de base y de autenticación.

### 2. Recordatorios de cotización
1. Una tarea identifica cotizaciones sin respuesta durante el número de días configurado.
2. Envía al chat administrador una tarjeta con acciones de seguimiento.
3. Registra la acción y evita recordatorios duplicados.
**Confirmación necesaria:** plazo X, definición de «sin respuesta» y política de seguimiento; probablemente requiere datos y migración.

### 3. Resumen diario
1. A una hora y zona acordadas, el bot calcula los totales del día.
2. Envía al chat administrador pedidos nuevos, cotizaciones abiertas y mensajes pendientes.
3. Registra el envío y evita resúmenes duplicados.
**Confirmación necesaria:** hora, zona y definición/fuente de «mensajes sin responder»; puede requerir persistencia y migración.

### 4. Respuesta rápida desde la tarjeta
1. El administrador pulsa Responder en una tarjeta autorizada.
2. El bot solicita el texto y muestra destinatario y canal antes de confirmar.
3. Tras confirmación explícita envía, registra el resultado y comunica errores.
**Confirmación necesaria:** canal y consentimiento del cliente, identidad y almacenamiento de mensajes; probablemente requiere base de datos y política de privacidad. Un número de WhatsApp no permite enviar automáticamente por Telegram.

### 5. Ayuda por rol
1. Una persona escribe `/ayuda` en privado o grupo.
2. El bot determina el contexto y muestra solo acciones apropiadas para ese rol.
3. Las acciones administrativas siguen limitadas a `ADMIN_CHAT` y no se ejecutan desde el grupo.
**Confirmación:** acordar si se permiten respuestas en el grupo, porque actualmente sus comandos se eliminan. No se prevé cambio de base para una ayuda estática.

## 4. Confirmaciones y decisiones necesarias

1. **Antes de producción:** autorización explícita para migración y despliegue; revisar la función, hacer pruebas en un proyecto y grupo aislados, validar permisos y acordar operación del bloqueo persistente. Desplegar solo la función sin su migración hará que `tick` falle cerrado.
2. **Privacidad y autenticación:** decidir si la consulta COT del bot debe utilizar la misma comprobación de teléfono y bloqueo de intentos que la web; revisar también el acceso por código LEX. No se han modificado pagos ni autenticación.
3. **Auditoría:** definir cómo garantizar registro transaccional de cambios en Supabase y en D1, incluidos resultados, y la política de retención. Los registros actuales de pedidos y restricción son intentos, no transacciones de resultado.
4. **Notificaciones y scheduler:** aprobar la estrategia de reintentos/idempotencia, manejo de borrados fallidos y recuperación manual de bloqueo. No hay garantía de exactamente una entrega.
5. **Ampliaciones:** confirmar por separado los flujos anteriores, sobre todo los que requieran cambiar datos o autenticación. Pedir o restaurar los scripts de prueba ausentes y la revisión por otro agente antes de liberar.

## 5. Actualización: protección de cotizaciones preparada (2026-11-11)

El titular autorizó la comprobación de los últimos cuatro dígitos. El flujo preparado solicita primero el folio y luego esos dígitos y consulta `get_quote`, como la web. Un error o una combinación incorrecta no identifica si el folio existe. La auditoría registra el intento sin esos valores; el estado temporal contiene el folio durante hasta diez minutos. Los cuatro dígitos son una barrera limitada, no autenticación fuerte; el bloqueo existente puede afectar a la consulta web de la misma cotización.

**Pruebas:** 22 pruebas del bot y 393 del proyecto; TypeScript, Vite y Deno check correctos. Pruebas reales con cotización ficticia y función ejecutada localmente comprobaron formato inválido, número incorrecto e incremento del contador, número correcto y reinicio del contador. Se verificó la eliminación de cotización y estado sintéticos; se conservó la auditoría de prueba. La RPC también se comprobó dentro de una transacción revertida. No se probaron clientes reales ni se cambió el webhook.

**Estado de producción:** no desplegado. El bot activo todavía acepta COT solo por folio. No desplegar el archivo completo mientras incluya el nuevo tick dependiente de migración sin aplicar y con riesgo de bloqueo persistente tras una caída. Evaluar un parche aislado partiendo del código exacto activo, o resolver y validar antes el planificador. Pendientes adicionales: cancelación, bloqueo y fallo de auditoría en pruebas específicas, revisión independiente y control de acceso/retención del estado.

Las decisiones anteriores de este informe sobre necesitar autorización para pruebas reales y despliegue quedan actualizadas: el titular autorizó ambas cuando sean seguras; las propuestas de capacidades con cambios de base siguen requiriendo confirmación individual.

## 6. Despliegue autorizado y estado operativo

El titular pidió desplegar todo. Se probó la migración en una tabla sintética dentro de una transacción revertida y se aplicó la tabla real de exclusión; se verificó RLS, permisos de servicio, ausencia de lectura anónima y ausencia de bloqueos en ese momento. La función se compiló en remoto sin publicar y luego se publicó como **telegram-agent v10**, activa. No se cambió `verify_jwt=false`: la función verifica los secretos específicos de sus webhooks y operaciones internas.

Tras publicar, los cuatro accesos sin secreto respondieron 403; el cron estaba activo y su última ejecución SQL terminó correctamente, sin trabajos vencidos ni lock en la comprobación. pg_net mostraba respuestas recientes 200, pero no se atribuyeron inequívocamente al tick. Ambos webhooks comprobados no tenían pendientes ni error después del despliegue. La prueba COT con datos sintéticos y Supabase real se ejecutó antes de desplegar usando la función local: **falta una prueba de punta a punta de v10 por Telegram real**. No se han probado moderación en un grupo aislado ni concurrencia completa del tick desplegado.

**Riesgo operativo:** el bloqueo no caduca. Una instancia que muera puede detener ticks posteriores. Un operador debe verificar que no hay ejecución activa antes de liberar manualmente el registro; no se debe borrar automáticamente. Si la caída ocurre después de enviar y antes de registrar, puede haber duplicados. Un lease simple sin proteger las operaciones no eliminaría ese riesgo y podría permitir solapamientos. Se recomienda monitorizar antigüedad del lock, trabajos pendientes y respuestas del cron, y diseñar recuperación e idempotencia antes de afirmar garantía de entrega única.

Este estado sustituye cualquier referencia anterior de este informe a que la migración y la función aún no se habían desplegado o que COT en producción seguía sin la comprobación.
