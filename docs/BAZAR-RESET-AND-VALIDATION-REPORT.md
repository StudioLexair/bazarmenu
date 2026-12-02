# Bazar Menu: reinicio controlado y validación final

Rama `fix/bazar-security-stability`. Fase iniciada en f959026; scripts y pruebas en 41d368a.
Estados usados: **PASS**, **FAIL**, **PARTIAL**, **NOT TESTED**, **BLOCKED**.

**Decisión del propietario (2026-12-02): opción «preparar».**
- Se hace la copia verificada, se escribe el procedimiento y se ensaya en local.
- **El borrado en producción queda BLOCKED.** Se ejecuta en la misma ventana en que se autoricen el despliegue de la nueva Edge Function y las migraciones 001→007.
- Motivo: la Edge `bazar-merchant` v2 que está en producción crea cuentas autoconfirmadas. Si se borra la cuenta del propietario mientras sigue activa, cualquiera podría registrar su correo sin verificarlo.

## Resumen

| Bloque | Estado |
|---|---|
| A. Auditoría previa (solo lectura) | PASS |
| B. Informe de impacto y copia de seguridad verificada (restauración + md5 por tabla) | PASS |
| C. Scripts de reinicio idempotentes y limitados a Bazar, con postverificación | PASS (ensayo local con datos reales restaurados y con el esquema 001→007) |
| C. Ejecución en producción | BLOCKED (por decisión del propietario, hasta la ventana de despliegue) |
| D. Reparación de stock 007 | PASS: 0 filas negativas antes y después; no queda nada que reparar |
| E. Staging separado | PARTIAL: documentado (§9); crear recursos alojados está BLOCKED |
| F. Recreación del administrador | PASS en local (script y pruebas); en producción BLOCKED |
| G. Pruebas locales y CI | ver §10 |
| H. Este informe | PASS |

## 1. Estado inicial

- **Repositorio:**
  - rama `fix/bazar-security-stability`, HEAD f959026, árbol limpio y sincronizado con origin;
  - las correcciones C1–C6 están presentes;
  - las suites siguen en verde (§10); el CI de 094e922 y f959026 estaba en verde.
- **Proyectos Supabase visibles con el token** (organización `rzgobz…`, us-east-1, ACTIVE_HEALTHY):
  - `bazar-menu-core` (fqlmqdahkximswkknddd);
  - `bazar-menu-servicios` (bsguhtreavrciurjkhpp).
  - Ninguna otra aplicación comparte estos proyectos: todas las tablas de `public` son de Bazar y no hay buckets.
- **Producción, núcleo:**
  - esquema original; las migraciones 001–007 **no** están aplicadas;
  - 8 tablas en `public`, todas con RLS;
  - 11 funciones en `public`;
  - Edge `bazar-merchant` v2 ACTIVA con `verify_jwt=false`. Es la versión antigua, que autoconfirma las cuentas.
- **D1 (10 bases):** cada una tiene 1 fila en `schema_migrations` y 0 filas de datos.

## 2. Inventario de datos (producción, 2026-12-02, solo lectura)

**Núcleo:**

| Objeto | Filas | Observación |
|---|---|---|
| auth.users | 1 | 62ba7795-…-920fa35bda79 (propietario), `profiles.role = ADMIN` |
| auth.identities | 1 | |
| auth.sessions | 7 | |
| auth.refresh_tokens | 7 | |
| auth.mfa_amr_claims | 7 | |
| auth.audit_log_entries / flow_state / one_time_tokens / mfa_factors | 0 | |
| public.profiles | 1 | |
| public.bazar_businesses | 1 | `studio-lexair`; BAZ 759062.00, BAZR 73912.30 |
| public.bazar_products | 1 | stock 88; 0 con stock negativo |
| public.bazar_store_categories | 2 | |
| public.bazar_orders | 0 | |
| public.bazar_credit_ledger | 18 | 1 solicitud de recarga pendiente (3050 BAZR) |
| public.bazar_wallet_exchanges | 2 | |
| public.bazar_agent_settings | 0 | |
| storage.buckets / storage.objects | 0 / 0 | |
| vault.secrets | 0 | |

**Servicios:**

