# Bazar Menu: inventario de despliegue y cadena de suministro (L-09, L-10)

> **Fuente:** solo el repositorio en la rama `fix/bazar-security-stability`: `docs/BAZAR-DEPLOYMENT.md`, `bazar-app/wrangler*.jsonc`, workflows y el código de la Edge Function.
>
> **Sin verificar en vivo:** en esta fase no se consultó ninguna cuenta de Supabase, Cloudflare ni GitHub. Cada fila indica si su estado está comprobado en las cuentas reales; aquí, ninguna lo está (**NOT TESTED**).

## 1. Inventario (L-10)
| Componente | Identificador | Qué se despliega y cómo | Lo cambia este PR | Estado en vivo |
|---|---|---|---|---|
| Frontend principal (Pages) | proyecto `bazarmenu`, cuenta `46f1f1c09abc3ea9814aa53265eac007`. URLs `https://bazarmenu.pages.dev` y `https://bazarmenu.ddns.net` (CNAME No-IP) | `dist-bazar` con `bazar-app/wrangler.bazarmenu.jsonc` mediante `bazar-publish.yml` (manual, sobre `main`, confirmación `PUBLICAR_BAZARMENU`) | Sí: SPA de contrato 2 | NOT TESTED |
| Frontend secundario y API D1 (Pages) | proyecto `bazar-menu-oficial`, cuenta `a7e93af0db87714fb10d144fe12eda57` | `bazar-app/wrangler.jsonc` (10 bindings D1), publicado primero por `bazar-publish.yml --secondary` | No (funciones `_middleware.ts` y `api/[[path]].ts` sin cambios funcionales en esta fase) | NOT TESTED |
| Bases D1 (10) | `bazar-directory`, `bazar-search`, `bazar-analytics`, `bazar-operations` (AUDIT), `bazar-notifications`, `bazar-agent-history`, `bazar-import-jobs`, `bazar-export-jobs`, `bazar-webhooks`, `bazar-archive` (ids en `bazar-app/wrangler.jsonc`) | Esquemas en `infra/bazar/d1/*.sql`; no hay datos financieros | No | NOT TESTED |
| Supabase núcleo | `fqlmqdahkximswkknddd` | Base y Auth. **Sin workflow:** el esquema se aplica a mano con `psql` (§7 de `BAZAR-SECURITY-RECOVERY.md`). Migraciones 001→007 pendientes de autorización | Sí: 001→007 | NOT TESTED (se presume en el esquema `core-schema.sql`, anterior a 001) |
| Supabase servicios | `bsguhtreavrciurjkhpp` | `infra/bazar/services-schema.sql`, solo `service_role` | No | NOT TESTED |
| Edge Function `bazar-merchant` | en el proyecto núcleo | **Sin workflow:** se despliega a mano con `supabase functions deploy`. El código de esta rama exige correo verificado y RPC de aprovisionamiento | Sí. La versión desplegada es, según la auditoría, la de `422e022` (autoconfirmación). La 003 la neutraliza en SQL (TRN-02/03) | NOT TESTED |
| Variables y secretos de la Edge | `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_ANON_KEY`, `BAZAR_SERVICES_URL`, `BAZAR_SERVICES_SERVICE_KEY`; **nueva** `BAZAR_CLIENT_IP_HEADER` (opcional, por defecto `cf-connecting-ip`) | Secretos del proyecto Supabase | Sí: variable nueva y opcional | NOT TESTED |
| Configuración de Auth | «Confirm email», SMTP, plantillas, URL de redirección `…/registro` | Panel de Supabase | Requisito documentado | **BLOCKED** (requiere autorización para staging) |
| Supabase antiguo | `ywrspyrplgwxkwdboaiz` | Origen de la importación; no se modifica | No | NOT TESTED |
| CI (GitHub Actions) | `bazar-security.yml`, `bazar-quality.yml`, `bazar-tests.yml`, `bazar-e2e.yml` (PR y push de la rama), `bazar-publish.yml` (manual) | Solo stacks locales desechables; ningún workflow de PR toca recursos reales | Sí: E2E con Chromium y Firefox, encabezados falsificados y 001→007 | Se verifica en CI tras el push |

**Orden de despliegue autorizado (cuando Studio Lexair lo apruebe):**
1. SPA (`bazar-publish.yml`) y Edge Function de esta rama.
2. Migraciones 001→007 en la misma ventana.
3. `verify-security-invariants.sql` + conciliación.
4. Comprobación en staging de la cabecera IP (§1 de C5).

## 2. Dependency graph, Dependabot y escaneo de secretos (L-09)
| Función de GitHub | Estado conocido | Efecto | Sustituto en CI | Acción recomendada (la decide el propietario) |
|---|---|---|---|---|
| Dependency graph | **Desactivado** (comprobado en la auditoría; ajuste del repositorio) | `actions/dependency-review-action` falla sin él, por eso no está en los workflows | `npm audit --audit-level=high` + diff del lockfile en cada PR (`bazar-quality.yml`) | Activarlo en *Settings → Code security*. Es gratuito en repositorios públicos. Después se puede añadir `dependency-review-action` |
| Dependabot alerts / security updates | **Desactivado** | No hay alertas automáticas de CVE nuevas entre ejecuciones de CI | `npm audit` solo se ejecuta en cada push o PR | Activar las alertas. Las *security updates* abren PR automáticos que siempre hay que revisar |
| Dependabot version updates | No configurado (no existe `.github/dependabot.yml`) | Sin PR periódicos de versiones | — | Opcional. Si se autoriza, usar `npm` y `github-actions` con frecuencia semanal y `open-pull-requests-limit: 5`. **No se crea el archivo en este PR**, porque al fusionarlo empezaría a abrir PR |
| Secret scanning / push protection | **Desactivado** | GitHub no bloquea claves en los push | gitleaks 8.30.1 (sha256 fijado) sobre todo el historial en `bazar-quality.yml` | Activarlo (gratuito en repositorios públicos) |

Ninguno de estos ajustes tiene coste ni añade dependencias. Todos son cambios de configuración del repositorio y quedan **pendientes de autorización**.
