# BAZAR MENU — Checklist previa a la ventana de recuperación

Hay que completar todo **antes** de pedir la autorización de la ventana. Estados posibles:

- `HECHO (local)`: ejecutado en local, con la evidencia en `docs/evidence/BAZAR-PREWINDOW-LOCAL-EVIDENCE.md`.
- `HECHO (lectura)`: comprobado en solo lectura.
- `PENDIENTE DE VENTANA`: depende de un servicio hospedado y no se ha probado.
- `DECISIÓN`: lo decide el propietario.

Un resultado local **no** prueba el comportamiento hospedado. Secuencia: `docs/BAZAR-FINAL-RECOVERY-RUNBOOK.md`. Paradas: `docs/BAZAR-STOP-CONDITIONS.md`.

## A. Repositorio y CI

| # | Comprobación | Estado |
|---|---|---|
| A-1 | Rama `fix/bazar-security-stability`, árbol limpio y commit aprobado anotado (sha completo) | Comprobar el día de la ventana |
| A-2 | CI verde en ese sha: `bazar-security` (baseline + recovery, con RST-01…11 y la comprobación de mantenimiento), `bazar-quality` y `bazar-tests` | Ver el informe final de esta fase |
| A-3 | PR #1 en borrador, sin fusionar. El origen del despliegue lo decide el propietario (P-01 del runbook) | DECISIÓN |

## B. Datos y scripts

| # | Comprobación | Estado |
|---|---|---|
| B-1 | `bazar-inventory.sql` es de solo lectura (transacción read-only + rollback) y su resumen no muestra ids, saldos ni correos | HECHO (local): W-01, RST-01 |
| B-2 | El reset exige las 5 variables de inventario y aborta en estos casos: esquema sin migrar, recarga pendiente, digest cambiado, cuenta inesperada, conciliación con incidencias | HECHO (local): W-02, W-05, W-13…W-15, RST-01, RST-07…RST-11 |
| B-3 | Un alta concurrente durante el reset espera al bloqueo; el reset solo borra lo inventariado y nunca borra cuentas por su cuenta | HECHO (local): W-16 |
| B-4 | Verify sin huella o con una huella distinta → FAIL | HECHO (local): W-17, RST-03 |
| B-5 | La cancelación usa solo la RPC de 002, es idempotente, no mueve saldo y deja auditoría | HECHO (local): W-06…W-11, W-21, RST-07; también sobre copia real |
| B-6 | El script de ADMIN con origen `invite` exige `invited_at`, una confirmación posterior a la invitación, una cuenta reciente y el recuento de cuentas | HECHO (local): I-04, I-08, I-09 con GoTrue real; RST-05 |
| B-7 | Huellas aprobadas: núcleo original `c0b92f8d…` → tras 001→007 `d96d7882562fd0805f68fb4dbfd7ac87`; servicios `94c5bf24726b130b1649a418dfb1b374` | HECHO (local) sobre copia real |
| B-8 | En producción, `postgres` tiene los privilegios sobre `auth.users` que necesitan los LOCK | HECHO (lectura): INSERT, UPDATE y DELETE. El bloqueo real queda PENDIENTE DE VENTANA |

## C. Recarga pendiente (D-01)

| # | Comprobación | Estado |
|---|---|---|
| C-1 | Identificada: 1 solicitud `pendiente` de recarga BAZR de 3050. Los detalles van solo al bloque OPERATOR | HECHO (lectura) |
| C-2 | Mecanismo: producción no tiene ninguno. Tras 002 existe `bazar_admin_reject_recharge` (solo ADMIN, motivo ≥ 5 caracteres, idempotente, `status='rechazado'`, operación `rechazo_recarga`, sin cambio de saldo) | HECHO (lectura del código) |
| C-3 | Script `infra/bazar/reset/bazar-cancel-recharge.sql`, preparado y ensayado | HECHO (local) |
| C-4 | Cancelación en producción y exportación de la evidencia (copia B) | PENDIENTE DE VENTANA (pasos 9b y 9c) |

## D. Página de mantenimiento

| # | Comprobación | Estado |
|---|---|---|
| D-1 | Artefactos en `infra/maintenance/bazarmenu/` y `infra/maintenance/bazar-menu-oficial/`. Solo contienen `index.html`, `_headers` y `robots.txt` | HECHO |
| D-2 | Sin `functions/`, `_worker.js` ni `404.html` en la raíz; sin scripts, recursos externos, endpoints, claves ni correos; `no-store`, CSP `default-src 'none'` y `noindex` | HECHO (local): `scripts/check-maintenance-artifacts.py --self-test`, también en CI |
| D-3 | La SPA antigua no registra ningún *service worker* (comprobado en `422e022`), así que la página nueva se ve de inmediato | HECHO (lectura del código) |
| D-4 | Cualquier ruta (`/panel`, `/api/*`) sirve la página: es el *fallback* SPA de Pages cuando no hay `404.html`. Responde 200 (Pages no permite un 503 sin Functions) | Documentación de Cloudflare. PENDIENTE DE VENTANA la comprobación real |
| D-5 | Rama de producción de cada proyecto (`main`), tokens de Pages de cada cuenta (`46f1f1c0…` para bazarmenu, `a7e93af0…` para bazar-menu-oficial) y permiso *Pages: Edit* | PENDIENTE DE VENTANA |
| D-6 | `bazarmenu.ddns.net` (CNAME de No-IP hacia `bazarmenu.pages.dev`, fuera de las zonas de Cloudflare) sirve el mismo despliegue | PENDIENTE DE VENTANA |
| D-7 | **No publicado** | Estado actual |