| Tabla | Filas |
|---|---|
| bazar_onboarding_events | 1 (vinculado al propietario) |
| bazar_support_tickets | 0 |
| bazar_support_messages | 0 |
| bazar_knowledge_articles | 0 |
| bazar_infrastructure_events | 1 (metadatos de aprovisionamiento) |

Servicios no tiene usuarios de auth ni buckets.

- **D1:** todas las tablas de datos de las 10 bases (`agent_sessions`, `daily_counts`, `archive_records`, `directory_entries`, `export_jobs`, `import_jobs`, `notification_jobs`, `operational_events`, `search_documents`, `webhook_receipts`) tienen 0 filas.
- **Otras aplicaciones:** no se encontró ninguna. El proyecto antiguo `ywrspyrplgwxkwdboaiz` no es accesible con el token y no se ha tocado.

## 3. Impacto del borrado

Ensayado sobre la restauración de la copia real; el diff por tabla está en §5.3.

| Se elimina | Núcleo | Servicios |
|---|---|---|
| Usuarios de Bazar (incluida la cuenta administradora actual) | 1 | — |
| Identidades / sesiones / refresh tokens / reclamaciones MFA | 1 / 7 / 7 / 7 | — |
| Perfiles | 1 | — |
| Negocios | 1 | — |
| Productos / categorías | 1 / 2 | — |
| Pedidos | 0 | — |
| Movimientos de ledger (saldos, bonos, consumos, conversiones, recarga pendiente) | 18 | — |
| Intercambios de billetera | 2 | — |
| Saldos BAZ/BAZR | desaparecen con el negocio | — |
| Eventos de alta | — | 1 |
| Tickets / mensajes de soporte | — | 0 / 0 |
| Objetos de almacenamiento | 0 | 0 |
| D1 | nada que borrar | — |

**No se elimina nada de otras aplicaciones.** El ensayo en CI lo comprueba con una fila de otra app y un usuario auth sin vínculo a Bazar (RST-02).

**Irreversible salvo restauración desde la copia (§4).** La solicitud de recarga pendiente de 3050 BAZR se pierde. Si correspondía a un pago real, el propietario debe resolverla antes de la ventana.

## 4. Copia de seguridad y verificación: PASS

**Método:**
- `pg_dump -Fc -Z9 --no-subscriptions` de cada proyecto, por el session pooler (`aws-2-us-east-1.pooler.supabase.com:5432`, usuario `postgres.<ref>`);
- incluye esquema, datos y privilegios de `public`, `auth`, `storage`, etc.;
- solo lectura sobre producción.

| Archivo | Bytes | sha256 |
|---|---|---|
| `bazar-core-fqlmqdahkximswkknddd-20261202T174121Z.dump` | 840498 | `c422acb92863849f930f67a50ea19d016a183bbb732a775fc0fd664ae9142ace` |
| `bazar-services-bsguhtreavrciurjkhpp-20261202T174121Z.dump` | 399277 | `cd959737e1661402f8422e936a81c4e34a7f63b18f934e1e7f15dbf2db02e951` |

**Ubicación:** `/home/user/credentials/backups/`.
- Directorio 700, archivos 600, junto con `MANIFEST.json` (sha256, método, verificación y comando de restauración; sin datos personales).
- Fuera del repositorio; nunca público.

**Verificación:**
- Restaurada en bases desechables locales (`pg_restore --no-subscriptions`, **con** privilegios).
- Recuento y md5 por tabla idénticos a producción en **45 tablas de núcleo y 42 de servicios** (`public`, `auth`, `storage`).
- RLS, ACL de tablas, expresiones de políticas, cuerpos de funciones, SECURITY y search_path: idénticos. La única diferencia es el orden de los elementos en arrays de roles y ACL, que es equivalente.
- Los 8 errores esperados de `pg_restore` por base vienen de la extensión `supabase_vault`, que no existe en local. Es inocuo: `vault.secrets` tiene 0 filas.
- Las bases locales restauradas, que contenían datos personales reales, **se borraron** al terminar el ensayo.

**Comando de restauración:** `pg_restore --no-subscriptions -d <DESTINO> <archivo>`. Nunca usar `--no-privileges` (REC-03 lo detecta).

