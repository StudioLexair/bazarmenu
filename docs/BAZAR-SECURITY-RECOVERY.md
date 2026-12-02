# Bazar Menu: auditoría y recuperación de seguridad

> **Estado: LISTO PARA REVISIÓN HUMANA (PR #1 en borrador). No apto para producción sin esa revisión.** Este documento registra solo lo ejecutado y comprobado. Nada se ha desplegado, no se ha aplicado ninguna migración en Supabase y no se ha modificado ningún recurso externo (Supabase/Cloudflare). Rama `fix/bazar-security-stability`, base `main@422e022`.

## 1. Resumen ejecutivo

La auditoría estática y la reproducción en PostgreSQL aislado confirmaron fallos **CRÍTICOS** en el núcleo:
- cualquier visitante anónimo podía leer facturación, propietario y saldos de los negocios;
- cualquier usuario autenticado podía disparar el cobro de permanencia de un negocio ajeno y leer su fila completa;
- los pedidos aceptaban precios y totales enviados por el navegador, sin validar stock ni variantes;
- usuarios autenticados tenían `TRUNCATE` (que ignora RLS) sobre la configuración privada del agente.

Misión 1 dejó **corregidos y demostrados en CI aislado**: privacidad pública/privada, autorización de las RPC de permanencia/consumo/recarga, privilegios mínimos, `search_path` fijo y pedidos transaccionales con precio del servidor, idempotencia y concurrencia; y el checkout de la vitrina (variantes, éxito real, moneda, sin valoraciones/envíos ficticios).

Misión 2 (mismo PR, en orden) dejó **corregidos y demostrados**:
- **P1 billeteras** (migración 002): deltas por billetera, idempotencia obligatoria, precios del servidor, cambios de pago atómicos, límites de recarga y conciliación completa del ledger.
- **P2 registro** (migración 003 + Edge Function): sin autoconfirmación, correo verificado antes de aprovisionar, anti‑bots, bono una sola vez, límites de negocios, aprovisionamiento atómico e idempotente, administrador por rol, errores genéricos y versiones legales registradas.
- **P3 agente**: diagnóstico → propuesta (sin escritura ni cobro) → aprobación explícita → una transacción (cambio + cobro) con id fijo → registro y deshacer una vez sin reembolso.
- **P4**: miniaturas y paginación (migración 004, sin tocar las imágenes Base64 existentes), páginas legales separadas y versionadas, ESLint, `npm audit`, gitleaks y un **E2E aislado completo** sobre un Supabase local desechable (GoTrue real, JWT real, Edge Function real, navegador).

Quedan abiertos riesgos menores y de operación (§5, §6). **Nada se ha desplegado ni migrado en producción.**

## 2. Inventario (fase 0, antes de corregir)
- 113 archivos versionados; React 19, TypeScript 5.9, Vite 7, Vitest 4, Playwright 1.65, supabase-js 2.109; 266 paquetes en el lockfile.
- Frontend: directorio, registro/acceso, bienvenida, panel (productos, categorías, fotos, borradores, monedas, billetera), agente, vitrina, administración, ayuda y legal. Entrada `src/bazar-main.tsx`.
- Núcleo SQL `infra/bazar/core-schema.sql`: 8 tablas, RLS, 12 funciones (10 RPC de negocio + 2 de trigger), 3 triggers. Servicios `infra/bazar/services-schema.sql`: 5 tablas con RLS, solo para service_role.
- Edge Function `supabase/functions/bazar-merchant` (registro/aprovisionamiento/agente); queda fuera del `tsconfig`.
- Cloudflare Pages Functions: middleware de rutas/CSP y `/api` (soporte, salud, auditoría, relay D1); 10 esquemas D1.
- Migraciones históricas `supabase/migration_bazar_v1..v8.sql`: solo referencia, no se reaplican.
- Pruebas de partida: 100 tests en 16 archivos Vitest y smoke de navegador de solo lectura. **No había** pruebas SQL/RLS/RPC/concurrencia, ESLint, ni E2E de pedidos/billeteras/registro.

### Línea base ejecutada
| Ejecución | Resultado |
|---|---|
| Actions [46889195651](https://github.com/StudioLexair/bazarmenu/actions/runs/46889195651) (commit `9216277`, sin correcciones) | TypeScript OK, **100/100** tests, build OK, inventario 25 archivos/1 273 546 bytes. PostgreSQL 17 aislado: **3 vulnerabilidades reproducidas** (lectura anónima de `billing_json` y saldos; sync de permanencia sobre un negocio ajeno + `TRUNCATE` autenticado; pedido con total 0 y cantidad 999 sobre stock 1). |

## 3. Arquitectura de pruebas
- **PostgreSQL 17 efímero** como servicio de GitHub Actions (`.github/workflows/bazar-security.yml`). Nunca se conecta a Supabase: `scripts/run-sql-security.py` aborta (`BLOCKED`) si la URL no es `localhost/bazar_security_ci`. Las fixtures usan `test.invalid`.
- Roles reales `anon`/`authenticated`/`service_role` con RLS, grants y SECURITY DEFINER reales. `tests/sql/bootstrap.sql` emula `auth.uid()`/`auth.jwt()` a partir de GUC de sesión, igual que PostgREST. **Límite:** no prueba GoTrue, la verificación HTTP de JWT, el correo ni el Edge Runtime.
- Matriz en cada push/PR:
  - `baseline`: esquema original. Debe reproducir las vulnerabilidades, y el control negativo **NEG-01** exige que la suite de recuperación **falle** sobre él.
  - `recovery`: esquema + `infra/bazar/migrations/*.sql`, aplicadas **dos veces** para comprobar que son reaplicables. Luego `tests/sql/security.sql` (17 aserciones) y 2 pruebas de concurrencia con dos conexiones reales.
- Job `baseline-and-unit`: `npm ci`, typecheck, Vitest, build y auditoría de inventario.
- El workflow existente `bazar-tests.yml` (navegadores + smoke de producción de solo lectura) sigue intacto y corre en el PR. Desde P2 añade `deno check` de la Edge Function (sin desplegar).
- **Calidad** (`bazar-quality.yml`, P4): ESLint 9 + typescript-eslint (los errores fallan; 0 errores, 0 avisos), `npm audit --audit-level=high`, gitleaks 8.30.1 (sha256 fijado) sobre **todo el historial** (221 commits) y listado de cambios del lockfile en cada PR.
- **E2E aislado** (`bazar-e2e.yml`, P4): Supabase CLI 3.5.0 levanta en el runner un stack **local y desechable** (GoTrue con confirmación de correo obligatoria, PostgREST, Edge Runtime, Mailpit). Se aplican `core-schema.sql` y las migraciones 001→004 (dos veces), se sirve `bazar-merchant` localmente y se ejecutan `tests/e2e/bazar-isolated.mjs` (API) y `tests/e2e/bazar-isolated-browser.mjs` (app compilada contra el stack local, Chromium). Ambos scripts **abortan si la URL no es local**; el override de `vite.config.bazar.ts` solo acepta `localhost/127.0.0.1` y compila en `dist-e2e-local/`. Esto **sustituye** el bloqueo anterior de GoTrue/JWT/Edge: ahora se prueban de verdad, en local.

## 4. Correcciones realizadas

### 4.1 Privacidad pública/privada (fase 1)
- Nueva vista `public.bazar_public_businesses` (`security_barrier`) con **32 columnas en lista blanca**; solo negocios listados, activos y vigentes. Excluye `owner_id`, `contact_email`, `billing_json`, `notifications_json`, billeteras, tasas, fechas de permanencia, estado, contadores, referido y configuración del agente.
- Se eliminó la política pública de `bazar_businesses`; `anon` ya no tiene privilegios sobre la tabla. `authenticated` solo lee filas propias, y el administrador todas (rol `ADMIN` en `profiles`).
- Políticas públicas de productos/categorías mediante las funciones `bazar_is_public_business()`/`bazar_can_manage_business()`. Las categorías de negocios ocultos ya no son públicas.
- Frontend: directorio y vitrina consultan la vista con columnas explícitas (`BAZAR_PUBLIC_BUSINESS_COLUMNS`, `BAZAR_PRODUCT_COLUMNS`); se eliminaron los `select('*')` públicos. Un negocio pausado solo se muestra a su dueño o al administrador, vía RLS. Los errores de consulta se muestran al usuario, sin éxito vacío falso.
- Revisión de `select('*')` restantes: solo quedan consultas de dueño/administrador sobre la tabla privada bajo RLS (`fetchMerchantBusinesses`, `updateBazarBusiness`, `adminListBazarBusinesses`). Es correcto, porque esos usuarios están autorizados a ver la fila completa.

### 4.2 RPC, SECURITY DEFINER y grants (fase 2)
- `bazar_sync_permanence`: exige dueño o administrador (o `service_role`); `42501` en otro caso.
- `bazar_consume_baz` y `bazar_request_recharge`: se eliminó la autorización por correo `studio.lexair@gmail.com`. Ahora usan `bazar_can_manage_business()`, que falla cerrado si `auth.uid()` es NULL, y validan importes NaN/Infinity/negativos/decimales.
- Revisadas y conservadas: `bazar_exchange_wallets` (ya verificaba `auth.uid()` explícito, bloqueo e idempotencia), `bazar_admin_apply_credit`/`bazar_admin_set_wallets` (exigen `is_admin()` por rol; defectos financieros pendientes en §5) e `is_admin()` (rol en `profiles`).
- Todas las funciones SECURITY DEFINER: `search_path = pg_catalog, public, pg_temp`.
- `EXECUTE` revocado a `PUBLIC`/`anon`/`authenticated` y concedido explícitamente:
  - `anon`: pedido, contador de visitas y funciones auxiliares de políticas;
  - `authenticated`: además, las RPC de billetera.
- Revocados `TRUNCATE`, `REFERENCES` y `TRIGGER` a roles de API en todas las tablas.

### 4.3 Pedidos (fase 3)
Nueva firma `bazar_place_order(..., p_items jsonb, p_request_id uuid) → jsonb`. Se elimina la firma con `p_total_cup`.

- Precio, título y total salen del catálogo del servidor; el cliente solo envía `productId`, `qty` y `variant`.
- Valida: negocio activo; producto del mismo negocio y activo; variante obligatoria si existe y dentro de la lista; cantidad entera entre 1 y 99 por producto; máximo 50 líneas; stock suficiente; modalidad habilitada; dirección para domicilio; nombre y teléfono.
- Bloqueo `FOR UPDATE` de productos en orden determinista; descuento de stock dentro de la misma transacción. Cualquier fallo revierte el pedido entero.
- Idempotencia: columna `bazar_orders.request_id` con índice único. Un reintento, incluso concurrente, devuelve el mismo pedido (`replayed: true`) sin descontar stock dos veces.
- Restricciones `stock_qty >= 0` y `price_cup >= 0` añadidas `NOT VALID`, para no fallar con filas antiguas.

### 4.4 Vitrina, monedas y variantes (fase 7, parcial)
- El éxito solo se muestra con el pedido confirmado por el servidor. Se eliminó el falso `ENVIADO` cuando el pedido no se registraba; ante un error se conservan el carrito y la clave de idempotencia. WhatsApp usa los ítems y el total del servidor, y además hay un enlace manual si el navegador bloquea la ventana emergente.
- No se elige automáticamente la primera variante (selector obligatorio). La cantidad se limita a stock y 99.
- Moneda: `price_cup` es siempre la base en CUP. El panel guardaba `currency` = moneda del negocio y el directorio mostraba el número CUP con esa etiqueta. Ahora el producto se guarda en `CUP` y el carrito usa la conversión de la moneda activa. No se reescribieron datos existentes (producción tiene 0 productos según la última verificación).
- Se eliminaron las cinco estrellas ficticias, «Envío rápido» y «compra verificada» del estilo Amazon.

### 4.5 Billeteras BAZ/BAZR (misión 2, P1 · migración 002)
- `bazar_wallet_operations`: una fila por operación (`accion`, `recarga_admin`, `aprobacion_recarga`, `rechazo_recarga`, `ajuste_admin`, `bienvenida`, `deshacer`) con id de idempotencia **obligatorio**; el ledger guarda **deltas por billetera** con secuencia y saldo resultante.
- `bazar_action_costs`: precios en el servidor (los mismos valores que la UI; un test compara ambas listas, sin cambio económico).
- `bazar_apply_paid_changes`: cambio + cobro en una sola transacción; repetir el mismo id devuelve el resultado guardado, sin segundo cobro. Valida la forma de los cambios por acción y las expectativas (`expect`) para detectar propuestas obsoletas.
- `bazar_undo_operation`: compensa una vez, en 7 días, **sin reembolso de BAZ** (nunca borra: lo creado se oculta).
- Recargas: 100–5 000 000, máximo 3 pendientes y 10 por 24 h (frontend y servidor). `admin_apply_credit` 1–10 000 000; `admin_set_wallets` por deltas con concurrencia optimista.
- `bazar_wallet_reconciliation` (solo admin/servicio) y línea base por billetera para saldos históricos; no se resetea ningún saldo real.

### 4.6 Registro y aprovisionamiento (P2 · migración 003 + Edge Function)
- `signup` en la Edge Function ya no usa `createUser` con autoconfirmación: GoTrue envía el enlace de verificación; la respuesta es idéntica para correos nuevos, existentes y bots (sin enumeración). Honeypot `#bz-website`, tiempo mínimo de rellenado y límite 5 intentos/IP/hora y 3/correo/24 h (`bazar_signup_throttle`, hashes HMAC; los intentos se borran a los **7 días**).
- `bazar_provision_business(request_id, payload, terms_v, privacy_v)`: exige correo confirmado, bloqueo consultivo por dueño, réplica idempotente, máximo 2 negocios/24 h y 3 por cuenta, bono de bienvenida **una sola vez** por cuenta (700 BAZR + 7000 BAZ); sin bono el negocio nace `pausado` con 0/0. Negocio, categoría, ledger, aceptación legal y solicitud se escriben en la misma transacción. Las réplicas indican con verdad si ese negocio recibió el bono.
- Administrador por rol (`profiles.role = 'ADMIN'`), no por correo. Errores internos: mensaje genérico. Versiones `terms`/`privacy` `2026-12-01` enviadas por el cliente y comprobadas en el servidor (409 si cambiaron).

### 4.7 Modo Agente (P3)
- Las peticiones, tarjetas de estilo y chips rápidos solo generan una **propuesta local**: sin escritura y sin cobro («Solo diagnóstico · sin coste» cuando no hay cambios).
- «Aprobar y aplicar (N BAZ)» envía una única llamada `apply_paid_changes` con un id fijado al crear la propuesta; doble clic = un cobro. Saldo insuficiente: no se llama al servidor.
- Fallo con código PostgreSQL = revertido («no se descontaron BAZ»). Fallo sin código (red, timeout) = **incierto** (`BazarUncertainOperationError`): la propuesta queda reintentable con el mismo id (el servidor replica, nunca cobra dos veces) y ya no se afirma falsamente que no hubo cobro.
- Si la tienda cambió desde la propuesta, el servidor la rechaza y queda «caducada». Descartar nunca llama al servidor. Deshacer usa su propio id, una vez, sin reembolso.
- La API externa opcional solo aporta sugerencias de texto y nunca bloquea la propuesta.

### 4.8 Imágenes y paginación (P4 · migración 004)
- Columnas **aditivas**: `thumb_url` (data URL validada ≤ 20 000 caracteres, solo webp/jpeg/png) y `has_image` (generada). Las imágenes Base64 existentes **no se modifican ni se borran**.
- Directorio y vitrina usan `BAZAR_PRODUCT_LIST_COLUMNS` (sin `image_url`), paginación por rango con orden estable y detección de página siguiente sin `COUNT`; botones «Ver más negocios/productos» con error real. El directorio mantiene 60 negocios por página (como antes).
- Productos antiguos sin miniatura: la imagen completa se pide solo para la tarjeta mostrada (`BazarProductImage`) o para los ≤ 24 destacados; el panel del dueño genera las miniaturas en su navegador y las guarda con `bazar_set_product_thumbs` (gratis, solo dueño/admin, solo productos con imagen). Un trigger borra la miniatura si cambia la imagen. Sin almacenamiento externo ni coste nuevo.
- Plan de almacenamiento: mientras no se autorice R2/Storage (R2 devolvió 403/10042 y requiere decisión de facturación), Base64 sigue como fuente y las listas cargan solo miniaturas. Migrar después a objetos es compatible: bastará con rellenar `image_url` con URLs.

### 4.9 Legal, calidad y dependencias (P4)
- `/condiciones` y `/privacidad` usan `BazarLegalPage` con textos **distintos** y «Versión 2026-12-01»; describen agente (propuesta + aprobación, deshacer sin reembolso), bono una vez por cuenta, máximo 3 negocios, datos de registro y retención de 7 días. La aceptación versionada se guarda en `bazar_terms_acceptances`.
- `npm audit` encontró 3 vulnerabilidades altas: se actualizaron solo versiones de parche en el lockfile (react-router/react-router-dom 7.18.4→7.18.7, ws 8.22.0→8.23.1, set-cookie-parser 2.7.3). Resultado: 0 vulnerabilidades.
- gitleaks encontró 5 coincidencias en el historial público: 4 claves Supabase **publicables** (públicas por diseño, protegidas por RLS) y un nombre de clave de caché. Se revisaron una a una y se listan por huella exacta en `.gitleaksignore` (no se desactivó ninguna regla). No hay claves secretas ni `service_role` en el historial.

## 5. Tabla de hallazgos, estado y evidencia

| ID | Área | Problema | Gravedad | Estado | Evidencia |
|---|---|---|---|---|---|
| SEC-01 | Privacidad | Lectura pública de facturación, propietario y saldos | HIGH | **CORREGIDO** | PRIV-01/02/03 PASS; baseline lo reproduce |
| SEC-02 | RPC | Sync de permanencia sobre negocio ajeno | CRITICAL | **CORREGIDO** | RPC-01 PASS |
| SEC-03 | RPC | `TRUNCATE`/`REFERENCES`/`TRIGGER` a authenticated | CRITICAL | **CORREGIDO** | RPC-03 PASS |
| SEC-04 | RPC | Autorización por correo y comparación con NULL | HIGH | **CORREGIDO** | RPC-02 PASS (correo, uid NULL, admin por rol) |
| SEC-05 | RPC | SECURITY DEFINER sin `search_path` fijo/EXECUTE PUBLIC | MEDIUM | **CORREGIDO** | RPC-03 PASS |
| ORD-01 | Pedidos | Precio/total/stock/variante del cliente; sin idempotencia | CRITICAL | **CORREGIDO** | ORD-01/02/03, CONC-01/02 PASS |
| SHOP-01 | Vitrina | Primera variante automática, éxito falso, moneda incoherente, valoraciones/envíos ficticios | HIGH | **CORREGIDO** | `BazarStorefrontCheckout.test.tsx` (4 tests) PASS |
| CUR-01 | Monedas | Precio etiquetado en moneda del negocio y guardado como CUP | MEDIUM | **CORREGIDO** (código nuevo) | Panel/directorio/vitrina en CUP; sin migración de datos |
| SHOP-02 | Vitrina | Carrito no persistente | LOW | ABIERTO | – |
| FIN-01 | Billeteras | Ajuste admin registra saldo final, solo BAZR, sin delta BAZ | HIGH | **CORREGIDO** | WAL-01..06, CONC-05, WAL-07 PASS (`a1b5686`) |
| FIN-02 | Billeteras | Consumo/crédito sin idempotencia obligatoria; coste elegido por el cliente | HIGH | **CORREGIDO** | CONC-03/04 PASS; E2E-05 (JWT real) |
| FIN-03 | Billeteras | Sin rate limit en solicitudes de recarga | MEDIUM | **CORREGIDO** | WAL-04 PASS (límites de importe, máx. 3 pendientes y 10 por 24 h) |
| REG-01 | Registro | Email autoconfirmado, bono por correo, aprovisionamiento no atómico | CRITICAL | **CORREGIDO** | REG-01..03, CONC-06/07 PASS; **E2E-01/03 con GoTrue y Edge reales** |
| REG-02 | Registro | Sin límite de negocios/rate limit; errores internos devueltos | HIGH | **CORREGIDO** | REG-04..08 PASS; E2E-02 (honeypot, enumeración, 429) |
| ORD-02 | Pedidos | Sin rate limit anónimo de pedidos | MEDIUM | ABIERTO | Requiere diseño (servicios/D1) |
| AG-01 | Agente | Cobra antes, aplica cambios sin propuesta ni confirmación; un test existente lo exige | HIGH | **CORREGIDO** | `BazarAgentFlow.test.tsx` (10), `BazarV18` reescritos (`f7fc39c`) PASS |
| IMG-01 | Imágenes | Base64 en respuestas públicas; catálogo sin paginación | MEDIUM | **CORREGIDO** | IMG-01..03 PASS; `bazarCatalogPaging`/`BazarStorefrontPaging`; E2E-06, E2E-B1 |
| LEG-01 | Legal | Privacidad/condiciones sin versión ni aceptación fechada | MEDIUM | **CORREGIDO** | Páginas separadas y versionadas; aceptación en BD (REG-02); tests legales en `BazarAgentFlow` |
| CI-01 | Pruebas | Sin SQL/RLS/concurrencia | HIGH | **CORREGIDO** | SQL aislado + E2E aislado completo (E2E-01..08, B1/B2) |
| CI-02 | Pruebas | Sin ESLint, sin análisis de dependencias/secretos en CI | MEDIUM | **CORREGIDO** | `bazar-quality.yml` verde; `dependency-review-action` BLOQUEADO (ver §6) |
| PERF-01 | Calidad | Errores de consultas ignorados, casts sin validar | MEDIUM | **PARCIAL** | Corregido en directorio/vitrina/pedido; resto pendiente |
| OPS-01 | Ops | Referencias históricas de despliegue ≠ estado activo | LOW | ABIERTO | – |
| SEC-06 | Historial | Claves publicables en el historial público | INFO | **REVISADO** | gitleaks: 5 coincidencias, ninguna secreta (`.gitleaksignore`) |
| DEP-01 | Dependencias | react-router y ws con vulnerabilidades altas | HIGH | **CORREGIDO** | `npm audit`: 0 (`cae6683`) |

### Resultados ejecutados tras las correcciones
| Ejecución | Commit | Resultado |
|---|---|---|
| [46890309818](https://github.com/StudioLexair/bazarmenu/actions/runs/46890309818) | `480d4fa` (SQL) | baseline reproduce 3/3; recovery 17/17 aserciones + CONC-01/02 PASS |
| [46890952984](https://github.com/StudioLexair/bazarmenu/actions/runs/46890952984) | `14c6bb3` | **FALLO real**: 1 test existente buscaba la etiqueta «Precio en CUP *» renombrada. Se restauró la etiqueta, sin cambiar el test |
| [46891117798](https://github.com/StudioLexair/bazarmenu/actions/runs/46891117798) | `b76e01a` | TypeScript OK, **109/109** tests (18 archivos), build OK, inventario 25 archivos/1 277 638 bytes; NEG-01 PASS; recovery completo PASS |
| [46897011989](https://github.com/StudioLexair/bazarmenu/actions/runs/46897011989) | `a1b5686` (P1) | 128/128 tests; WAL-01..06, CONC-03/04/05, WAL-07 (0/6 desviaciones) PASS; baseline reproduce FIN-01/02/03 |
| [46899119392](https://github.com/StudioLexair/bazarmenu/actions/runs/46899119392), [46899119640](https://github.com/StudioLexair/bazarmenu/actions/runs/46899119640) | `6bc578d` (P2) | 148/148 tests (22 archivos); `deno check` OK; REG-01..08, CONC-06/07, REG-09 (0/12) PASS; 4 navegadores OK |
| [46900604854](https://github.com/StudioLexair/bazarmenu/actions/runs/46900604854), [46900604815](https://github.com/StudioLexair/bazarmenu/actions/runs/46900604815) | `f7fc39c` (P3) | 159/159 tests (23 archivos), incluidos `BazarAgentFlow` (10) y `BazarV18` (9); SQL completo PASS |
| [46902263154](https://github.com/StudioLexair/bazarmenu/actions/runs/46902263154), [46902262846](https://github.com/StudioLexair/bazarmenu/actions/runs/46902262846) | `b82fa05` (P4 imágenes) | 173/173 tests (25 archivos); IMG-01..03 y réplica REG-03 PASS |
| [46902648768](https://github.com/StudioLexair/bazarmenu/actions/runs/46902648768) | `b4e6a24` | **FALLO real** (calidad): 3 vulnerabilidades altas, 6 errores ESLint en el E2E `.mjs`, 5 coincidencias gitleaks, Dependency graph desactivado. Corregido en `cae6683` |
| [46903280250](https://github.com/StudioLexair/bazarmenu/actions/runs/46903280250) | `cae6683` | ESLint 0 problemas; `npm audit` 0; gitleaks 221 commits sin fugas; diff de lockfile |
| [46905793822](https://github.com/StudioLexair/bazarmenu/actions/runs/46905793822), [46906950802](https://github.com/StudioLexair/bazarmenu/actions/runs/46906950802), [46908779825](https://github.com/StudioLexair/bazarmenu/actions/runs/46908779825) | `3b2aa23`…`cf7c56a` | **FALLOS reales del E2E durante su puesta a punto**: CLI 3.4+ escribe `config.jsonc`; el límite por IP usa la IP del gateway (`x-real-ip`), no un `X-Forwarded-For` falsificado (se corrigió el test, no el código); la conciliación exige rol de servicio; la miniatura de prueba no era decodificable y la app mostró correctamente su marcador |
| [46911913543](https://github.com/StudioLexair/bazarmenu/actions/runs/46911913543), [46911913913](https://github.com/StudioLexair/bazarmenu/actions/runs/46911913913), [46911913432](https://github.com/StudioLexair/bazarmenu/actions/runs/46911913432), [46911913529](https://github.com/StudioLexair/bazarmenu/actions/runs/46911913529) | `1fcf912` | **E2E aislado completo PASS**: E2E-01..08 (GoTrue, correo, JWT, Edge, RLS, cobro, miniaturas, pedido, conciliación 0/4) y E2E-B1/B2 (app compilada + pedido real por la UI); 173/173 tests; SQL completo PASS; calidad verde |

## 6. Riesgos y compatibilidad
- **Acoplamiento de despliegue.** La migración retira la lectura anónima de la tabla privada y la firma antigua de `bazar_place_order`:
  - el frontend publicado actualmente dejaría de cargar directorio/vitrina tras migrar;
  - el frontend nuevo no carga contra una base sin migrar.

  Hay que aplicar la migración y publicar el frontend en la misma ventana de mantenimiento.
- La vista pública es propiedad del rol que la crea y omite RLS por diseño (lista blanca). El linter de Supabase la marcará como «security definer view»: es intencional y la cubre PRIV-02.
- Los tests SQL emulan los claims del JWT; desde P4 el E2E aislado prueba además GoTrue, JWT, correo (Mailpit) y Edge Runtime **en local**. Sigue sin probarse el entorno alojado real: entrega de correo SMTP de producción, configuración de Auth del proyecto y cabeceras del proxy de Supabase.
- **Despliegue conjunto obligatorio** de las migraciones 002–004, la Edge Function `bazar-merchant` de esta rama y el frontend: el frontend nuevo llama a `bazar_apply_paid_changes`, `bazar_provision_business` y `bazar_set_product_thumbs`, y la Edge Function nueva depende de 003.
- En Supabase Auth debe estar **activado «Confirm email»** (si no, GoTrue abriría sesión; la Edge Function no la entrega y el aprovisionamiento sigue exigiendo correo confirmado, pero el registro quedaría en estado incoherente). Añadir `https://bazarmenu.pages.dev/registro` y `https://bazarmenu.ddns.net/registro` a las URL de redirección.
- El límite por IP confía en `cf-connecting-ip`/`x-real-ip` antes que en `X-Forwarded-For`. En local el gateway fija `x-real-ip` (E2E-02 lo demuestra); hay que confirmar el mismo comportamiento en el proyecto alojado. El límite por correo no depende de la IP.
- **BLOQUEADOS** (no ejecutados, no se marcan como PASS): `actions/dependency-review-action` (el Dependency graph del repositorio está desactivado y activarlo es un ajuste del propietario; se sustituyó por `npm audit` + diff del lockfile); rate limit anónimo de pedidos (ORD-02, requiere diseño en servicios/D1); migración de imágenes a almacenamiento de objetos (R2 403/10042, requiere decisión de facturación).
- Deuda previa a este PR (no introducida aquí): `as unknown as` en tres tests antiguos (`bazarImages`, `bazarAgentApi`, `BazarV16`). Los tests nuevos de esta rama usan fixtures tipadas (`src/test/fixtures.ts`).
- Riesgos restantes: el panel del dueño todavía descarga sus propias imágenes completas (necesarias para editar); la búsqueda de la vitrina filtra solo las páginas ya cargadas; carrito no persistente (SHOP-02).

## 7. Instrucciones de migración controlada (manual, NO ejecutadas)
1. Revisar y aprobar el PR. No fusionar sin revisar §5.
2. Ventana de mantenimiento: pausar las escrituras de la vitrina si hay tráfico.
3. Copia de seguridad verificada del proyecto núcleo (`pg_dump` del esquema `public` + datos) y anotar los saldos BAZ/BAZR de control.
4. Aplicar **en orden** con el rol `postgres` (`psql --set ON_ERROR_STOP=1`), cada una transaccional y reaplicable (CI las aplica dos veces):
   1. `20261201_001_privacy_rpc_orders.sql`
   2. `20261202_002_wallet_ledger.sql` — crea la **línea base de conciliación** con los saldos actuales; no altera ningún saldo. Tras aplicarla, `select * from bazar_wallet_reconciliation() where drift <> 0` (como admin) debe devolver 0 filas.
   3. `20261203_003_registration_provisioning.sql` — marca como «bono ya recibido» a todos los dueños existentes.
   4. `20261204_004_images_pagination.sql` — solo columnas/índices/trigger/función aditivos.
4b. Desplegar la Edge Function `bazar-merchant` de esta rama y activar «Confirm email» en Auth (ver §6).
5. Verificar:
   - `select count(*) from bazar_public_businesses;` como `anon`;
   - `has_table_privilege('anon','public.bazar_businesses','SELECT') = false`;
   - saldos iguales a los anotados.
6. Publicar el frontend de esta rama con el workflow manual existente (requiere aprobación humana explícita).
7. Opcional, tras limpiar datos: `alter table bazar_products validate constraint bazar_products_stock_nonnegative;` y lo mismo para `bazar_products_price_nonnegative`.
8. **Reversión:** restaurar las políticas/funciones anteriores desde `infra/bazar/core-schema.sql` (secciones de políticas, grants y funciones). Las tablas y columnas nuevas (`request_id`, `currency`, operaciones/ledger, solicitudes de aprovisionamiento, `thumb_url`, `has_image`) son aditivas y pueden quedarse; no borrar `bazar_wallet_operations` ni el ledger (son evidencia contable).
