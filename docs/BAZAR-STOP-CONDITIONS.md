# BAZAR MENU — Condiciones de parada (STOP) y matriz de riesgos de la ventana

**Regla general para cualquier STOP:**

1. Parar. No se ejecuta el paso siguiente.
2. **Mantener el mantenimiento** en los dos proyectos Pages.
3. Documentar en el registro privado del operador: paso, hora UTC, mensaje exacto y estado de cada proyecto. El informe no lleva ids, saldos ni correos.
4. **No restaurar ni volver a desplegar nunca la Edge antigua** `bazar-merchant` v2. Autoconfirma altas con `admin.createUser`, que el alta cerrada no bloquea.
5. No borrar cuentas ni datos «para arreglarlo». Toda restauración (copias del paso 6 o 9c, `pg_restore` con privilegios) necesita una decisión nueva del propietario.
6. Reanudar solo con una nueva autorización y desde el paso que corresponda, repitiendo el inventario.

Pasos: `docs/BAZAR-FINAL-RECOVERY-RUNBOOK.md`. Evidencia local: `docs/evidence/BAZAR-PREWINDOW-LOCAL-EVIDENCE.md`.

## 1. Condiciones de parada

| Id | Condición | Detección automática / señal | Pasos | Acción específica (además de la regla general) | Ensayo local |
|---|---|---|---|---|---|
| S-01 | **Recarga no cancelada** o distinta de la conocida | Inventario: `pending recharges` ≠ 1 en el paso 1/9, o ≠ 0 tras 9b. Cancelación: `ABORT` (falta la RPC, no es ADMIN, recuento distinto, ninguna o varias coincidencias). Reset: `ABORT: N pending recharge request(s)` | 1, 9, 9b, 10 | No editar el libro. Si hay más de una solicitud o una nueva, el propietario debe decidir sobre cada una. Si la cancelación aborta, el estado no ha cambiado (una transacción) | W-03, W-05…W-08, W-11, W-21, RST-07 |
| S-02 | **Copia no restaurable** | `pg_dump` con rc ≠ 0; `pg_restore` con errores distintos de los 8 conocidos de `supabase_vault`; recuentos o md5 distintos de producción; sha256 no anotado | 6, 7, 9c | No migrar ni borrar. Repetir la copia. Si vuelve a fallar, se aplaza la ventana | Copia del 2026-12-02 verificada (45 + 42 tablas) |
| S-03 | **Huella distinta** | `structure-fingerprint.sql` ≠ `c0b92f8d…` antes de migrar, ≠ `d96d7882…` después; verify `FAIL … differs`/`mandatory` | 7, 9, 11 | Alguien ha cambiado el esquema, o la migración no es la aprobada. No resetear. Comparar con la restauración del paso 7 | W-04, W-17, RST-03 |
| S-04 | **Migración fallida** | `psql` con rc ≠ 0 en una de 001…007 (transacción revertida) | 8 | No reintentar sin analizar el error. El estado queda en la migración anterior, coherente. No pasar al reset: el script lo impide con «schema not migrated» | W-02, W-04 |
| S-05 | **Alta concurrente** | Reset: `ABORT: N auth user(s), expected M (unexpected or concurrent account)` o el `ABORT (rolled back)` posterior. Verify: `auth.users=N`. Inventario con `expected_auth_users` mayor que el aprobado | 10, 11, 14, 15 | No borrar la cuenta automáticamente. Revisarla a mano (origen, hora, si la Edge antigua seguía viva) y confirmar de nuevo el 404 del paso 5. Repetir el inventario | W-15, W-16, W-17, RST-09 |
| S-06 | **Cuenta inesperada** | Inventario: `other auth users` > 0 o recuentos distintos de los aprobados. Grant: `N auth user(s) exist, expected M` | 1, 7, 10, 15 | Igual que S-05. Si la cuenta usa `<OWNER_EMAIL>` (posible ocupación del correo), no se concede ADMIN | W-15, I-08, RST-11 |
| S-07 | **Invitación ADMIN fallida** | No llega el correo. El enlace caduca o redirige a un sitio no permitido. `invited_at` vacío. Grant: `not verified` / `not created by an invitation` / `confirmed before the invitation` / `created more than … minutes ago` / `does not match` / admins ≠ 0 | 14, 15 | Con el alta **cerrada**: reenviar la invitación o *Send password recovery* (I-13). Si persiste, revisar SMTP (S-08) y Redirect URLs. No crear el ADMIN con `createUser` ni con SQL directo | I-03…I-09, I-13, RST-05 |
| S-08 | **SMTP sin funcionar** | *Send test email* no llega, llega a Spam o sin `spf/dkim/dmarc=pass`. Errores 534/535 (credencial) o 550 5.4.5 (límite) | 13b, 14, 17 | No reabrir el alta: los comerciantes no podrían confirmar. Comprobar la contraseña de aplicación (¿revocada?) y la verificación en dos pasos | I-10, I-12 (buzón local). Proveedor: AUTH 235 sin envío |
| S-09 | **Pruebas de seguridad fallidas** | Cualquier FAIL en el paso 18: lectura `anon`, autopromoción, RPC de administración, CORS/origen, endpoint antiguo ≠ 404, `bazar_api_contract()` ≠ 2, e2e | 12, 13, 18 | No promover la SPA ni quitar el mantenimiento. Si hay exposición activa, volver a cerrar el alta (`disable_signup=true`) | Suites de CI (`bazar-security` recovery, e2e) |
| S-10 | **Diferencias de conciliación** | Inventario: `reconciliation issues` > 0. Reset: `wallet reconciliation reports N issue(s)` o `financial digest changed`. Cancelación: conciliación cambiada. Paso 18: deriva o roturas de cadena ≠ 0 | 1, 9, 9b, 10, 18 | Investigar antes de borrar la evidencia. No existe ningún mecanismo administrativo para realinear el espejo heredado sin mover saldo (`bazar_admin_set_wallets` rechaza un ajuste cero). Cualquier corrección es una decisión del propietario | W-12, W-14, RST-08, RST-10 |
| S-11 | **La Edge antigua sigue respondiendo** | Paso 5: código ≠ 404, o la función sigue listada | 4, 5 | No avanzar al paso 6. Repetir el borrado y esperar. Nunca redesplegarla | — (hospedado) |
| S-12 | **El mantenimiento no se aplica** | Algún host sigue sirviendo la SPA antigua o `/api/*` responde JSON | 2 | No avanzar. Comprobar la rama de producción, el CNAME de No-IP y la caché | Comprobación estática: `check-maintenance-artifacts.py` |