> La copia es una foto del 2026-12-02 17:41Z. **En la ventana hay que hacer una copia nueva** justo antes del borrado (§5.4, paso 2).

## 5. Procedimiento de reinicio

### 5.1 Archivos (`infra/bazar/reset/`)

| Archivo | Función |
|---|---|
| `bazar-reset-core.sql` | Reinicio del núcleo (destructivo). Detalle abajo. |
| `bazar-reset-services.sql` | Reinicio de servicios: borra eventos de alta, tickets y mensajes. Conserva `bazar_knowledge_articles` y `bazar_infrastructure_events`. Mismas garantías que el de núcleo. |
| `bazar-reset-verify.sql` | Postverificación de **solo lectura** (transacción read-only). Detalle abajo. |
| `structure-fingerprint.sql` | Huella `fp_structure` y `fp_config` (lo que cubre cada una, abajo). |
| `bazar-grant-admin.sql` | Concesión auditada del rol ADMIN (§8). |
| `rehearsal-role.sql` | **Solo local.** Crea `bazar_reset_rehearsal` con los mismos poderes que el rol `postgres` de Supabase leídos de producción: NOSUPERUSER, BYPASSRLS, privilegios de dueño y `pg_read_all_data`. Así el ensayo no depende de un superusuario. |

**`bazar-reset-core.sql`:**
- Usuarios de Bazar = usuarios de auth con perfil o dueños de un negocio.
- Borra esos `auth.users` y la cascada FK elimina perfiles, negocios y todo lo que cuelga del negocio.
- Borra las filas de auth sin FK: `refresh_tokens.user_id` (varchar), `flow_state` y el actor en `audit_log_entries`.
- Borra los historiales sin FK en cascada: aceptaciones legales, bonos de bienvenida, intentos de alta, `bazar_data_repairs` y límites de pedido por negocio. El límite global se conserva.
- **Exige el inventario esperado** (`-v expected_bazar_users`, `-v expected_bazar_businesses`). Si no coincide, aborta sin borrar.
- Una sola transacción.
- Aborta si hay objetos de storage de Bazar. Supabase prohíbe el DELETE directo en storage, así que se borrarían con la Storage API.
- Revierte todo si cambia la huella de estructura o de configuración.

**`bazar-reset-verify.sql`:**
- Detecta si está en núcleo o en servicios.
- Comprueba:
  - 0 filas en las tablas de datos de usuario y de auth;
  - límite global presente;
  - RLS activo en todas las tablas `bazar_*` y en `profiles`;
  - funciones clave presentes;
  - huella igual a la esperada (opcional).

**Huellas de `structure-fingerprint.sql`:**
- `fp_structure`: funciones (cuerpo, SECURITY, search_path, ACL, dueño), relaciones (RLS, FORCE, ACL, dueño), columnas, constraints, índices, políticas, triggers, ACL de esquemas y ACL por defecto, en `public`, `auth` y `storage`.
- `fp_config`: filas de las tablas que se conservan:
  - tarifas, contrato de API, registro de grants, versiones legales, marcadores de migración;
  - límites globales, base de conocimiento, eventos de infraestructura;
  - historial de migraciones de `auth` y `storage`.

**Garantías comunes:**
- no hay TRUNCATE, DDL, ALTER, cambios de políticas o grants ni desactivación de RLS;
- no se borra ninguna tabla, función, política ni migración;
- todos los abortos salen con código ≠ 0 (`ON_ERROR_STOP` y `raise`). Ojo: un `\quit` de psql sale con 0, por eso no se usa.

### 5.2 Uso

> **Sustituido (2026-12-02):** el reset ahora exige también `expected_auth_users`, `expected_ledger_rows` y
> `expected_financial_digest`, que imprime `bazar-inventory.sql`; además, la huella es obligatoria en verify. El comando de
> abajo aborta sin borrar nada. Usar el de `docs/BAZAR-FINAL-RECOVERY-RUNBOOK.md` (paso 10).

