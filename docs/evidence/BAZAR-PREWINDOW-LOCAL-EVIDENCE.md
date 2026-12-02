# Evidencia local — preparación de la ventana de recuperación

Fecha de ejecución: 2026-12-02 (UTC). Rama `fix/bazar-security-stability`; base `44d0f04` más los cambios de este commit.
Todo se ejecutó en local: PostgreSQL 17 desechable, GoTrue v2.199.0 local y buzón SMTP local. **Nada de esto prueba el
comportamiento hospedado de Supabase ni de Cloudflare.** Lo hospedado queda marcado como PENDIENTE DE VENTANA en
`docs/BAZAR-PREWINDOW-CHECKLIST.md`.

Datos: siempre ficticios (`*@test.invalid`), salvo en el ensayo sobre copia real (§5), que restaura la copia de seguridad
guardada fuera del repo (permisos 600, no versionada) en una base local desechable. Esa base se elimina al terminar y solo se publican recuentos y
resultados, sin ids, saldos ni correos.

## 1. Ensayo de la ventana (W-01…W-21)

- Harness: `scripts/rehearsal/window_rehearsal.py`.
- Esquema: el de producción (restauración `--schema-only` de la copia del 2026-12-02) con datos ficticios.
- Rol: los scripts se ejecutan como `bazar_reset_rehearsal`, sin superusuario y con BYPASSRLS, igual que `postgres` en Supabase.

```
PASS W-01 inventario de solo lectura en S0 (sin saldos/ids/correos en el resumen; detecta esquema no migrado) :: vals={'expected_bazar_users': '2', 'expected_auth_users': '2', 'expected_bazar_businesses': '2', 'expected_ledger_rows': '3', 'expected_financial_digest': '4751ef8b…'}
PASS W-02 reset en S0 (sin migrar) aborta sin borrar :: rc=3 ABORT: schema not migrated (old RPCs present or no API contract). Apply 001→007 and verify
PASS W-03 cancelación en S0 aborta: no existe mecanismo antes de 002 (no se edita el libro mayor) :: rc=3
PASS W-04 migraciones 001→007 con lock_timeout, invariantes OK y huella = d96d7882… (aprobada) :: fp=d96d7882…
PASS W-05 reset con recarga pendiente aborta sin borrar :: rc=3 ABORT: 1 pending recharge request(s). Resolve them with bazar-cancel-recharge.sq
PASS W-06 cancelación con importe que no coincide aborta :: rc=3
PASS W-07 cancelación en nombre de una cuenta no ADMIN aborta :: rc=3
PASS W-08 cancelación con inventario de pendientes incorrecto aborta :: rc=3
PASS W-09 cancelación controlada: rechazada vía RPC existente, 0 movimientos de saldo, mismo nº de asientos, operación auditada + línea AUDIT :: rc=0 audit_line=yes
PASS W-10 repetir la cancelación con el mismo operation_id es no-op :: rc=0
PASS W-11 repetir con otro operation_id aborta (ya no hay pendientes) :: rc=3
PASS W-12 inventario tras cancelar: 0 pendientes, conciliación 0 incidencias ::
PASS W-13 reset sin expected_auth_users / expected_ledger_rows / expected_financial_digest aborta :: 3 variantes rc!=0
PASS W-14 movimiento de saldo entre inventario y reset → digest distinto → aborta sin borrar :: charge_rc=0 rc=3
PASS W-15 cuenta inesperada (alta antes del bloqueo) → aborta, nada borrado, la cuenta no se elimina automáticamente :: rc=3
PASS W-16 alta concurrente DURANTE el reset espera al bloqueo; reset confirma solo lo inventariado; la cuenta tardía sobrevive (no se borra) y queda visible :: signup_waited=True lock_waiters=1 reset_rc=0
PASS W-17 verify: sin huella → FAIL; huella distinta → FAIL; huella correcta con cuenta tardía → FAIL (auth.users=1) :: rc=3,3,3
PASS W-18 verify con huella aprobada tras revisar la cuenta tardía → OK :: rc=0
PASS W-19 reset repetido sobre el estado vacío con el inventario nuevo → no-op idempotente :: rc=0 vals={'expected_bazar_users': '0', 'expected_auth_users': '0', 'expected_bazar_businesses': '0', 'expected_ledger_rows': '0', 'expected_financial_digest': '9d793989…'}
PASS W-20 servicios: inventario, inventario incorrecto aborta, reset OK, verify con huella = 94c5bf24… (aprobada) :: svals={'expected_onboarding_events': '1', 'expected_support_tickets': '0'} fp=94c5bf24…
PASS W-21 dos solicitudes pendientes con mismo monedero+importe: sin referencia aborta; con -v request_reference cancela sólo esa; el inventario muestra la referencia sólo en el bloque de operador :: rc=3,0 BZR-FICT01=pendiente,BZR-FICT02=rechazado
SUMMARY 21 PASS / 21
```

