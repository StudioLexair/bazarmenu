# Bazar Menu: auditoría y recuperación de seguridad

> **Estado: EN CURSO. No apto para producción sin revisión humana.** Este documento registra solo lo ejecutado y comprobado. Nada se ha desplegado, no se ha aplicado ninguna migración en Supabase y no se ha modificado ningún recurso externo (Supabase/Cloudflare). Rama `fix/bazar-security-stability`, base `main@422e022`.

## 1. Resumen ejecutivo

La auditoría estática y la reproducción en PostgreSQL aislado confirmaron fallos **CRÍTICOS** en el núcleo:
- cualquier visitante anónimo podía leer facturación, propietario y saldos de los negocios;
- cualquier usuario autenticado podía disparar el cobro de permanencia de un negocio ajeno y leer su fila completa;
- los pedidos aceptaban precios y totales enviados por el navegador, sin validar stock ni variantes;
- usuarios autenticados tenían `TRUNCATE` (que ignora RLS) sobre la configuración privada del agente.

En esta entrega quedan **corregidos y demostrados en CI aislado**: privacidad pública/privada, autorización de las RPC de permanencia/consumo/recarga, privilegios mínimos, `search_path` fijo y pedidos transaccionales con precio del servidor, idempotencia y concurrencia. También el checkout de la vitrina (variantes, éxito real, moneda, eliminación de valoraciones/envíos ficticios).

Siguen **ABIERTOS**: ledger BAZ/BAZR con deltas e idempotencia, registro con email verificado y anti-abuso, agente con confirmación explícita y ejecución atómica, imágenes/paginación, textos legales versionados, ESLint/análisis de dependencias y E2E completo aislado. Ver §5.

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
- El workflow existente `bazar-tests.yml` (navegadores + smoke de producción de solo lectura) sigue intacto y corre en el PR.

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
| FIN-01 | Billeteras | Ajuste admin registra saldo final, solo BAZR, sin delta BAZ | HIGH | ABIERTO | Revisión de `bazar_admin_set_wallets` |
| FIN-02 | Billeteras | Consumo/crédito sin idempotencia obligatoria; coste elegido por el cliente | HIGH | ABIERTO | `consume_baz`/`apply_credit`/UI |
| FIN-03 | Billeteras | Sin rate limit en solicitudes de recarga | MEDIUM | ABIERTO | – |
| REG-01 | Registro | Email autoconfirmado, bono por correo, aprovisionamiento no atómico | CRITICAL | ABIERTO | Edge `createUser`/provision |
| REG-02 | Registro | Sin límite de negocios/rate limit; errores internos devueltos | HIGH | ABIERTO | Edge catch |
| ORD-02 | Pedidos | Sin rate limit anónimo de pedidos | MEDIUM | ABIERTO | Requiere diseño (servicios/D1) |
| AG-01 | Agente | Cobra antes, aplica cambios sin propuesta ni confirmación; un test existente lo exige | HIGH | ABIERTO | `executePlanImmediately`; `BazarV18.test.tsx` |
| IMG-01 | Imágenes | Base64 en respuestas públicas; catálogo sin paginación | MEDIUM | ABIERTO | – |
| LEG-01 | Legal | Privacidad/condiciones sin versión ni aceptación fechada | MEDIUM | ABIERTO | – |
| CI-01 | Pruebas | Sin SQL/RLS/concurrencia | HIGH | **PARCIAL** | Harness aislado operativo; falta E2E completo aislado |
| CI-02 | Pruebas | Sin ESLint, sin análisis de dependencias/secretos en CI | MEDIUM | ABIERTO | – |
| PERF-01 | Calidad | Errores de consultas ignorados, casts sin validar | MEDIUM | **PARCIAL** | Corregido en directorio/vitrina/pedido; resto pendiente |
| OPS-01 | Ops | Referencias históricas de despliegue ≠ estado activo | LOW | ABIERTO | – |

### Resultados ejecutados tras las correcciones
| Ejecución | Commit | Resultado |
|---|---|---|
| [46890309818](https://github.com/StudioLexair/bazarmenu/actions/runs/46890309818) | `480d4fa` (SQL) | baseline reproduce 3/3; recovery 17/17 aserciones + CONC-01/02 PASS |
| [46890952984](https://github.com/StudioLexair/bazarmenu/actions/runs/46890952984) | `14c6bb3` | **FALLO real**: 1 test existente buscaba la etiqueta «Precio en CUP *» renombrada. Se restauró la etiqueta, sin cambiar el test |
| [46891117798](https://github.com/StudioLexair/bazarmenu/actions/runs/46891117798) | `b76e01a` | TypeScript OK, **109/109** tests (18 archivos), build OK, inventario 25 archivos/1 277 638 bytes; NEG-01 PASS; recovery completo PASS |

## 6. Riesgos y compatibilidad
- **Acoplamiento de despliegue.** La migración retira la lectura anónima de la tabla privada y la firma antigua de `bazar_place_order`:
  - el frontend publicado actualmente dejaría de cargar directorio/vitrina tras migrar;
  - el frontend nuevo no carga contra una base sin migrar.

  Hay que aplicar la migración y publicar el frontend en la misma ventana de mantenimiento.
- La vista pública es propiedad del rol que la crea y omite RLS por diseño (lista blanca). El linter de Supabase la marcará como «security definer view»: es intencional y la cubre PRIV-02.
- Los tests SQL emulan los claims del JWT. La verificación real de GoTrue/JWT/correo queda **BLOQUEADA** sin un entorno Supabase aislado (no autorizado crear infraestructura nueva).

## 7. Instrucciones de migración controlada (manual, NO ejecutadas)
1. Revisar y aprobar el PR. No fusionar sin revisar §5.
2. Ventana de mantenimiento: pausar las escrituras de la vitrina si hay tráfico.
3. Copia de seguridad verificada del proyecto núcleo (`pg_dump` del esquema `public` + datos) y anotar los saldos BAZ/BAZR de control.
4. Aplicar `infra/bazar/migrations/20261201_001_privacy_rpc_orders.sql` con el rol `postgres`, en el SQL editor o con `psql --set ON_ERROR_STOP=1`. Es transaccional: falla o aplica completa.
5. Verificar:
   - `select count(*) from bazar_public_businesses;` como `anon`;
   - `has_table_privilege('anon','public.bazar_businesses','SELECT') = false`;
   - saldos iguales a los anotados.
6. Publicar el frontend de esta rama con el workflow manual existente (requiere aprobación humana explícita).
7. Opcional, tras limpiar datos: `alter table bazar_products validate constraint bazar_products_stock_nonnegative;` y lo mismo para `bazar_products_price_nonnegative`.
8. **Reversión:** restaurar las políticas/funciones anteriores desde `infra/bazar/core-schema.sql` (secciones de políticas, grants y funciones). Las columnas nuevas (`request_id`, `currency`) son aditivas y pueden quedarse.