## 2. Matriz de riesgos

Probabilidad e impacto: A = alta, M = media, B = baja.

| Id | Riesgo | P | I | Mitigación preparada | Riesgo residual |
|---|---|---|---|---|---|
| R-01 | La Edge antigua crea una cuenta autoconfirmada entre los pasos 3 y 4 | B | A | Pasos 3 y 4 seguidos; espera ≥ 7 min; reset con `expected_auth_users` y LOCK (S-05) | Se detecta y no se borra sola; requiere revisión manual |
| R-02 | Movimiento de saldo entre el inventario y el reset | B | A | `expected_financial_digest` y `expected_ledger_rows` dentro del LOCK (W-14, RST-08) | Ninguno conocido |
| R-03 | Se pierde la evidencia de la cancelación al resetear | M | M | Copia B del paso 9c, después de la cancelación | La copia se guarda fuera del repo; hay que custodiarla |
| R-04 | La invitación no llega por falta de SMTP | A sin D-02 | A | SMTP en el paso 13b, antes de invitar (D-02) | Depende de Gmail (S-08) |
| R-05 | Ocupación del correo del propietario al reabrir el alta | B | A | ADMIN creado con el alta cerrada; grant con `origin=invite`, `invited_at`, cuenta reciente y recuento (I-08, I-11) | Ninguno conocido en local; confirmar en el paso 17 |
| R-06 | Edge nueva desplegada con `verify_jwt=true` por defecto (no hay `supabase/config.toml`) | M | M (funcional) | `--no-verify-jwt` explícito y comprobación con `GET functions` | — |
| R-07 | La IP de cliente en la Edge no es `cf-connecting-ip` en el hospedado | M | B | `BAZAR_CLIENT_IP_HEADER` configurable; el límite por IP es secundario | No hay documentación oficial; PENDIENTE DE VENTANA |
| R-08 | El entorno *Preview* de Pages no tiene las variables de producción | M | M | Comprobarlo antes del paso 13. Sin ellas, `/api/*` del preview no es válido | Las pruebas de `/api` podrían tener que hacerse tras la promoción |
| R-09 | Límite de Gmail o bloqueo de la cuenta | B | M | `rate_limit_email_sent` 20/h (< 500/día); volumen inicial bajo | Migrar a un proveedor transaccional si crece |
| R-10 | La contraseña de aplicación se transmitió por la sesión de trabajo | M | M | Guardada solo en `credentials` (600) y nunca en el repo | Rotarla en la ventana (P-03) |
| R-11 | Claves `anon`/`service_role` heredadas: la Edge nueva aún usa `SUPABASE_ANON_KEY` y `SUPABASE_SERVICE_ROLE_KEY`, que quedan obsoletas a principios de 2027 | M | M | Fuera del alcance de esta ventana | Planificar la migración a `sb_publishable` / `sb_secret` |
| R-12 | Pestañas de la SPA antigua abiertas durante la ventana | M | B | Tras 001 fallan de forma segura; los datos se borran en el paso 10; el mantenimiento elimina `/api/*` | — |
| R-13 | El JWT del propietario anterior sigue siendo válido hasta 3600 s tras el reset | B | B | Sin perfil ni negocios; el reset borra los refresh tokens | — |
| R-14 | El mantenimiento responde 200 y no 503 | A | B | `noindex`, `no-store`, `robots.txt` Disallow | Aceptado (no se permiten Functions) |
| R-15 | Un fallo de una migración deja el esquema a medias | B | A | Cada migración es una transacción; parada S-04 | — |

## 3. Qué **no** hacer nunca durante la ventana

- Volver a desplegar la Edge antigua o restaurar su eszip (es solo forense).
- `UPDATE`/`DELETE` directos sobre el libro, los monederos, `auth.users` o los perfiles fuera de los scripts auditados.
- Desactivar RLS, invariantes, controles financieros o escaneos para «desbloquear» un paso.
- `pg_restore --no-privileges`.
- Copiar al informe el bloque OPERATOR TERMINAL ONLY, las líneas AUDIT completas, correos, saldos, ids o secretos.