```bash
# Núcleo: inventario aprobado (1 usuario de Bazar, 1 negocio)
psql "$CORE_DB_URL" --no-psqlrc -v ON_ERROR_STOP=1 -v expected_bazar_users=1 -v expected_bazar_businesses=1 \
     -f infra/bazar/reset/bazar-reset-core.sql
# Servicios: inventario aprobado (1 evento de alta, 0 tickets)
psql "$SERVICES_DB_URL" --no-psqlrc -v ON_ERROR_STOP=1 -v expected_onboarding_events=1 -v expected_support_tickets=0 \
     -f infra/bazar/reset/bazar-reset-services.sql
# Postverificación (solo lectura), con la fp_structure que imprime el reinicio
psql "$CORE_DB_URL" --no-psqlrc -v ON_ERROR_STOP=1 -v expected_fp_structure=<md5> -f infra/bazar/reset/bazar-reset-verify.sql
psql "$SERVICES_DB_URL" --no-psqlrc -v ON_ERROR_STOP=1 -v expected_fp_structure=<md5> -f infra/bazar/reset/bazar-reset-verify.sql
```

Para reejecutar tras un éxito (idempotente), pasar los valores esperados a 0. No hace nada y conserva la huella.

### 5.3 Ensayos ejecutados

**a) Sobre la restauración de la copia real (esquema original), como `bazar_reset_rehearsal`:**

| Prueba | Resultado |
|---|---|
| Sin variables de inventario / inventario incorrecto / script de servicios en núcleo / script de núcleo en servicios / transacción read-only / valor no entero | abortan con rc=3; datos intactos (1 usuario, 1 negocio, 18 ledger, 7 sesiones) — PASS |
| Reinicio de núcleo (1/1) | COMMIT; `fp_structure c0b92f8d…` y `fp_config a55950b2…` sin cambios — PASS |
| Reinicio de servicios (1/0) | COMMIT; `fp_structure 94c5bf24…` sin cambios — PASS |
| Reejecución con 0/0 | COMMIT sin borrar nada — PASS |
| Reejecución con el inventario antiguo (1/1) | aborta — PASS |
| `bazar-reset-verify.sql` con la huella esperada | `BAZAR RESET VERIFY OK` en núcleo y servicios — PASS; con huella falsa → FAIL detectado (rc=3) |

Diff por tabla, antes y después:
- Solo cambiaron `auth.users` 1→0, `identities` 1→0, `sessions` 7→0, `refresh_tokens` 7→0, `mfa_amr_claims` 7→0, `profiles` 1→0, `bazar_businesses` 1→0, `bazar_products` 1→0, `bazar_store_categories` 2→0, `bazar_credit_ledger` 18→0, `bazar_wallet_exchanges` 2→0 y `bazar_onboarding_events` 1→0.
- `bazar_infrastructure_events` sigue en 1 y las tablas de migraciones de `auth` y `storage` no cambian.

**b) Ensayo completo de la ventana sobre otra copia de los datos reales:**
- Migraciones 001→007 aplicadas sin errores, también como rol no superusuario.
- `verify-security-invariants.sql` → `BAZAR SECURITY INVARIANTS OK`.
- Conciliación real: BAZ y BAZR con drift 0,00, 0 roturas de cadena, espejo OK.
- Reinicio (1/1, que ahora incluye 2 líneas base y 1 bono de bienvenida) con COMMIT, `fp_structure d96d7882…` sin cambios.
- Verificación OK; invariantes OK.
- Prueba de humo de administrador ficticio (§8): concesión, `is_admin()` = t, alta de negocio, 0 drift — PASS.

**c) CI y harness local, esquema 001→007 con datos ficticios:** RST-01..06 en `scripts/run-sql-security.py` (§10).

### 5.4 Ejecución en producción: BLOCKED

Este es el procedimiento exacto para la ventana autorizada. No se ha ejecutado nada en los proyectos alojados.

1. **Autorización escrita del propietario** para:
   - publicar la SPA y la Edge `bazar-merchant` de esta rama;
   - aplicar 001→007;
   - borrar los datos.

   Antes, resolver la recarga pendiente de 3050 BAZR.
