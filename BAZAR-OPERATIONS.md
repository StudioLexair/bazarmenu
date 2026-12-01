# Bazar v18.4 — operaciones

## Alcance

- Aplicación independiente: `bazarmenu.pages.dev`, `bazar.ddns.net` y previews Pages de `bazarmenu`.
- Studio Lexair conserva `/bazar` retirado con HTTP 404 y `noindex`.
- No se creó un proyecto Supabase: Bazar y su administración siguen usando `ywrspyrplgwxkwdboaiz`. StockDesk no se modifica.

## Despliegue

1. En una instalación nueva aplicar v1 → v5; **no repetir v5 en producción**, pues contiene asignación de saldos.
2. Aplicar `supabase/migration_bazar_v6_private_agent.sql` antes de publicar este frontend. Migra configuraciones existentes a una tabla con RLS y vacía el campo público. No reinicia billeteras.
3. Desplegar `bazar-merchant` con JWT de gateway desactivado: registro y disponibilidad son públicos; las acciones privadas verifican la sesión internamente. CORS acepta solamente dominios autorizados y localhost de desarrollo.
4. `npm ci && npm run typecheck && npx vitest run && npm run build`.
5. Publicar el mismo artefacto `dist` con Functions en ambos proyectos Pages (`bazarmenu`, `studiolexair`). Las ramas de host permanecen separadas.

## API opcional del comerciante

- Configuración privada en `bazar_agent_settings`; propietario y administradores con RLS. Nunca almacenar claves en campos públicos de la vitrina.
- Las llamadas pasan por el proxy autenticado `bazar-merchant?action=agent_enhance`, que comprueba propietario, HTTPS, proveedor permitido y timeout; no sigue redirecciones.
- Proveedores compatibles con formato OpenAI: OpenAI, Groq, DeepSeek, Mistral, OpenRouter, Together, Fireworks y endpoint compatible de Gemini.
- El motor local ejecuta y publica el resultado **antes** de solicitar consejo externo. Un error del proveedor no impide el cambio local.
- Los costes propios del proveedor externo no se incluyen en BAZ. No se ha validado una respuesta facturable real sin una clave de comerciante autorizada.

## PWA y seguridad

- Manifiesto e icono propios de Bazar; worker `bazar-sw.js` separado, sin caché de páginas de autenticación, panel ni respuestas Supabase.
- La instalación/actualización del worker no recarga una acción del comerciante en curso.
- Las billeteras se gestionan con RPCs; se bloquean acuñaciones e inserciones directas desde un cliente autenticado.
- La auditoría visual usa la regla `color-contrast` de axe sobre móvil y escritorio. Esto no equivale a certificar toda la accesibilidad de la aplicación.

## Verificaciones manuales posteriores

- Confirmar en No-IP que `bazar.ddns.net` resuelve como CNAME hacia `bazarmenu.pages.dev`; Cloudflare no puede modificar el DNS de No-IP.
- Comprobar HTTP 200 en las rutas de Bazar y 404 + `noindex` en las antiguas rutas de Studio.
- Comprobar un débito BAZ y su movimiento de ledger al cambiar estilo desde el agente.
- Validar una respuesta externa real solo con una clave de proveedor destinada a esa prueba.
- Mantener protegidos y rotar los tokens operativos compartidos por archivos. No son necesarios tokens de Telegram para este despliegue.

## v20: billetera y administración independiente

- Aplicar una sola vez `migration_bazar_v7_exchange.sql` y `migration_bazar_v8_admin_operations.sql` después de v6. No reinician saldos ni modifican StockDesk.
- `/panel` es exclusivamente comercial, incluso si su propietario tiene rol ADMIN. `/admin` en Bazar carga solo la administración de Bazar, no el panel general de Studio.
- El acceso administrativo se verifica con `is_admin()` (rol de servidor). Las RPC de asignación de saldos y acreditación requieren ese mismo rol; no se usa una comparación de correo en el frontend.
- Intercambio autorizado: **1 BAZR ↔ 10 BAZ**, sin comisión ni bono de recarga. Solo para el propietario autenticado, con bloqueo de fila y transacción única. La conversión cambia los días de permanencia y genera dos movimientos con la misma referencia.
- Precisión: BAZR a centésimas; BAZ de origen en múltiplos de 0.10 para evitar pérdidas/ganancias por redondeo. No se permiten saldos negativos, negocios suspendidos ni importes inválidos.
- Cada intercambio exige un UUID de idempotencia. Tras un error de red, el frontend conserva la referencia para reintentar sin volver a debitar.
- La aprobación de una solicitud de recarga es idempotente: aprobar de nuevo la misma solicitud no repite ni crédito ni bono.
- El conversor de monedas es una calculadora con tasa manual: **no es una fuente de cotizaciones en vivo ni mueve dinero**.
- Se eliminan las gráficas de cotización y visitas con puntos inventados. La actividad muestra solo movimientos persistidos; el directorio no afirma tendencias/demanda sin analítica.
- El borrado de un producto confirma la operación remota y retira solo esa tarjeta. Las recargas de datos posteriores preservan la interfaz, sin sustituirla por una pantalla de carga.
- Mantener `migration_bazar_v5_tokenomics.sql` sin repetir: sigue conteniendo asignaciones históricas de saldos.