## E. SMTP (decisión: CONFIGURAR)

| # | Elemento | Configuración prevista | Estado |
|---|---|---|---|
| E-1 | Proveedor | Gmail de la cuenta del proyecto (`<SMTP_USER>`), sin coste | DECISIÓN tomada |
| E-2 | Servidor | `smtp.gmail.com`, puerto **587** con STARTTLS (465 con TLS implícito como alternativa) | HECHO: STARTTLS y AUTH aceptados (235) con la contraseña de aplicación. **Sin envío y sin cambiar ninguna configuración** |
| E-3 | Remitente y dominio | Remitente = `<SMTP_USER>` (Gmail sustituye el `From` si no es un alias verificado). Nombre: «Bazar Menu». Dominio `gmail.com`. No hay dominio propio: `ddns.net` es de No-IP y no admite SPF ni DKIM propios | HECHO (lectura) |
| E-4 | SPF / DKIM / DMARC | `gmail.com`: SPF `v=spf1 redirect=_spf.google.com`; Google firma DKIM con `d=gmail.com`; DMARC `p=none; sp=quarantine`. Alineado porque `From` es `@gmail.com`. No hay registros que crear | HECHO (consulta DNS). Resultado en recepción: PENDIENTE DE VENTANA |
| E-5 | Plantillas | En español: *Confirm signup*, *Invite user*, *Reset password*, *Magic link*, *Change email*, *Reauthentication*. Todas con `{{ .ConfirmationURL }}`, sin datos internos. Asuntos: «Confirma tu correo en Bazar Menu», «Te han invitado a Bazar Menu», «Restablece tu contraseña» | PENDIENTE DE VENTANA |
| E-6 | URLs | Site URL `https://bazarmenu.pages.dev` (= `CANONICAL_ORIGIN` de la Edge). Redirect URLs: `https://bazarmenu.pages.dev/**`, `https://bazarmenu.ddns.net/**` y `https://bazar-menu-oficial.pages.dev/**`; durante la ventana también `https://canonical-review.bazarmenu.pages.dev/**`. La Edge envía `emailRedirectTo=<origen permitido>/registro?verificado=1` | PENDIENTE DE VENTANA |
| E-7 | Pruebas de envío y recepción | 1) *Send test email* a un buzón del equipo, que debe llegar a Bandeja de entrada con `spf=pass dkim=pass dmarc=pass`. 2) Invitación al propietario (paso 14). 3) Alta de un comerciante de prueba (paso 17) | En local: ruta SMTP de GoTrue probada con buzón local (I-03, I-10, I-12, I-13). Proveedor real: PENDIENTE DE VENTANA |
| E-8 | Límites | Gmail personal: 500 mensajes/día (ventana móvil de 24 h). Supabase con SMTP propio: `rate_limit_email_sent`. Se fijará en **20/h**, porque 20 × 24 = 480 < 500. Si el volumen crece, migrar a un proveedor transaccional con dominio propio | Documentado |
| E-9 | Almacenamiento del secreto | La contraseña de aplicación vive **solo** en el campo SMTP de Supabase y en `/home/user/credentials/smtp-app-password.txt` (chmod 600, fuera del repo). No va en el repo, en GitHub Secrets, en documentos ni en commits. Se pega desde el gestor del operador | HECHO: búsqueda en el árbol sin coincidencias. Se recomienda rotarla (P-03) |
| E-10 | Riesgos | Si cambia la contraseña de Google, la contraseña de aplicación se revoca y el correo deja de salir (S-08). Hay posible bloqueo de la cuenta por volumen o patrón (SMTP 550 5.4.5). Necesita la verificación en dos pasos activa | Documentado |

## F. Invitación ADMIN

| # | Comprobación | Estado |
|---|---|---|
| F-1 | Invitación con el alta cerrada: `invited_at` fijado y el correo queda sin confirmar hasta aceptar | HECHO (local, GoTrue v2.199.0 real): I-03 |
| F-2 | Aceptar → sesión; fijar contraseña ≥ 8; login con el alta cerrada | HECHO (local): I-06, I-07 |
| F-3 | Rescate con enlace de recuperación (alta cerrada) | HECHO (local): I-13 |
| F-4 | El alta reabierta no secuestra la cuenta del ADMIN | HECHO (local): I-11 |
| F-5 | Ruta en la SPA nueva: enlace → `/registro` con sesión → *Crear mi negocio* → panel → *Cambiar contraseña* | Revisado en el código. Prueba en navegador con la Edge real: PENDIENTE DE VENTANA |
| F-6 | `<OWNER_EMAIL>` confirmado y propietario disponible durante la ventana | DECISIÓN (P-02) |

## G. Copias y credenciales del operador

| # | Comprobación | Estado |
|---|---|---|
| G-1 | Directorio `/home/user/credentials/backups` (700/600) con espacio libre; `MANIFEST.json` actualizado | Comprobar el día de la ventana |
| G-2 | Eszip forense de la Edge antigua guardado antes de borrarla | PENDIENTE DE VENTANA |
| G-3 | Tokens con alcance mínimo: Supabase Management (núcleo y servicios) y Cloudflare Pages (dos cuentas). Revocar o rotar los temporales al terminar | PENDIENTE DE VENTANA |
| G-4 | PostgreSQL 17 local desechable para las restauraciones de prueba | Disponible |

## H. Autorización

| # | Comprobación | Estado |
|---|---|---|
| H-1 | Autorización explícita y separada del propietario: fecha, hora, operador, alcance y decisiones P-01…P-04 | DECISIÓN pendiente |
