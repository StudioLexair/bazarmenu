# Bazar Menu: informe final de corrección C1–C6

**Rama:** `fix/bazar-security-stability` (PR #1, borrador).
**Punto de partida:** `ad6ca4c`, auditoría final «APTO CON CONDICIONES».
**Alcance:** commits `a4a56f0` … HEAD. No se ha fusionado, desplegado ni migrado nada en producción, y no se ha tocado Supabase, Cloudflare ni datos reales.

**Estados permitidos:**
- **PASS:** ejecutado y correcto.
- **FAIL:** ejecutado y fallido.
- **PARTIAL:** cumplido en parte.
- **NOT TESTED:** no ejecutado.
- **BLOCKED:** requiere autorización o recursos externos.

## 1. Resumen ejecutivo
Los seis bloques de corrección y los hallazgos M-06 y L-01…L-10 están implementados en commits pequeños, con pruebas reproducibles en PostgreSQL 17 desechable y Vitest.

| Bloque | Estado | Evidencia principal |
|---|---|---|
| **C1** (H-01) recuperación segura | PASS | REC-01/02/03, NEG-02 |
| **C2** (H-02) compatibilidad entre versiones | PARTIAL | TRN-01..04 y MIG-04 en PASS. Las pestañas de la SPA **anterior** no pueden mostrar el aviso de recarga: fallan cerradas (§6) |
| **C3** (H-03) límites de pedidos, stock y restock | PASS | ORD-04..10, CONC-08..10 |
| **C4** (M-03/04/05) migraciones | PASS | MIG-01..03 |
| **C5** cabeceras IP y staging | PARTIAL | Lógica PASS (Vitest) y E2E local desechable con las 3 cabeceras falsificadas: PASS (CI, E2E-02). Staging **BLOCKED** |
| **C6** (M-01) política de cobro | PASS | PAY-01..05, RPC-04, tabla §3 |
| M-06, L-01, L-02, L-03 | PASS | ORD-08/09, SLUG-01, ORD-01/CONC-02, L-03 |
| L-04 … L-10 | Ver §3 | PASS / PARTIAL / BLOCKED según el punto |

Resultados finales en local:
- **SQL:** recovery con 84 PASS, ejecutado en C.UTF-8 y en C; baseline con NEG-01/02 en PASS.
- **Frontend:** Vitest 31 archivos / 226 tests PASS; tsc y ESLint sin errores; build PASS; `npm audit` sin vulnerabilidades.
- **Mutantes nuevos:** 7/7 detectados.
- **CI** en `094e922`: seguridad, E2E (Chromium + Firefox), pruebas completas y calidad (gitleaks), todo en success (§8).
- **Conciliación:** 0 drift, 0 rupturas de cadena.
- **Invariantes de seguridad:** OK.

## 2. Hallazgos originales (auditoría de `ad6ca4c`)
| ID | Gravedad | Hallazgo |
|---|---|---|
| H-01 | Alta | La «reversión» del §7.8 del documento de recuperación restauraba políticas, grants y funciones inseguras de `core-schema.sql` |
| H-02 | Alta | 001/002 retiran RPC antiguas sin transición. La Edge anterior autoconfirmaba correos (`email_confirm: true`), insertaba negocios como `service_role` y calculaba el bono ella misma |
| H-03 | Alta | Pedidos anónimos sin límite de frecuencia ni de unidades. El restock al cancelar no era auditable ni seguro bajo concurrencia |
| M-01 | Media | Políticas de escritura directa del dueño: cambios de pago sin cobro |
| M-02 | Media | `clientIp` confiaba en `cf-connecting-ip` → `x-real-ip` → XFF izquierdo (falsificables) |
| M-03/M-04/M-05 | Media | Línea base de conciliación reabsorbible; reaplicar migraciones perdía grants; grants globales sobre objetos ajenos |
| M-06 | Media | El dueño podía modificar `total_cup`, `items` y otros campos de los pedidos |
| L-01 | Baja | Slug distinto entre TS y SQL, y dependiente de la configuración regional |
| L-02 | Baja | Idempotencia de pedidos sin huella de contenido |
| L-03 | Baja | `operation_id` reutilizable entre negocios, sin prueba |
| L-04 … L-10 | Baja | E2E solo en Chromium; miniaturas sin reintento; inflado de visitas; checks NOT VALID con stock −2; `select('*')`; Dependency graph desactivado; inventario de despliegue |

## 3. Correcciones
| Hallazgo | Corrección | Commit | Estado |
|---|---|---|---|
| C1/H-01 | El §7.8 se sustituye por **§8 Recuperación solo hacia delante** (clases A–E, cuándo restaurar copia y cuándo escribir una migración correctiva). Se añade `verify-security-invariants.sql` (I-01..I-09). 001 reactiva RLS en todas las tablas Bazar | `3041a56` | PASS |
| C2/H-02 | Trigger `bazar_guard_business_insert`: los negocios solo se crean dentro de `bazar_provision_business`. Bloqueo de cuentas autoconfirmadas por la Edge anterior tras el marcador `registration_v2`. `bazar_api_contract()` y `BazarVersionGuard` en la SPA | `a449137` | PARTIAL (§6) |
| C3/H-03 + M-06 + L-02 | Límite atómico por negocio y por hash del teléfono normalizado (ventana configurable), tope de unidades, `bazar_set_order_status` con bloqueo y restock único, historial `bazar_order_events`, huella `request_hash` | `7ad6b6f` | PASS |
| C4 | Registro de grants `bazar_function_grants`, ámbito solo Bazar, marcador de línea base | `a4a56f0` | PASS |
| C5/M-02 | `clientIp` lee **una** cabecera (`BAZAR_CLIENT_IP_HEADER`, por defecto `cf-connecting-ip`), valida el formato IP y nunca usa el XFF izquierdo. El E2E falsifica las 3 cabeceras | `2111ae5` | PARTIAL (staging BLOCKED) |
| C6/M-01 + L-03 | Escrituras del dueño solo por RPC, cobro atómico con precio del servidor, pruebas de `operation_id` entre negocios | `1a87aca` | PASS |
| L-01 | Algoritmo único NFKD en SPA, Edge y SQL, con vectores compartidos | `9eb88b6` | PASS |
| L-04 | Navegador E2E en Chromium **y Firefox** | `c5fb9af` | PASS (CI 46931904482: E2E-B1/B2 en ambos) |
| L-05 | Reintentos de miniaturas (0,8 s y 2,5 s); se liberan los productos tras el último fallo; se procesan todos, por lotes | `c669513` | PASS |
| L-06 | Una visita por tienda y sesión (SPA) + tope atómico por tienda y minuto en la BD (007) | `c669513`, `d9ced6b` | PASS |
| L-07 | 007 deja el stock negativo heredado en 0, lo audita en `bazar_data_repairs` y valida los checks | `d9ced6b` | PASS |
| L-08 | Sin `select('*')`; columnas explícitas; errores de carga visibles | `c669513` | PARTIAL: el panel del dueño sigue descargando la foto completa, necesaria para editar |
| L-09 | Documentados el estado y los sustitutos en CI | `c5fb9af` | PASS (doc). Activar los ajustes: BLOCKED (propietario) |
| L-10 | `docs/BAZAR-DEPLOYMENT-INVENTORY.md` | `c5fb9af` | PASS (doc). Estado en vivo: NOT TESTED |

**C6: política de cobro (sin precios inventados; solo tarifas existentes en `bazar_action_costs`):**

| Operación | Coste existente | Mecanismo | Estado |
|---|---|---|---|
| Datos, horario, promoción, categoría, producto | 10 BAZ cada una (`save_*`) | `bazar_apply_paid_changes`: cobro + cambio en una transacción | PASS (PAY-02, RPC-04) |
| Monedas / exportar CSV | 20 / 30 BAZ | ídem | PASS |
| Agente (catálogo 150, estilo de catálogo 155, estilo/precios/auditoría 100, stock/promoción 50) | Tarifa existente | ídem | PASS |
| Deshacer | Gratis | `bazar_undo_operation`, una vez | PASS (WAL-03, L-03) |
| Stock ±1, borrar producto o categoría, estado del pedido | **Sin tarifa → gratis (A)** | RPC con verificación de propiedad | PASS (PAY-03/04, ORD-08) |
| Configuración del agente | Sin tarifa → gratis | RLS del dueño | PASS |
| Verificar / suspender | Solo admin | `bazar_admin_set_business_flags` | PASS (PAY-05) |
| Miniaturas | Gratis | RPC `bazar_set_product_thumbs` (comprobado en `saveBazarProductThumbs`) | PASS |
| Escritura directa en tablas | — | Denegada | PASS (PAY-01) |

## 4. Archivos y commits
| Commit | Descripción |
|---|---|
| `a4a56f0` | C4: grants solo Bazar, registro idempotente, línea base única |
| `7ad6b6f` | C3/M-06/L-02: límites de pedidos, RPC de estado, restock único, huella |
| `1a87aca` | C6/L-03: escrituras del dueño solo por RPC |
| `9eb88b6` | L-01: slug único |
| `a449137` | C2: transición fail-closed, guard de altas, contrato cliente/API |
| `3041a56` | C1: recuperación hacia delante + invariantes |
| `2111ae5` | C5: cabecera IP configurable |
| `c669513` | L-05/L-08/L-06 cliente |
| `d9ced6b` | L-06/L-07: migración 007 |
| `c5fb9af` | L-04/L-09/L-10 |

Diferencia con `ad6ca4c` antes de este informe: 40 archivos, +2259 / −255 líneas.

**Archivos nuevos:**
- `infra/bazar/migrations/…005…`, `…006…` y `…007…`;
- `infra/bazar/verify-security-invariants.sql`;
- `supabase/functions/bazar-merchant/slug.ts`;
- `src/lib/apiContract.ts`, `src/lib/bazarThumbBackfill.ts` y `src/components/BazarVersionGuard.tsx`;
- tests nuevos de Vitest;
- `tests/sql/legacy-data.sql` y `tests/fixtures/slug-vectors.json`;
- `docs/BAZAR-DEPLOYMENT-INVENTORY.md` y este informe.

## 5. Migraciones nuevas
Todas son transaccionales, reaplicables (MIG-02 reaplica cada una por separado sin cambiar grants, políticas ni funciones) y **solo para revisión**: no se han aplicado en ningún proyecto.

| Migración | Contenido |
|---|---|
| `20261205_005_owner_writes_via_rpc.sql` | Revoca las escrituras directas del dueño. RPC de stock, borrado, banderas admin y miniaturas |
| `20261206_006_api_contract_version.sql` | Tabla y función `bazar_api_contract()` con `{contract: 2, min_client: 2}`. Reaplicarla nunca baja `min_client` |
| `20261207_007_views_cap_legacy_cleanup.sql` | Tope de visitas (`bazar_view_limits.per_minute = 30`) y `bazar_data_repairs`. El stock negativo pasa a 0 y se validan los checks. **Modifica filas reales de stock negativo** (consulta previa en §11) |

001–004 se editaron en el mismo archivo, porque siguen siendo de revisión y no se han aplicado nunca. Entre otros cambios:
- los `drop` de 001/002 conservan el guard heredado;
- 001 reactiva RLS;
- 003 añade el guard de altas y el marcador `registration_v2`.

## 6. Compatibilidad entre versiones
**Decisión (C2): variante segura de A, expand-contract «fail-closed», sin adaptadores.** Se evaluó lo siguiente:
- **A con adaptadores RPC:** se probó y se descartó.
  - Las sobrecargas con el mismo nombre volvían ambiguas las llamadas posicionales de `bazar_place_order` (fallo reproducido por ORD-01).
  - Además, capturaban las llamadas nuevas a `bazar_request_recharge` (fallo reproducido por WAL-04).
  - Un `consume_baz` que cobre sería inseguro: el panel antiguo escribe después directamente, y esas escrituras están revocadas, así que cobraría sin aplicar el cambio.
- **B, corte coordinado:** requiere invalidar sesiones en Supabase, que es un cambio de configuración pendiente de autorización.

| Cliente | Contra la base migrada | Prueba |
|---|---|---|
| SPA nueva (contrato 2) | Funciona. Comprueba `bazar_api_contract()` al arrancar, al volver a la pestaña y cada 5 min, y pide recargar si `min_client > 2` | TRN-04, `BazarVersionGuard.test.tsx` (4) |
| SPA anterior (contrato 1) | **Falla cerrada.** `consume_baz`, la recarga, el crédito admin, los saldos admin y el pedido con `p_total_cup` dan 42883 sin efecto, y las lecturas y escrituras directas dan 42501. No puede mostrar el aviso de recarga porque su código no lo tiene. La vitrina antigua abre WhatsApp sin registrar el pedido | TRN-01; sondas OLD-1..5 de la auditoría repetidas: todas fallan |
| Edge anterior (`422e022`) | No puede crear negocios ni bonos: `INSERT` como `service_role` → PT426. Las cuentas que autoconfirme después del corte no pueden aprovisionar | TRN-02, TRN-03 |
| Edge nueva | Registro con verificación de correo y aprovisionamiento por RPC | REG-01..09, E2E-01..03 (CI) |
| SPA nueva contra la base **sin** migrar | No funciona en panel, pedidos ni billetera | Por eso el orden de despliegue es: SPA + Edge, e inmediatamente 001→007 |

**Contract futuro:** basta una migración que suba `min_client`. No quedan adaptadores que retirar.

## 7. Pruebas
| Suite | Comando | Resultado |
|---|---|---|
| TypeScript | `npx tsc --noEmit -p .` | PASS |
| ESLint | `npx eslint .` | PASS (0 problemas) |
| Vitest | `npx vitest run` | PASS: 31 archivos, 226 tests |
| Build | `npm run build`, `npm run build:bazar`, `node scripts/audit-bazar-build.mjs` | PASS (26 archivos, 1 304 088 bytes) |
| SQL recovery: RLS, RPC, pedidos, billeteras, concurrencia, conciliación, registro, migraciones, recuperación | `scripts/run-sql-security.py recovery` (clúster PG17 nuevo) | PASS: 84 aserciones, en C.UTF-8 y en C |
| SQL baseline (control negativo) | `run-sql-security.py baseline` | PASS: NEG-01 (la suite falla sobre el esquema original) y NEG-02 (los invariantes fallan) |
| Supply chain | `npm audit --audit-level=high` | PASS (0) |
| Secretos | gitleaks (historial completo) | PASS en CI (46931904353). En local no está instalado |
| E2E aislado (GoTrue, Edge, navegador) | `bazar-e2e.yml` (Supabase local desechable en el runner) | PASS en CI: E2E-01..08, B1/B2 en Chromium y Firefox |
| Mutación (7 nuevos) | `mut2/run.sh` | PASS: 7/7 detectados |

**Pruebas nuevas de esta fase:**
- TRN-01..04, MIG-04;
- REC-01..03, NEG-02;
- VIEW-01/02, STOCK-01;
- Vitest: `BazarVersionGuard`, `bazarClientIp`, `bazarThumbBackfill`, `bazarColumns`.

ORD-06 y TRN-03 pasaron de `select … as x` (solo imprimían) a aserciones reales.

**Mutantes nuevos (código de esta fase):**

| Mutante | Cambio | Detectado por |
|---|---|---|
| N1 | Guard de altas sin `service_role` | TRN-02 |
| N2 | Ventana de autoconfirmación a 0 s | TRN-03 |
| N3 | 001 sin reactivar RLS | REC-02 (invariante I-01) |
| N4 (estilo M4) | `bazar__existing_operation` no compara `business_id` | L-03 |
| N5 | Sin tope de visitas | VIEW-01 |
| N6 | `bazar_set_order_status` sin `FOR UPDATE` | CONC-10 (doble restock: 2 sesiones `changed: true`) |
| N7 | `clientIp` vuelve a leer el XFF izquierdo | `bazarClientIp.test.ts` (3 tests) |

## 8. Evidencia
**Base SQL local tras la suite completa (HEAD de código `c5fb9af`):**
- `verify-security-invariants.sql` → `BAZAR SECURITY INVARIANTS OK`;
- conciliación: 12 filas, `drift <> 0`: 0, `chain_breaks`: 0.

**Sondas adversariales de la auditoría, repetidas sobre la base migrada:**
- OLD-1 (lectura anónima) → `permission denied`;
- OLD-2 (pedido con total del cliente) → la función no existe;
- OLD-3 (`consume_baz`) → la función no existe;
- OLD-4 (recarga v1) → error, sin efecto;
- OLD-5 → `permission denied`;
- S1 (escritura directa del dueño) → `permission denied`;
- O1/O2 (pedido; misma clave con otro contenido) → precio del servidor y «Referencia de pedido ya utilizada con otro contenido».

Las sondas se ejecutan en una sola transacción, así que el resto queda cubierto por las aserciones ORD/PAY.

**REC-02:** se simula la antigua reversión (RLS desactivado, lectura anónima, TRUNCATE, escrituras del dueño, `consume_baz` con importe del cliente, `search_path` mutable y RPC admin para anon). Todo se detecta. Reaplicar 001→007 deja una instantánea de grants, políticas y funciones idéntica, los saldos iguales y 0 drift.

**CI sobre `094e922`** (rama publicada; PR #1 sigue en borrador):

Todas las ejecuciones terminaron en **success**:

| Workflow | Ejecución (pull_request) | Ejecución manual (workflow_dispatch) | Ejecución (push) |
|---|---|---|---|
| Auditoría aislada de seguridad | 46931905000 | — | 46930181301 |
| E2E aislado | 46931904482 | 46931558908 | — |
| Pruebas completas | 46931904481 | 46931568838 | — |
| Calidad, dependencias y secretos | 46931904353 | 46931563737 | — |

Los eventos `pull_request` llegaron con unos 10 minutos de retraso. Mientras tanto se lanzaron manualmente (`workflow_dispatch`) los mismos workflows de CI; no se usó el de publicación.

Lo que muestran los registros:
- **Auditoría de seguridad:** RECOVERY SQL SUITE COMPLETE con TRN-01..04, VIEW-01/02 y REC-01..03; NEG-01/02 en baseline.
- **E2E:**
  - E2E-02: «6th attempt per IP/hour 429 even with different spoofed X-Forwarded-For, X-Real-IP and CF-Connecting-IP»;
  - E2E-08: conciliación 0/4 billeteras con drift;
  - `[chromium]` y `[firefox]`: E2E-B1/B2 en PASS.
- **Calidad:** `npm audit` 0, ESLint OK y gitleaks sobre el historial completo en success.

## 9. Riesgos residuales
1. **Pestañas abiertas de la SPA anterior** tras migrar: errores genéricos hasta recargar. No hay pérdida de dinero ni de datos.
2. **Cabecera IP en la Edge alojada sin verificar.** Si `cf-connecting-ip` no llega, todas las altas comparten el cubo `desconocida`, con 5 por hora. Es seguro, pero puede bloquear a usuarios legítimos (BLOCKED, staging).
3. **Tope de visitas por tienda y minuto, no por visitante:** la base de datos no recibe la IP. Limita el inflado a 30 por minuto, sin eliminarlo.
4. **El panel del dueño descarga las fotos completas** (L-08 PARTIAL).
5. **La 007 modifica stock negativo real,** de forma auditada y reversible desde `bazar_data_repairs`.
6. **Dependency graph, Dependabot y secret scanning desactivados.** Los sustituyen `npm audit` y gitleaks en CI.
7. **Configuración de Auth en el proyecto real sin comprobar:** «Confirm email», SMTP y plantillas.
8. **La Edge desplegada sigue siendo la antigua** hasta el despliegue autorizado. La 003 la neutraliza solo cuando se aplique.

## 10. Decisiones que requieren autorización de Studio Lexair
1. **Confirmar la decisión C2:** variante fail-closed sin adaptadores, en lugar de adaptadores. Así se acepta el riesgo residual 1, o bien elegir B (corte con invalidación de sesiones).
2. **Staging (C5):**
   - verificar en un proyecto de staging, nunca en producción, «Confirm email», SMTP, plantillas, redirecciones y la cabecera IP real de la Edge;
   - fijar `BAZAR_CLIENT_IP_HEADER` si hace falta.
3. **Aplicar 001→007 en producción** y desplegar la SPA y la Edge (ventana y responsable). Incluye aceptar la reparación de stock negativo de la 007.
4. **Activar en GitHub** Dependency graph, Dependabot alerts y secret scanning; opcionalmente, `dependabot.yml`.
5. **Valores de límites:** pedidos 60/negocio y 5/teléfono por cada 60 s, 20 unidades por línea; visitas 30 por minuto. Son valores técnicos, no tarifas; ajustarlos si el negocio lo pide.
6. **Tarifas:** las operaciones sin tarifa existente siguen siendo gratuitas. Cualquier cobro nuevo requiere una tarifa aprobada.

## 11. Procedimiento de despliegue (no ejecutado)
Detalle en `docs/BAZAR-SECURITY-RECOVERY.md` §7.
1. Aprobar el PR.
2. Hacer una copia `pg_dump -Fc` **con privilegios**, anotar los saldos de control y restaurar la copia en local para ejecutar los invariantes.
3. Revisar el stock negativo con `select id, stock_qty from bazar_products where stock_qty < 0`.
4. Publicar la SPA (`bazar-publish.yml`) y la Edge Function de la rama, y activar «Confirm email».
5. Aplicar 001→007 en orden con `psql -v ON_ERROR_STOP=1`.
6. Comprobar:
   - `verify-security-invariants.sql` → OK;
   - `bazar_wallet_reconciliation()` con drift ≠ 0 → 0 filas;
   - saldos iguales a los anotados;
   - `bazar_api_contract()` → `{contract: 2, min_client: 2}`.

## 12. Procedimiento de recuperación
Resumen de `docs/BAZAR-SECURITY-RECOVERY.md` §8:
- **Solo hacia delante.** Está prohibido restaurar políticas, grants o funciones de `core-schema.sql` o de migraciones históricas, desactivar RLS, devolver funciones con importes del cliente o borrar el ledger.

| Incidente | Acción | ¿Restaurar copia? |
|---|---|---|
| A. Fallo del frontend | Volver a publicar una versión compatible con el contrato vigente. La base no se toca | No |
| B. Migración fallida | Corregir y reaplicar (son transaccionales y reaplicables) | No |
| C. Error lógico | Migración correctiva probada con la suite + invariantes | No |
| D. Corrupción de datos | Pausar escrituras, acotar con la conciliación y corregir con operaciones auditadas. Restaurar copia solo como último recurso: primero en local, con privilegios, aplicar 001→007, invariantes y conciliación, y con autorización | Último recurso |
| E. Controles degradados | Reaplicar 001→007 (REC-02 demuestra que restaura todo sin tocar saldos) | No |