## 2. Invitación ADMIN contra GoTrue real (I-01…I-13)

- Harness: `scripts/rehearsal/invite_rehearsal.py` y `scripts/rehearsal/smtp_sink.py`.
- Binario: GoTrue v2.199.0 oficial (`auth-v2.199.0-amd64.tar.xz`, sha256 `056ed85d…6852`).
- Esquema `auth`: las 85 migraciones del proyecto hospedado coinciden con las de esta versión.
- Secreto JWT y contraseñas: generados en cada ejecución.
- Correo: buzón SMTP local; **no es un proveedor real**.

```
auth migrations: hosted 85 → local GoTrue v2.199.0 85 (rc 0)
PASS I-01 alta pública con disable_signup=true → rechazada, sin fila en auth.users :: HTTP 422 signup_disabled
PASS I-02 createUser de administración (como la Edge antigua) sigue funcionando con el alta cerrada y autoconfirma :: HTTP 200
PASS I-03 invitación con el alta cerrada: 200, invited_at fijado, correo NO confirmado, correo de invitación entregado al buzón local :: HTTP 200 mail_from="Bazar Menu (ensayo)" <no-reply@bazar.test.invalid> subject=You've been invited
PASS I-04 ADMIN antes de aceptar la invitación → ABORT (correo sin verificar) :: rc=3
PASS I-05 el enlace del correo apunta a API_EXTERNAL_URL/verify con type=invite y redirect_to permitido (/acceder) :: type=invite, redirect_to=SITE/acceder
PASS I-06 aceptar la invitación → 303 al redirect permitido con sesión; email_confirmed_at ≥ invited_at :: HTTP 303 type=invite
PASS I-07 fijar contraseña (7 caracteres rechazada, 8+ aceptada) e iniciar sesión con el alta aún cerrada :: short=422 set=200 login=200
PASS I-08 guardas con filas reales de GoTrue: nº de cuentas inesperado → ABORT; cuenta no invitada (createUser) → ABORT; cuenta extra presente → ABORT :: rc=3,3,3
PASS I-09 ADMIN concedido por el script auditado (origin=invite) y is_admin() = true con las claims del JWT real de GoTrue :: rc=0 audit=yes jwt_role=authenticated aal=aal1
PASS I-13 rescate: enlace de recuperación con el alta cerrada → sesión type=recovery (sin crear cuentas) :: HTTP 200/303
PASS I-10 ruta SMTP local: remitente configurado, destinatario correcto, sin secretos en el mensaje :: buzón local (no es un proveedor real)
PASS I-11 alta reabierta: registrar el correo del ADMIN ya existente no cambia su contraseña ni da sesión al atacante :: signup HTTP 200, login atacante HTTP 400
PASS I-12 alta reabierta: un comerciante nuevo queda SIN confirmar y recibe el correo de confirmación (sin sesión) :: HTTP 200
SUMMARY 13 PASS / 13
```

## 3. Suite de CI `scripts/run-sql-security.py` en local (clúster PostgreSQL 17 desechable, UTF-8)

Modo `recovery`: 32 PASS, 0 FAIL. Procedimiento de reinicio:

```
PASS RST-01 reset aborts (rc != 0, nothing deleted) without any of the 5 inventory variables and on the wrong project; inventory summary has no e-mails/ids
PASS RST-07 1 pending recharge request(s) block the reset; cancelled via the audited script (non-admin, wrong count, wrong amount abort; 0 balance changes, 0 new ledger rows, +1 audited operation each, AUDIT line; replay no-op)
PASS RST-10 2 wallet reconciliation issue(s) block the reset (nothing deleted; STOP in the window); after repairing the fictitious fixture the inventory reports 0
PASS RST-11 a stale inventory (users, businesses, ledger rows or auth users) aborts the reset without deleting
PASS RST-08 a BAZ charge after the approved inventory changes the financial digest and aborts the reset (nothing deleted)
PASS RST-09 an account created after the inventory aborts the reset (rc != 0, nothing deleted, the account is not auto-deleted)
PASS RST-02 reset deleted 5 Bazar users and 6 businesses with all their data (17 tables at 0); another app's row and a declared non-Bazar auth user untouched
PASS RST-03 functions, policies, RLS, grants, triggers, constraints and kept configuration unchanged (fingerprint + grant snapshot); invariants OK; verify refuses a missing/different fingerprint and flags leftover auth users
PASS RST-04 re-running the reset on the clean state (values from a new inventory) commits nothing new and keeps the fingerprint
PASS RST-05 admin recreated only via the operator script: mandatory origin/auth-count, e-mail verified, uid+e-mail cross-check, extra account aborts, invite origin needs invited_at + confirmation after the invite + fresh account, admin-count guard, AUDIT line; self-promotion denied
PASS RST-06 post-reset: new admin business, product, anon order (stock 5→3), BAZ charge 10+50 (replay charged once), cancel restocks (→5), reconciliation 0 drift / 0 chain breaks, invariants OK
```