2. **Inventario y copia nuevos**, como en §2 y §4:
   - si el inventario cambió, actualizar los valores esperados solo tras revisar el impacto;
   - hacer `pg_dump -Fc` de los dos proyectos, restaurar en local y comparar recuento y md5 por tabla;
   - actualizar `MANIFEST.json`.

   Sin una copia nueva verificada, **no se continúa**.
3. Aplicar **001→007** en el núcleo (`docs/BAZAR-SECURITY-RECOVERY.md` §7.2). Ejecutar las invariantes, que deben dar OK, y la conciliación, que debe dar 0 drift.
4. Desplegar la **nueva Edge Function** y configurar Auth:
   - activar «Confirm email»;
   - configurar SMTP, Site URL y redirects (§9.3).

   Comprobar con un correo de prueba propio que el alta exige confirmación y no devuelve sesión.
5. Ejecutar `structure-fingerprint.sql` en los dos proyectos y anotar las huellas.
6. Ejecutar `bazar-reset-core.sql` (1/1) y `bazar-reset-services.sql` (1/0) como `postgres` (§5.2).
7. Ejecutar `bazar-reset-verify.sql` con la huella anotada en los dos proyectos, y después `verify-security-invariants.sql` en el núcleo.
8. Revisar Supabase Dashboard → Storage (0 objetos) y Authentication → Users (0).
9. Recrear el administrador (§8). Hacer la prueba de humo con datos ficticios: negocio, producto, pedido de prueba, cancelación y conciliación.
10. Si un paso 6–7 falla antes del COMMIT, la transacción se revierte sola. Para deshacer un reinicio ya confirmado:
    - restaurar la copia del paso 2 en un proyecto o base nuevos;
    - o hacer una restauración selectiva de datos, ensayada antes en local. **NOT TESTED** sobre un proyecto alojado.

## 6. Tablas y objetos afectados

**Núcleo, filas borradas:**
- `auth.users` y, en cascada: `identities`, `sessions`, `mfa_amr_claims`, `mfa_factors`, `one_time_tokens`, `webauthn_*`, `oauth_*` del usuario;
- `auth.refresh_tokens`, `flow_state` y `audit_log_entries` del usuario (borrado explícito);
- `public.profiles`, `bazar_businesses`, `bazar_products`, `bazar_store_categories`, `bazar_orders`, `bazar_order_events`, `bazar_credit_ledger`, `bazar_wallet_exchanges`, `bazar_wallet_operations`, `bazar_wallet_baselines`, `bazar_agent_settings`, `bazar_view_windows`, `bazar_provisioning_requests` (cascada FK);
- `bazar_terms_acceptances`, `bazar_welcome_grants`, `bazar_signup_attempts`, `bazar_data_repairs` (DELETE explícito, solo si la tabla existe);
- `bazar_order_limits` con `scope <> 'global'`.

**Servicios, filas borradas:** `bazar_onboarding_events`, `bazar_support_tickets`, `bazar_support_messages`.

**Objetos (DDL):** ninguno.

## 7. Elementos conservados

- Todo el esquema, verificado con la huella antes y después en la misma transacción.
- Las migraciones (`infra/bazar/migrations`) y las RPC; funciones con SECURITY y search_path.
- Triggers y RLS.
- Roles y privilegios: grant snapshot idéntico (RST-03).
- La configuración de seguridad y el contrato de API (`bazar_api_contract`).
- Tarifas (`bazar_action_costs`), registro de grants, versiones legales, marcadores de migración y límites globales de pedidos y visitas.
- Configuración de Auth.
- `bazar_knowledge_articles` y `bazar_infrastructure_events`. Esta última son metadatos (ids de D1, autoridad de billetera, refs de proyectos), sin datos personales.
- Las bases D1 vacías con su `schema_migrations`.
- El código, el repositorio, las ramas y el historial.
- Los proyectos Supabase.

## 8. Recreación del administrador

**Modelo:**
- El rol de administrador es **solo** `public.profiles.role = 'ADMIN'`, leído por `is_admin()` con `auth.uid()`.
- Tras 001→007 no queda ningún literal de correo en las funciones de Bazar: 0 coincidencias, y `bazar_consume_baz` desaparece (C2).
- Ningún rol de API puede escribir `profiles`:
  - anon y authenticated solo pueden hacer SELECT de su propia fila;
  - el intento de autoasignarse ADMIN da `permission denied` (RST-05).
