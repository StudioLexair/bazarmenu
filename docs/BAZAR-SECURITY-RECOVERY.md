# Bazar Menu — auditoría y recuperación de seguridad

## Alcance y reglas
Rama `fix/bazar-security-stability`, base `422e022`. No se autoriza merge, deploy, migraciones ni conexión a datos de producción. Correcciones incrementales para revisión humana; ninguna fase se declara completa sin resultado ejecutado. Este documento es un registro vivo, no una certificación.

## Fase 0: inventario antes de corregir
- 113 archivos versionados al inicio; React 19, TypeScript 5, Vite 7 y Supabase JS 2; 266 entradas en lockfile.
- Frontend: directorio, registro/acceso, bienvenida, panel, productos, categorías, fotos, borradores, billetera, agente, vitrina, administración y legal. Entrada `src/bazar-main.tsx`; dependencias en `src/lib`, `src/data` y `src/admin`.
- Core: `infra/bazar/core-schema.sql`: 8 tablas, perfiles/RLS, 13 funciones incluyendo 10 RPC de negocio y 2 triggers. Revisar el inventario SQL automatizado para el detalle exacto.
- Servicios: 5 tablas backend y RPC de ticket atómico, grants limitados a service_role.
- Cloudflare: middleware de rutas/CSP; API de soporte, salud, auditoría y relay administrativo; 10 esquemas D1. Dos configuraciones de cuenta para conservar el hostname principal. IDs no modificados.
- Migraciones históricas v1–v8, no reaplicables a ciegas; esquema exportado canónico no es un migrador idempotente.
- Pruebas de partida: 100 tests/16 archivos Vitest; smoke Chromium/Firefox de preview y producción. Los smoke históricos **no constituyen** E2E aislado de registro, correo, pedidos o billeteras.
- CI: workflow de tests/build y workflow de publicación solo manual. ESLint no existe; SQL/RLS/transacciones reales y detección de secretos/dependencias no estaban integrados.
- Línea base histórica: Actions `46886411453`, 100 tests aprobados, TypeScript/build y smoke. No se vuelve a ejecutar producción durante esta misión.
- Línea base aislada nueva: pendiente de resultado de Actions. `tests/sql/baseline.sql` reproduce vulnerabilidades conocidas dentro de transacciones revertidas: PASS de ese script significa **vulnerabilidad reproducida**, nunca aplicación segura.

## Hallazgos priorizados
| ID | Problema | Gravedad | Estado inicial | Evidencia |
|---|---|---|---|---|
| SEC-01 | SELECT público de negocios expone billing, owner y saldos | HIGH | Abierto | policy `public active read`, SELECT *, grants anon |
| SEC-02 | Sync de permanencia sin propietario devuelve/modifica otro negocio | CRITICAL | Abierto | `bazar_sync_permanence` |
| SEC-03 | TRUNCATE/trigger/references concedidos a authenticated en configuración privada | CRITICAL | Abierto | grants `bazar_agent_settings` (TRUNCATE omite RLS) |
| SEC-04 | Autorización alternativa por correo y NULL en consume/recharge | HIGH | Abierto | funciones SECURITY DEFINER |
| ORD-01 | Precio/total/stock/variante de pedidos controlados por cliente; sin idempotencia | CRITICAL | Abierto | `bazar_place_order` |
| FIN-01 | Ajuste registra saldo final como movimiento; solo BAZR, sin delta BAZ | HIGH | Abierto | `bazar_admin_set_wallets` |
| FIN-02 | Débitos y créditos directos sin idempotencia obligatoria; coste elegido por cliente | HIGH | Abierto | consume/apply_credit y UI |
| REG-01 | Email auto-confirmado, bono por correo, aprovisionamiento no atómico | CRITICAL | Abierto | Edge createUser/provisionBusiness |
| REG-02 | Sin rate-limit persistente ni límite de negocios; errores internos devueltos | HIGH | Abierto | Edge signup/create_business/catch |
| AG-01 | Agente cobra antes de guardar y aplica cambios parciales/destructivos sin propuesta | HIGH | Abierto | executePlanImmediately |
| SHOP-01 | Primera variante automática, moneda del carrito incorrecta, éxito ENVIADO ante error | HIGH | Abierto | Storefront + placeBazarStoreOrder |
| IMG-01 | Imágenes Base64 en SELECT público y sin paginación de catálogo | MEDIUM | Abierto | fetchActiveBazarDirectory/store |
| LEG-01 | Privacidad/condiciones comparten placeholder; sin aceptación versionada | MEDIUM | Abierto | entrada y registro |
| CI-01 | Tests SQL/RLS y E2E de negocio inexistentes | HIGH | Abierto | inventario de workflows/tests |
| CI-02 | ESLint no configurado y análisis de dependencias/secretos no automatizado | MEDIUM | Abierto | package/lock/workflows |
| PERF-01 | Errores de consultas ignorados y casts de respuestas sin validación | MEDIUM | Abierto | src/lib/bazar.ts |
| OPS-01 | Referencias de deployment históricas no equivalen al estado activo | LOW | Abierto | manifest/cutover-checks |

## Arquitectura de pruebas
PostgreSQL 17 efímero en Actions, nunca Supabase externo. Roles reales anon/authenticated/service_role, RLS/grants/SECURITY DEFINER reales. El adaptador `auth.uid()/auth.jwt()` toma GUC de sesión para emular claims ya verificados; **no prueba GoTrue, JWT HTTP, correo ni Edge Runtime**. Solo se permite conexión localhost a la base `bazar_security_ci`; fixtures `test.invalid` aisladas.

## Fases y límites
Las fases 1–10 siguen pendientes de corrección y evidencia. No se presenta esta primera línea base como recuperación integral. Los hallazgos de registro, agente y finanzas impiden recomendar lanzamiento sin completar y revisar sus pruebas.