Modo `baseline`, control negativo:

```
PASS NEG-01 recovery suite fails on the original schema: psql:/home/user/bazarmenu/tests/sql/security.sql:23: ERROR:  FAIL PRIV-01: anon read bazar_businesses
PASS NEG-02 security invariants script fails on the original schema
```

## 4. Artefactos de mantenimiento

```
PASS MNT-SELF checker rejects 11 kinds of bad artifact
PASS MNT-bazarmenu static maintenance artifact: only ['_headers', 'index.html', 'robots.txt'], no Functions/worker/scripts/external resources/endpoints/keys/e-mails, no-store + CSP none + noindex
PASS MNT-bazar-menu-oficial static maintenance artifact: only ['_headers', 'index.html', 'robots.txt'], no Functions/worker/scripts/external resources/endpoints/keys/e-mails, no-store + CSP none + noindex
```

## 5. Ensayo sobre copia real (solo local, base desechable eliminada)

Se restauró la copia completa del 2026-12-02 en una base local. Se ejecutó la secuencia de la ventana y se eliminó la base.

- **Inventario S0:** usuarios Bazar 1, cuentas auth 1, negocios 1, asientos del libro 18, recargas pendientes 1.
- **Migraciones 001→007:** OK, invariantes OK, huella `d96d7882…` (la aprobada).
- **Inventario S7:**
  - ADMIN: 1; otras cuentas auth: 0.
  - Asientos: 18; recargas pendientes: 1.
  - Conciliación: 0 incidencias (2 monederos revisados).
- **Cancelación de la recarga pendiente:**
  - Hecha con `bazar-cancel-recharge.sql`: rc 0, prueba "PASS request rejected" y línea AUDIT.
  - Después: pendientes 0, conciliación 0.
- **Reset del núcleo:** rc 0 ("BAZAR CORE RESET COMMITTED"). Verify con la huella aprobada: OK.
- **Servicios:** inventario (eventos de alta 1, tickets 0); reset rc 0; verify con la huella `94c5bf24…`: OK.
- **Copias locales eliminadas:** sí.

## 6. Proveedor SMTP (comprobación de credencial, sin envío)

- `smtp.gmail.com:587`: STARTTLS correcto. El AUTH con la contraseña de aplicación guardada fuera del repo se aceptó (código 235).
- **No se envió ningún correo** y no se cambió ninguna configuración.
- La credencial no aparece en ningún archivo del repo ni en esta evidencia.
- La entrega real desde Supabase Auth queda PENDIENTE DE VENTANA.

## 7. CI en GitHub Actions para `8b76066879ba1ffb56745b769d4fc05028968ad1`

Las ejecuciones se filtraron por el `head_sha` completo.

| Workflow | Ejecución | Evento | Resultado |
|---|---|---|---|
| Bazar - auditoría aislada de seguridad | 46951750563 | pull_request | success (intento 2, ver nota) |
| Bazar - auditoría aislada de seguridad | 46951862569 | workflow_dispatch (baseline) | success |
| Bazar - calidad, dependencias y secretos (gitleaks, historial completo) | 46951750559 / 46951866549 | pull_request / workflow_dispatch | success / success |
| Bazar - pruebas completas | 46951750630 / 46951870380 | pull_request / workflow_dispatch | success / success |
| Bazar - E2E aislado (Supabase local desechable) | 46951750556 / 46951874246 | pull_request / workflow_dispatch | success / success |

- **Job `PostgreSQL aislado - recovery`:** `PASS RST-01` … `PASS RST-11` y 0 FAIL.
- **Job `baseline-and-unit`:** `PASS MNT-SELF`, `PASS MNT-bazarmenu` y `PASS MNT-bazar-menu-oficial`.
- **Nota sobre el intento 1 de 46951750563:**
  - Falló un test de UI que depende del tiempo: `BazarProductActions.test.tsx › … restores focus after deletion`, en `toHaveFocus`.
  - Este commit no toca TypeScript ni UI. El test pasa en local (9/9) y en el intento 2, y no se ha modificado.
  - Queda anotado como test inestable.
- La ejecución `push` 46951733696 quedó cancelada por la regla de concurrencia del workflow (`cancel-in-progress`).