- Ni la Edge ni las migraciones crean perfiles, así que **sin el paso del operador no existe ningún administrador**.

**Procedimiento:**
1. El futuro administrador se registra con el alta normal de la app (nueva Edge, confirmación obligatoria) y confirma su correo. Ninguna contraseña pasa por el operador ni se escribe en archivos.
2. El operador copia el `id` de Authentication → Users y ejecuta:

   ```bash
   psql "$CORE_DB_URL" --no-psqlrc -v ON_ERROR_STOP=1 -v admin_user_id=<uuid> -v admin_email=<correo> \
        -v expected_existing_admins=0 -f infra/bazar/reset/bazar-grant-admin.sql
   ```

   El script se niega si:
   - el usuario no existe;
   - el correo no coincide (es un control cruzado del operador y no da privilegios);
   - el correo no está verificado;
   - la cuenta está baneada, borrada, es anónima o es SSO;
   - hay un número de administradores distinto del esperado, lo que evita añadir uno en silencio o duplicarlo.

   Imprime una línea `AUDIT` (cuándo, rol de BD, sesión, cliente, cuenta).
3. Guardar la línea `AUDIT` en la bitácora de operaciones.
4. Después, el administrador crea su negocio desde la app.

   > **Regla existente de 003, no es una decisión nueva.** Si el rol ADMIN se concede **antes** de crear el negocio, el alta aplica el saldo inicial administrativo por rol. En el ensayo fue 750000 BAZ / 75000 BAZR. Si se concede después, aplica el bono normal (7000 BAZ / 700 BAZR). El propietario decide el orden.

**Recuperar el acceso de administrador más adelante:**
- La misma vía: registrar o usar otra cuenta verificada y ejecutar el script con `expected_existing_admins` igual al recuento actual.
- Revocar: `update public.profiles set role='CLIENT' where id=…`, por SQL de operador.
- No existe ninguna puerta trasera por correo.

**Estado:**
- PASS en local: RST-05 y la prueba de humo sobre la copia real migrada.
- BLOCKED en producción hasta la ventana.

## 9. Staging

**Estado:** PARTIAL. Esta sección es la documentación. La creación está BLOCKED porque exige autorización y credenciales, y puede tener coste.

### 9.1 Estructura

- Proyectos Supabase **nuevos e independientes** para staging: núcleo y servicios.
  - Alternativa sin coste adicional: un único proyecto con los dos esquemas. Los nombres de tabla no chocan, y `BAZAR_SERVICES_URL` apuntaría al mismo proyecto.
  - Antes de crear nada, comprobar el cupo de proyectos del plan gratuito, porque la organización ya tiene 2. No crear nada de pago sin aprobación.
- **No reutilizar** credenciales, claves, usuarios, bases, buckets, secretos ni bases D1 de producción.
- Frontend de staging en una vista previa de Cloudflare Pages (`https://<rama>.bazarmenu.pages.dev`). Ese origen ya está admitido por `PREVIEW_ORIGIN_RE` en la Edge, así que no hace falta cambiar el código.

### 9.2 Variables

