# Ensayos locales de la ventana de recuperación

Solo se ejecutan en local: PostgreSQL desechable, GoTrue local y buzón SMTP local. Nunca contactan con Supabase ni con
Cloudflare. **No prueban el comportamiento hospedado.** Resultados: `docs/evidence/BAZAR-PREWINDOW-LOCAL-EVIDENCE.md`.

| Script | Qué ensaya |
|---|---|
| `window_rehearsal.py` | W-01…W-21: inventario, cancelación de la recarga, migraciones 001→007, guardas del reset, alta concurrente, verify y servicios, sobre el **esquema** de producción con datos ficticios |
| `invite_rehearsal.py` + `smtp_sink.py` | I-01…I-13: alta cerrada, invitación, aceptación, contraseña, rescate y concesión de ADMIN con filas reales de GoTrue |

## Requisitos

- **PostgreSQL 17 desechable.** Por defecto se usa `postgresql://<rol>@127.0.0.1:55432/<db>`; se puede cambiar con `BAZAR_REHEARSAL_PG`. Crea y borra las bases `prewin_*`.
- **Rol `bazar_reset_rehearsal`**, creado con `infra/bazar/reset/rehearsal-role.sql`.
- **Esquemas de producción:** `BAZAR_CORE_SCHEMA_DUMP` y `BAZAR_SERVICES_SCHEMA_DUMP` apuntan a copias `pg_dump -Fc` guardadas **fuera del repo**. Solo se restaura el esquema (`--schema-only`); los datos son ficticios.
- **GoTrue**, solo para la invitación:
  - `GOTRUE_DIR` debe contener el binario `auth` oficial de `supabase/auth` v2.199.0 y su carpeta `migrations/`. Fuente: `auth-v2.199.0-amd64.tar.xz` de GitHub Releases; anotar su sha256.
  - Por defecto se usa `scripts/rehearsal/.gotrue/`, que git ignora.
  - Puertos locales: 9999 (GoTrue) y 2525 (buzón SMTP).
- **Secretos:** el secreto JWT y las contraseñas de prueba se generan en cada ejecución. No hay credenciales en estos archivos.

```
export BAZAR_CORE_SCHEMA_DUMP=/ruta/fuera/del/repo/bazar-core.dump BAZAR_SERVICES_SCHEMA_DUMP=/ruta/bazar-services.dump
python3 scripts/rehearsal/window_rehearsal.py      # SUMMARY 21 PASS / 21
GOTRUE_DIR=/ruta/gotrue python3 scripts/rehearsal/invite_rehearsal.py   # SUMMARY 13 PASS / 13
```
