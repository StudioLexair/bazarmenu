# BAZAR MENU — Runbook definitivo de la ventana de recuperación

> **Estado: PREPARADO, NO EJECUTADO.** Este documento no autoriza nada. La ventana necesita una **autorización explícita
> y separada del propietario** (fecha, hora, operador y alcance), además de completar `docs/BAZAR-PREWINDOW-CHECKLIST.md`.
> Ante cualquier condición de `docs/BAZAR-STOP-CONDITIONS.md`: **parar, mantener el mantenimiento, documentar y no
> restaurar nunca la Edge antigua.**

Rama `fix/bazar-security-stability` (PR #1, borrador, sin fusionar). Evidencia local:
`docs/evidence/BAZAR-PREWINDOW-LOCAL-EVIDENCE.md`. Auditoría previa: `docs/BAZAR-RESET-AND-VALIDATION-REPORT.md` y
`docs/BAZAR-RESET-WINDOW-SECURITY-AUDIT.md` (documento local de la fase anterior, **no versionado**; este runbook no
depende de él).

## 0. Decisiones del propietario que aplica este runbook

| Tema | Decisión | Dónde se ejecuta |
|---|---|---|
| Recarga pendiente de 3050 BAZR | **CANCELAR** (rechazo administrativo auditado) | Paso 9b |
| SMTP | **CONFIGURAR** (Gmail, `smtp.gmail.com:587`, contraseña de aplicación) | Paso 13b |
| Página de mantenimiento | **PUBLICAR** en los dos proyectos Pages durante la ventana | Paso 2 |
| Recuperación del ADMIN | **INVITACIÓN** desde Supabase Auth | Pasos 14–15 |
| Staging | No se crea | — |
| PR #1 | Sigue en borrador; no se fusiona en esta fase | Ver §6, decisión pendiente P-01 |

## 1. Desviaciones justificadas respecto al orden del encargo

| Id | Orden del encargo | Orden de este runbook | Motivo verificado |
|---|---|---|---|
| D-01 | 1. Resolver la recarga | 1. Identificar y registrar la decisión (solo lectura); **9b. Cancelar** después de 001→007 y antes del reset | Producción **no tiene** ninguna función para rechazar recargas. El único mecanismo es `bazar_admin_reject_recharge`, que crea la migración 002. Editar el libro mayor a mano sería inventar un mecanismo, así que está prohibido. El script se niega a ejecutarse antes de 002 (ensayo W-03). |
| D-02 | 16. Configurar SMTP, después del ADMIN | **13b. SMTP antes de invitar** (con el alta aún cerrada) | Sin SMTP propio, Supabase solo envía a miembros del equipo de la organización, con un límite de unos 2 correos/hora. La invitación del paso 14 fallaría si `<OWNER_EMAIL>` no es miembro. Configurar el SMTP **no** reabre el alta. |
| D-03 | 13. SPA nueva | **13. SPA nueva como _preview_** (`canonical-review`); **19. Promoción a producción**, que sustituye al mantenimiento | Publicar la SPA en producción en el paso 13 quitaría el mantenimiento antes de las pruebas, y el paso 19 exige quitarlo solo al final. |
| D-04 | 7. Inventarios | 7 y **9c. Exportación de evidencia** (segunda copia, después de la cancelación y antes del reset) | El reset borra la solicitud cancelada y su operación auditada. La copia del paso 6 es anterior a la cancelación. |

## 2. Preparación del terminal del operador

- **Herramientas:** `psql` 17, Supabase CLI, Node 22 y `wrangler@4.86.0` (vía `npx`), además de `sha256sum`, `jq` y `curl`.
- **Repositorio:** clon limpio de la rama en el commit aprobado. Comprobar con `git status` (vacío) y `git rev-parse HEAD`, y anotar el resultado en el registro (§7).
- **Credenciales:** solo en variables de entorno de la sesión, nunca en archivos del repo ni en el historial. Usar `set +o history` o anteponer un espacio a los comandos con secretos.
  - `CORE_DB_URL` y `SERVICES_DB_URL` usan el *session pooler* `aws-2-us-east-1.pooler.supabase.com:5432`, con usuario `postgres.<ref>`. `PGOPTIONS` se ignora en el pooler; los scripts fijan sus propios `lock_timeout`.
  - `SUPABASE_ACCESS_TOKEN` es el token de la Management API.
  - Cloudflare: `CLOUDFLARE_API_TOKEN` y `CLOUDFLARE_ACCOUNT_ID` de cada cuenta. `bazarmenu` está en la cuenta `46f1f1c0…`; `bazar-menu-oficial` en la cuenta `a7e93af0…`.
- **Lecturas de configuración:** filtrar siempre las claves. `GET config/auth` y `GET postgrest` pueden devolver secretos, como `jwt_secret` o la contraseña SMTP. Usar siempre `jq '{disable_signup, mailer_autoconfirm, site_url, uri_allow_list, smtp_host, smtp_port, smtp_admin_email, smtp_sender_name, rate_limit_email_sent, password_min_length}'`.
- **Registro:** abrir el registro de la ventana (§7) y anotar la hora UTC de cada paso.

## 3. Secuencia

La columna **STOP** remite a `docs/BAZAR-STOP-CONDITIONS.md`. Si una comprobación falla, no se pasa al paso siguiente.

### Fase A — Congelar (pasos 1–5)

**Paso 1. Recarga: identificar y registrar la decisión (solo lectura).**

```
psql "$CORE_DB_URL" --no-psqlrc -v ON_ERROR_STOP=1 -f infra/bazar/reset/bazar-inventory.sql
```

- **Debe cumplirse:**
  - `schema migrated 001→007 f`;
  - `pending recharges 1`;
  - recuentos iguales a los aprobados: usuarios 1, cuentas auth 1, negocios 1 y asientos 18, salvo que el propietario haya aprobado cambios.
- El bloque **OPERATOR TERMINAL ONLY** (monedero, importe, referencia, antigüedad) se queda en el terminal. En el registro solo se anota «1 solicitud pendiente, decisión CANCELAR (D-01)».
- **STOP:** S-01 si la solicitud no es la conocida o hay más de una; S-10 si hay diferencias.

**Paso 2. Mantenimiento ON en los dos proyectos Pages.**

Subida directa desde un directorio temporal **fuera del repo**, para que wrangler no encuentre `functions/` ni ningún `wrangler.jsonc` con bindings:

```
tmp=$(mktemp -d); cp -R infra/maintenance/bazarmenu/. "$tmp"; cd "$tmp"
CLOUDFLARE_ACCOUNT_ID=46f1f1c09abc3ea9814aa53265eac007 npx --yes wrangler@4.86.0 pages deploy . --project-name bazarmenu --branch main --commit-dirty=true
cd - && rm -rf "$tmp"
# repetir con infra/maintenance/bazar-menu-oficial, --project-name bazar-menu-oficial y la cuenta a7e93af0db87714fb10d144fe12eda57
```

- **Alternativa equivalente:** Dashboard → Workers & Pages → proyecto → *Create deployment* → subir la carpeta.
- **Antes de subir:**
  - ejecutar `python3 scripts/check-maintenance-artifacts.py --self-test` (debe dar PASS);
  - confirmar que la rama de producción de cada proyecto es `main`: `wrangler pages project list` / `deployment list`.
- **Comprobar en los 3 hosts** (`bazarmenu.pages.dev`, `bazarmenu.ddns.net`, `bazar-menu-oficial.pages.dev`):
  - `/`, `/panel`, `/tienda/x` y `/api/health` devuelven HTML de mantenimiento con `cache-control: no-store`, `x-robots-tag: noindex` y la CSP `default-src 'none'`.
  - `/api/health` **no** responde JSON: sin Functions, la API proxy desaparece.
  - `curl -sI` y `curl -s | grep -c "Estamos en mantenimiento"` = 1.
  - `bazarmenu.ddns.net` es un CNAME de No-IP hacia `bazarmenu.pages.dev` y no está en una zona de Cloudflare. Comprobar que sirve lo mismo y que no hay caché intermedia.
- **Nota:** Pages no permite servir un 503 sin Functions. La página responde **200**, documentado y aceptado.
- **STOP:** si algún host sigue sirviendo la SPA antigua, no se avanza.

**Paso 3. Cerrar el alta en Auth.**

- **Núcleo:** Management API `PATCH /v1/projects/<core>/config/auth {"disable_signup": true}`, o Dashboard → Authentication → *Allow new users to sign up* = off.
- **Servicios:** ya está en `true`; confirmarlo.
- **Comprobar:**
  - `GET config/auth | jq .disable_signup` = `true` en los dos proyectos;
  - `POST /auth/v1/signup` con un correo `@test.invalid` → `422 signup_disabled` (I-01 lo ensayó en local).
- **Ojo:** esto **no** frena la Edge antigua, que usa `admin.createUser` (ensayo I-02). Por eso el paso 4 va seguido.

**Paso 4. Eliminar la Edge antigua y esperar ≥ 7 minutos.**

```
supabase functions delete bazar-merchant --project-ref <core>
```

También vale `DELETE /v1/projects/<core>/functions/bazar-merchant`.

- Anotar la hora. Esperar **≥ 7 min**: las invocaciones en curso pueden durar hasta el límite del worker.
- **Antes de borrar:** el eszip forense ya debe estar guardado en `credentials/backups` (checklist).
- **No desplegar todavía la Edge nueva.**

**Paso 5. Confirmar el 404 del endpoint antiguo.**

- `GET /v1/projects/<core>/functions` → sin `bazar-merchant`.
- `curl -s -o /dev/null -w '%{http_code}' -X POST https://<core>.supabase.co/functions/v1/bazar-merchant` → `404`. Repetirlo 3 veces separadas un minuto.
- **STOP:** si devuelve algo distinto de 404, la Edge antigua sigue viva. No avanzar y **nunca** volver a desplegarla.

### Fase B — Copia, migración y reinicio (pasos 6–11)

**Paso 6. Copia nueva de los dos proyectos.**

```
pg_dump "$CORE_DB_URL" -Fc -Z9 --no-subscriptions -f /home/user/credentials/backups/bazar-core-<ref>-<UTC>.dump
pg_dump "$SERVICES_DB_URL" -Fc -Z9 --no-subscriptions -f /home/user/credentials/backups/bazar-services-<ref>-<UTC>.dump
chmod 600 /home/user/credentials/backups/*.dump
```

**Paso 7. SHA-256, restauración de prueba e inventarios.**

- `sha256sum *.dump` → `MANIFEST.json`, sin datos personales.
- `pg_restore --no-subscriptions` en un PostgreSQL 17 local desechable, **con** privilegios. Nunca usar `--no-privileges`.
- `bazar-inventory.sql` sobre la restauración y sobre producción: recuentos, huella y `financial_digest` **iguales**.
- Huella del núcleo: `c0b92f8dea22d4e6515327aaf072a27f` (esquema original). Servicios: `94c5bf24726b130b1649a418dfb1b374`.
- Borrar la base restaurada.
- **STOP:** S-02 si la copia no restaura o los recuentos difieren; S-03 si la huella no coincide.

**Paso 8. Migraciones 001→007, en orden y una sesión por archivo.**

```
for m in infra/bazar/migrations/2026120{1..7}_*.sql; do
  psql "$CORE_DB_URL" --no-psqlrc -v ON_ERROR_STOP=1 -c "set lock_timeout='15s'" -f "$m" || { echo "STOP en $m"; break; }
done
```

- Cada archivo es una sola transacción (`begin`/`commit`). Si una falla, el estado queda en la migración anterior, que es coherente.
- **STOP:** S-04. Mantener el mantenimiento y no reintentar sin analizar el error.

**Paso 9. Invariantes y huellas.**

- `psql "$CORE_DB_URL" --no-psqlrc -v ON_ERROR_STOP=1 -f infra/bazar/verify-security-invariants.sql` → `BAZAR SECURITY INVARIANTS OK`.
- `structure-fingerprint.sql` → `d96d7882562fd0805f68fb4dbfd7ac87`.
- `bazar-inventory.sql` → `schema migrated 001→007 t`, `pending recharges 1`, `reconciliation issues 0`.
- **STOP:** S-03 o S-10.

**Paso 9b. Cancelar la recarga (decisión del propietario).**

Los valores salen del bloque OPERATOR TERMINAL ONLY. `admin_user_id` es el ADMIN **actual**, la cuenta que va a borrarse en el paso 10:

```
psql "$CORE_DB_URL" --no-psqlrc -v ON_ERROR_STOP=1 \
  -v admin_user_id=<uuid ADMIN actual> -v expected_pending_recharges=1 \
  -v request_wallet=bazr -v request_amount=<importe> -v request_reference=<referencia> \
  -v operation_id=<uuid nuevo, anotarlo> \
  -v reason='Cancelada por decisión del propietario (ventana de recuperación)' \
  -f infra/bazar/reset/bazar-cancel-recharge.sql
```

- **Debe imprimir:**
  - `PASS request rejected` con monederos sin cambios;
  - el mismo número de asientos;
  - 1 operación `rechazo_recarga`;
  - conciliación sin cambios;
  - la línea `AUDIT bazar-cancel-recharge …`.
- La línea AUDIT completa, con ids de solicitud, operación y ADMIN, va **solo** al registro privado del operador en `/home/user/credentials/` (chmod 600). En informes se anota «AUDIT presente, wallet_moves=0». No contiene importe ni monedero.
- Repetirlo con el mismo `operation_id` → `ALREADY DONE` (no-op, W-10).
- Volver a ejecutar `bazar-inventory.sql` → `pending recharges 0`, `reconciliation issues 0`.
- Ensayado en W-05…W-12 y W-21, en RST-07 (CI) y sobre una copia real (evidencia §5).
- **STOP:** S-01 si aborta o si la conciliación cambia.

**Paso 9c. Exportar la evidencia (copia B).**

- Repetir el paso 6 con el sufijo `-postcancel` (núcleo; servicios no cambia), más sha256 y MANIFEST.
- Esta copia conserva la solicitud `rechazado`, la operación auditada y el libro previo al reset.
- Restauración de prueba **rápida**: `pg_restore --list` válido y recuento de `bazar_wallet_operations` igual.

**Paso 10. Reset controlado.**

- Volver a ejecutar `bazar-inventory.sql` en los dos proyectos **inmediatamente antes**. Copiar en el comando las líneas `-v expected_…` que imprime.

```
psql "$CORE_DB_URL" --no-psqlrc -v ON_ERROR_STOP=1 \
  -v expected_bazar_users=1 -v expected_auth_users=1 -v expected_bazar_businesses=1 \
  -v expected_ledger_rows=<n> -v expected_financial_digest=<md5> \
  -f infra/bazar/reset/bazar-reset-core.sql
psql "$SERVICES_DB_URL" --no-psqlrc -v ON_ERROR_STOP=1 \
  -v expected_onboarding_events=<n> -v expected_support_tickets=<n> -f infra/bazar/reset/bazar-reset-services.sql
```

- **El script aborta (rc 3) sin borrar nada si:**
  - el esquema no está migrado;
  - queda alguna recarga pendiente;
  - cambian los asientos o el digest financiero, porque hubo un movimiento entre el inventario y el reset;
  - hay una cuenta inesperada o concurrente;
  - la conciliación tiene incidencias.
- **Concurrencia:** el script bloquea `auth.users`, `profiles`, negocios y libro en `SHARE ROW EXCLUSIVE`. Un alta que llegue durante el reset espera, y el reset solo borra lo inventariado (W-16).
- **Nunca** se borra automáticamente una cuenta inesperada.
- **STOP:** S-05, S-06 o S-10. Anotar el mensaje ABORT.

**Paso 11. Inventarios y huellas tras el reset.**

```
psql "$CORE_DB_URL" --no-psqlrc -v ON_ERROR_STOP=1 -v expected_fp_structure=d96d7882562fd0805f68fb4dbfd7ac87 -f infra/bazar/reset/bazar-reset-verify.sql
psql "$SERVICES_DB_URL" --no-psqlrc -v ON_ERROR_STOP=1 -v expected_fp_structure=94c5bf24726b130b1649a418dfb1b374 -f infra/bazar/reset/bazar-reset-verify.sql
```

- **Debe imprimir:** `BAZAR RESET VERIFY OK` en los dos. La huella es **obligatoria**: sin ella, o si es distinta, el resultado es FAIL (W-17, RST-03).
- `bazar-inventory.sql` → 0 usuarios, 0 cuentas auth, 0 negocios, 0 asientos.
- Si aparece `auth.users=N`: **STOP S-05** y revisar la cuenta a mano. No se borra sin análisis.

### Fase C — Publicar lo nuevo con el alta cerrada (pasos 12–15)

**Paso 12. Desplegar la Edge nueva.**

```
supabase functions deploy bazar-merchant --no-verify-jwt --project-ref <core>
```

- `--no-verify-jwt` es necesario porque la SPA usa la clave *publishable*, que no es un JWT. La Edge valida el JWT en código con `admin.auth.getUser(jwt)` en cada acción autenticada.
- **Secretos:** los existentes (`BAZAR_SERVICES_URL`, `BAZAR_SERVICES_SERVICE_KEY`). `BAZAR_CLIENT_IP_HEADER` es opcional; por defecto vale `cf-connecting-ip`.
- **Comprobar:**
  - `GET functions` → `verify_jwt=false`, versión nueva;
  - `OPTIONS` desde un origen no permitido → 403;
  - `signup` con el alta cerrada → error genérico, sin crear usuario;
  - `bazar_api_contract()` = 2.

**Paso 13. Desplegar la SPA nueva como *preview* (D-03).**

```
node scripts/deploy-bazar.mjs              # bazarmenu → rama canonical-review
node scripts/deploy-bazar.mjs --secondary  # bazar-menu-oficial → rama canonical-review
```

- Sin `--production`, el despliegue va a la rama `canonical-review`. La URL `https://canonical-review.<proyecto>.pages.dev` es un origen permitido por la Edge.
- **Antes de desplegar:** confirmar que el entorno *Preview* de cada proyecto Pages tiene las mismas variables que *Production* (`CORE_URL`, `CORE_PUBLIC_KEY`, `SERVICES_URL`, `SERVICES_SECRET_KEY` y bindings D1). Si no las tiene, las pruebas de `/api/*` del preview no son válidas (PENDIENTE DE VENTANA).
- **Comprobar:** `BAZAR_VERIFY_URLS=https://canonical-review.bazarmenu.pages.dev,https://canonical-review.bazar-menu-oficial.pages.dev node scripts/verify-bazar-deployment.mjs`, y `BAZAR_QA_URL=https://canonical-review.bazarmenu.pages.dev node tests/e2e/bazar-canonical.mjs`.

**Paso 13b. Configurar el SMTP (D-02), con el alta aún cerrada.**

Seguir `docs/BAZAR-PREWINDOW-CHECKLIST.md` §E. Dashboard → Authentication → Emails → SMTP Settings:

| Campo | Valor |
|---|---|
| Host | `smtp.gmail.com` |
| Puerto | 587 |
| Usuario | `<SMTP_USER>`, la cuenta Gmail del proyecto |
| Contraseña | la contraseña de aplicación, pegada desde el gestor del operador |
| Remitente | `<SMTP_USER>` |
| Nombre | `Bazar Menu` |

- Plantillas en español.
- **URLs de Auth:**
  - Site URL `https://bazarmenu.pages.dev`;
  - Redirect URLs `https://bazarmenu.pages.dev/**`, `https://bazarmenu.ddns.net/**` y `https://bazar-menu-oficial.pages.dev/**`;
  - durante la ventana, también `https://canonical-review.bazarmenu.pages.dev/**`, que se retira al final.
- **Límite:** `rate_limit_email_sent` = 20/h. Gmail personal admite como máximo 500/día y 20 × 24 = 480.
- **Comprobar:**
  - `GET config/auth` filtrado: `smtp_host`, `smtp_port`, `smtp_admin_email` y `smtp_sender_name` correctos;
  - correo de prueba (*Send test email* / *Reset password* a un buzón del equipo) recibido en Bandeja de entrada, no en Spam;
  - cabeceras `spf=pass`, `dkim=pass` (`d=gmail.com`) y `dmarc=pass`.
- **STOP:** S-08.

**Paso 14. Invitar al propietario desde Supabase Auth.**

- Dashboard → Authentication → Users → *Invite user* → `<OWNER_EMAIL>`. Es un endpoint de administración que el alta cerrada no bloquea (I-03).
- El correo lleva un enlace `…/auth/v1/verify?type=invite&redirect_to=<Site URL>`.
- **El propietario, en su dispositivo:**
  1. abre el enlace y entra con sesión (I-06);
  2. va a `/registro`, donde aparece «Sesión activa como …», y pulsa **Crear mi negocio**;
  3. en el panel → *Cambiar contraseña*, fija una contraseña de 8 caracteres o más (I-07).

  El operador **nunca** conoce la contraseña.
- **Rescate:** si se pierde la sesión antes de fijar la contraseña, Dashboard → Users → *Send password recovery*. Funciona con el alta cerrada y da una sesión `type=recovery` (I-13); después se repite el punto 3.
- **Comprobar** (SQL de solo lectura, sin imprimir el correo): `select count(*), bool_and(invited_at is not null), bool_and(email_confirmed_at >= invited_at) from auth.users` → `1 | t | t`.
- **STOP:** S-07.

**Paso 15. Conceder ADMIN con el script auditado.**

```
psql "$CORE_DB_URL" --no-psqlrc -v ON_ERROR_STOP=1 -v admin_user_id=<uuid> -v admin_email=<OWNER_EMAIL> \
  -v admin_origin=invite -v expected_auth_users=1 -v expected_existing_admins=0 \
  -f infra/bazar/reset/bazar-grant-admin.sql
```

- **El script aborta si:**
  - el correo no está verificado;
  - la cuenta no tiene `invited_at` o se confirmó antes de la invitación;
  - la cuenta tiene más de 240 minutos;
  - el uid y el correo no coinciden;
  - hay más cuentas de las esperadas;
  - ya existe un ADMIN.
- Ensayado con filas reales de GoTrue (I-04, I-08, I-09) y en CI (RST-05).
- **Comprobar:** `BAZAR ADMIN GRANTED` y la línea `AUDIT … origin=invite`, que va al registro privado porque contiene el uid. En informes se anota «AUDIT presente, origin=invite». `is_admin()` = true con el JWT del propietario.
- **STOP:** S-07.

### Fase D — Reabrir y verificar (pasos 16–19)

**Paso 16. Ajustes finales de Auth.**

- `mailer_autoconfirm=false`, `password_min_length=8` y `rate_limit_email_sent=20`. SMTP propio activo desde el paso 13b.
- Plantillas revisadas.
- `GET config/auth` filtrado → valores esperados.

**Paso 17. Reabrir el alta.**

- `PATCH config/auth {"disable_signup": false}`, solo en el núcleo; servicios sigue en `true`.
- **Comprobar:**
  - un alta con el correo del ADMIN no cambia su contraseña ni da sesión (I-11);
  - un comerciante de prueba queda **sin confirmar** y recibe el correo de confirmación (I-12, ahora con el proveedor real).

**Paso 18. Pruebas de humo y de seguridad (en el preview y por API).**

- **Equivalente en producción de RST-06:**
  - negocio del ADMIN;
  - producto;
  - pedido `anon`;
  - cancelar y reponer;
  - un cargo BAZ cobrado una sola vez;
  - `bazar_wallet_reconciliation()` con 0 deriva y 0 roturas de cadena.
- **Seguridad en vivo:**
  - `anon` no lee `bazar_businesses` ni perfiles;
  - un comerciante no puede ascenderse a ADMIN ni llamar a RPC de administración;
  - la Edge responde 403 a orígenes no permitidos;
  - el endpoint antiguo da 404;
  - `bazar_api_contract()` = 2.
- Ejecutar `verify-bazar-deployment.mjs` (con `BAZAR_VERIFY_URLS` del preview) y `tests/e2e/bazar-canonical.mjs` en Chromium y Firefox contra el preview.
- **STOP:** S-09 o S-10.

**Paso 19. Quitar el mantenimiento (solo si todo lo anterior es PASS).**

```
node scripts/deploy-bazar.mjs --production --skip-build --secondary
node scripts/deploy-bazar.mjs --production --skip-build
```

Hay que usar el mismo artefacto probado en el preview.

- Repetir `node scripts/verify-bazar-deployment.mjs` (por defecto comprueba los tres hosts de producción) y los e2e en `bazarmenu.pages.dev`, `bazarmenu.ddns.net` y `bazar-menu-oficial.pages.dev`.
- Retirar `canonical-review` de las Redirect URLs de Auth.
- Cerrar el registro de la ventana.

## 4. Lo que no se puede ensayar en local (PENDIENTE DE VENTANA)

- Comportamiento real de Supabase hospedado:
  - eliminar y desplegar Edges;
  - tiempo real de agotamiento de las invocaciones;
  - `disable_signup` en el proyecto;
  - plantillas, límites y entrega SMTP desde Supabase;
  - Site URL y lista de redirects.
- Cabecera de IP de cliente en la Edge hospedada (`cf-connecting-ip`); no está documentada oficialmente.
- Cloudflare Pages:
  - rama de producción;
  - variables del entorno *Preview*;
  - respuesta real de los tres hosts;
  - caché o CNAME de No-IP.
- Entrega real a la bandeja del propietario y resultado SPF/DKIM/DMARC en recepción.
- Flujo de UI de la SPA nueva con la Edge real: el ensayo de invitación probó GoTrue real y los scripts, no el navegador con la Edge.
- Bloqueos de `auth.users` frente a GoTrue hospedado. En local, `postgres` puede bloquear `auth.users`; en producción se comprobó que `postgres` tiene INSERT, UPDATE y DELETE, suficiente para el LOCK, pero el bloqueo real solo se verá en la ventana.

## 5. Ante un STOP

1. Parar. No ejecutar el paso siguiente.
2. **Mantener el mantenimiento.**
3. No restaurar ni volver a desplegar **nunca** la Edge antigua.
4. Anotar en el registro: paso, hora UTC, mensaje exacto (sin datos personales) y estado de cada proyecto.
5. Tratamiento según `docs/BAZAR-STOP-CONDITIONS.md`. Para restaurar datos solo se usan las copias del paso 6 o del paso 9c (`pg_restore`, nunca `--no-privileges`), y eso exige una nueva decisión del propietario.

## 6. Decisiones pendientes del propietario antes de autorizar la ventana

- **P-01: origen del despliegue de la SPA y la Edge nuevas.** `bazar-publish.yml` solo publica desde `main` y el PR #1 está en borrador. Hay dos opciones:
  - autorizar la fusión del PR #1 antes de la ventana;
  - autorizar el despliegue manual desde el commit aprobado de la rama con `scripts/deploy-bazar.mjs`.
- **P-02: confirmar `<OWNER_EMAIL>` como destinatario de la invitación** y que el propietario estará disponible durante la ventana (pasos 14–15).
- **P-03: rotar la contraseña de aplicación de Gmail.** Se transmitió por esta sesión de trabajo. Recomendación: generar una nueva en el paso 13b y revocar la actual.
- **P-04: incluir o no `https://bazar.ddns.net`**, que la Edge permite pero no figura en los proyectos Pages inventariados.

## 7. Registro de la ventana (plantilla)

El registro completo, con líneas AUDIT, uids y horas, es **privado**: se guarda en `/home/user/credentials/` con chmod 600
y nunca en el repo. Al informe solo pasa la columna «Resultado» y evidencias sin ids, saldos ni correos.

```
Ventana: <fecha> | Autorización: <referencia> | Operador: <nombre> | Commit: <sha completo>
Paso | Inicio UTC | Fin UTC | Resultado (PASS/STOP) | Evidencia (sin datos personales)
1    |            |         |                       | pending=1, decisión CANCELAR
...
9b   |            |         |                       | AUDIT bazar-cancel-recharge at=… operation=… request=… acting_admin=… wallet_moves=0
15   |            |         |                       | AUDIT bazar-grant-admin … origin=invite
```