| Dónde | Variable | Valor en staging |
|---|---|---|
| Edge `bazar-merchant` | `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | del proyecto de staging (las inyecta Supabase) |
| Edge | `BAZAR_SERVICES_URL`, `BAZAR_SERVICES_SERVICE_KEY` | proyecto de servicios de staging, como secreto de la función |
| Edge | `BAZAR_CLIENT_IP_HEADER` | `cf-connecting-ip` (por defecto). Verificar en staging que un `X-Forwarded-For` falsificado no cambia la IP limitada. |
| SPA (build) | `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` | URL y clave publicable de staging. Nunca una `service_role` en `VITE_*`. |
| SPA | `VITE_BAZAR_PRIMARY_URL`, `VITE_BAZAR_OFFICIAL` | URL de la vista previa de staging |
| Worker (`wrangler`) | `CORE_URL`, `SERVICES_URL`, bindings D1 | proyectos de staging; bases D1 propias o ninguna |

### 9.3 Auth

- «Confirm email» activado.
- Inicio de sesión anónimo desactivado.
- Site URL y lista de redirects limitadas al origen de staging.
- SMTP: el proveedor por defecto de Supabase tiene límites estrictos. Para pruebas reales, usar un SMTP propio o direcciones de un dominio controlado. Verificar las condiciones actuales en el panel.
- Plantillas de correo revisadas.

### 9.4 Despliegue y verificación

1. Esquema del núcleo: `infra/bazar/core-schema.sql` y después las migraciones 001→007 en orden. Es la misma secuencia que el CI. No usar los `supabase/migration_bazar_v*.sql` antiguos.
2. Servicios: `infra/bazar/services-schema.sql`.
3. Ejecutar `verify-security-invariants.sql`, que debe dar OK.
4. Edge: `supabase functions deploy bazar-merchant --project-ref <staging>`, con la configuración de `docs/BAZAR-SECURITY-RECOVERY.md` §7.1.
5. Datos solo ficticios. Administrador de staging creado con §8.
6. Prueba de restauración: `pg_dump -Fc` de staging → restauración local → invariantes (REC-03).

Mientras tanto, las pruebas siguen sobre PostgreSQL local desechable (este informe) y el CI.

## 10. Resultados de pruebas

Locales, sobre el árbol de 41d368a, y CI para el commit 41d368a (los runs de CI se lanzaron a mano con `workflow_dispatch`; `publish` no se ha lanzado):

| Prueba | Estado | Evidencia |
|---|---|---|
| TypeScript (`tsc --noEmit`) | PASS | sin errores |
| ESLint | PASS | sin errores |
| Vitest | PASS | 31 archivos / 226 pruebas |
| Build (`build`, `build:bazar`) + inventario del frontend | PASS | 26 archivos, solo Bazar |
| npm audit (high) | PASS | 0 vulnerabilidades |
| Suite SQL de recuperación (RLS, privacidad, RPC, registro, pedidos, stock, cancelación y reposición, billeteras, conciliación, operaciones BAZ, idempotencia, concurrencia, migraciones, REC-01..03) | PASS | `RECOVERY SQL SUITE COMPLETE`, 90 líneas PASS |
| Suite baseline (controles negativos NEG-01/02) | PASS | |
| Invariantes de seguridad | PASS | también sobre la copia real migrada y reiniciada |
| **RST-01** guardas del reinicio (sin inventario, inventario obsoleto, proyecto equivocado) | PASS | rc ≠ 0; nada borrado |
| **RST-02** borrado limitado a Bazar (17 tablas a 0) y datos de otra app y usuario auth ajeno intactos | PASS | |
| **RST-03** estructura, grants, configuración e invariantes idénticos; la verificación detecta usuarios auth sobrantes | PASS | |
| **RST-04** idempotencia | PASS | |
| **RST-05** recreación de administrador (verificación, control cruzado, guarda de recuento, AUDIT, sin autopromoción) | PASS | |
| **RST-06** escenario posreinicio. Ver nota 1. | PASS | |
| Mutantes del reinicio R1–R6. Ver nota 2. | PASS | 6/6 detectados |
| Ensayo con la copia real (§5.3 a y b) | PASS | |
| Reinicio en producción | BLOCKED | decisión del propietario |
| CI · auditoría de seguridad (push), PostgreSQL 17 | PASS | run 46935667069: baseline (NEG-01/02) + recovery con **RST-01..06** y `RECOVERY SQL SUITE COMPLETE` |
| CI · E2E (GoTrue + PostgREST + Edge Function local + navegador) | PASS | run 46936024696: E2E-01..07 y E2E-08 (0/4 billeteras con drift); Chromium y Firefox en `bazarmenu.pages.dev` y `bazarmenu.ddns.net` |
| CI · pruebas completas | PASS | run 46936029767: TypeScript, Vitest 31/226, build Bazar |
| CI · calidad, dependencias y secretos | PASS | run 46936035478: gitleaks sobre todo el historial «no leaks found», npm audit 0 |
| Mutantes N1–N7 de la fase anterior | NOT TESTED en esta fase | PASS en 094e922; esta fase no cambia el código que vigilan |
| Alta real con confirmación de correo en Supabase alojado y cabecera de IP de cliente | BLOCKED | requiere la ventana o staging |

**Notas:**
1. Escenario de RST-06:
   - alta de administrador y negocio;
   - producto;
   - pedido anónimo (stock 5→3);
   - cobro BAZ de 10 + 50; el reintento cobra una sola vez;
   - la cancelación repone el stock (→5);
   - conciliación con 0 drift y 0 roturas.
2. Los seis mutantes detectados:
   - R1: borra datos de otra app;
   - R2: desactiva RLS, y el propio script revierte por la huella;
   - R3: omite un historial;
   - R4: admin sin verificar;
   - R5: sin guarda de inventario;
   - R6: borra todos los usuarios auth.

## 11. Riesgos residuales

1. **Edge v2 en producción con autoconfirmación** (`verify_jwt=false`, crea cuentas confirmadas sin verificar el correo). Sigue activa hasta la ventana. Por eso el borrado está BLOCKED: borrar antes dejaría libre el correo del propietario.
2. **Excepciones por correo en las RPC de producción.**
   - `bazar_consume_baz` y `bazar_request_recharge` aceptan `v_email = '<correo del propietario>'` como alternativa a ser dueño o administrador. Quien tenga ese correo en su JWT puede actuar sobre **cualquier** negocio.
   - Combinado con el riesgo 1 es grave: hoy solo lo frena que el correo ya está registrado.
   - Desaparecen al aplicar 001→007 (0 literales de correo tras las migraciones).
3. La copia es de 2026-12-02 17:41Z y está **solo** en el espacio de trabajo. Contiene datos personales. Recomendación: descargarla cifrada a un almacenamiento propio y borrarla del espacio de trabajo después de la ventana.
4. Los registros de plataforma de Supabase (logs de API y Auth) y de Cloudflare conservan durante su retención correos o IP del propietario. No se pueden borrar por SQL.
5. Si en la ventana hay objetos de storage, deben borrarse antes con la Storage API. El script aborta por diseño.
6. Fidelidad del ensayo:
   - el rol no superusuario local reproduce los privilegios y membresías leídos de producción;
   - las extensiones alojadas (vault) y GoTrue real no se ejecutan en local;
   - la restauración selectiva sobre un proyecto vivo es NOT TESTED.
7. La confirmación de correo, el SMTP y la cabecera `cf-connecting-ip` no están verificados en Supabase alojado (BLOCKED).
8. Tras el reinicio, el bono de bienvenida vuelve a estar disponible para cuentas nuevas: los registros de `bazar_welcome_grants` se borran. Es lo esperado, porque los ids son nuevos.

## 12. Pasos pendientes

| Paso | Estado |
|---|---|
| Autorización de la ventana: SPA, Edge, 001→007 y borrado | BLOCKED (propietario) |
| Resolver la recarga pendiente de 3050 BAZR | pendiente (propietario) |
| Ejecutar §5.4 pasos 2–9 | BLOCKED |
| Crear staging (§9) | BLOCKED (autorización, credenciales, posible coste) |
| Revisar y fusionar el PR #1 | pendiente; no lo hace el agente |
| C2, C5 y L-08 de la fase anterior | siguen PARTIAL (dependen de staging o del despliegue) |

## 13. Recomendaciones

1. Hacer el despliegue y el reinicio **en una sola ventana**, en el orden de §5.4: copia nueva → 001→007 → nueva Edge con confirmación de correo → reinicio → verificación → administrador.
2. No borrar la cuenta del propietario mientras la Edge v2 siga activa.
3. Conceder ADMIN solo con `bazar-grant-admin.sql` y guardar la línea AUDIT. Revisar `select id, role from profiles where role='ADMIN'` tras cada cambio de personal.
4. Tras la ventana:
   - descargar la copia a un almacenamiento cifrado propio y borrarla del espacio de trabajo;
   - rotar la `service_role` y el token de la Management API si se usaron fuera del panel.
5. Montar staging antes de abrir el registro público, para verificar la confirmación de correo y la cabecera de IP con Supabase real.
6. Volver a ejecutar `bazar-reset-verify.sql` e invariantes después de cualquier operación manual de datos.
