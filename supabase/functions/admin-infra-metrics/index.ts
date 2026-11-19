// Métricas en vivo de infraestructura (Supabase + Cloudflare D1 + Cloudflare Pages) para /admin.
// Requiere JWT válido de un usuario con role = 'ADMIN' en public.profiles.
// Nunca expone tokens secretos al navegador; todas las credenciales viven en Edge Function Secrets.
import { createClient } from 'npm:@supabase/supabase-js@2';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const SB_MGMT_TOKEN = Deno.env.get('INFRA_SB_PAT') ?? '';
const STOCKDESK_SB_PAT = Deno.env.get('STOCKDESK_SB_PAT') ?? '';
const STOCKDESK_REF = Deno.env.get('STOCKDESK_REF') ?? 'bfuywgwaabzigghhonyq';
const CF_TOKEN = Deno.env.get('CLOUDFLARE_API_TOKEN') ?? '';
const CF_ACCOUNT = Deno.env.get('CLOUDFLARE_ACCOUNT_ID') ?? '';

const PROJECT_REF = (() => {
  try {
    return new URL(SUPABASE_URL).hostname.split('.')[0] ?? '';
  } catch {
    return '';
  }
})();

const ALLOWED_ORIGINS = new Set(['https://studiolexair.ddns.net', 'https://studiolexair.pages.dev']);
const PREVIEW_ORIGIN_RE = /^https:\/\/[a-z0-9-]+\.studiolexair\.pages\.dev$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PG_TABLE_RE = /^(public|auth|storage)\.([a-z_][a-z0-9_]{0,62})$/;

const admin = createClient(SUPABASE_URL, SERVICE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

function isAllowedOrigin(origin: string | null): origin is string {
  return Boolean(origin && (ALLOWED_ORIGINS.has(origin) || PREVIEW_ORIGIN_RE.test(origin)));
}

function corsHeaders(origin: string | null): Record<string, string> {
  const allow = isAllowedOrigin(origin) ? origin : 'https://studiolexair.ddns.net';
  return {
    'Access-Control-Allow-Origin': allow,
    'Access-Control-Allow-Headers': 'authorization, content-type, apikey, x-client-info',
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    Vary: 'Origin',
  };
}

function json(body: unknown, status: number, origin: string | null): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      ...corsHeaders(origin),
    },
  });
}

async function sbMgmt<T>(path: string, init?: RequestInit, token = SB_MGMT_TOKEN): Promise<T> {
  if (!token) throw new Error('PAT de Supabase no configurado');
  const res = await fetch(`https://api.supabase.com/v1${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
    signal: AbortSignal.timeout(12_000),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Supabase API ${res.status}: ${text.slice(0, 180)}`);
  return JSON.parse(text) as T;
}

async function sbSql<T = Record<string, unknown>>(query: string, ref = PROJECT_REF, token = SB_MGMT_TOKEN): Promise<T[]> {
  if (!ref) throw new Error('Project ref no configurado');
  return sbMgmt<T[]>(
    `/projects/${ref}/database/query`,
    {
      method: 'POST',
      body: JSON.stringify({ query }),
    },
    token,
  );
}

async function cfRest<T>(path: string, init?: RequestInit): Promise<T> {
  if (!CF_TOKEN || !CF_ACCOUNT) throw new Error('CLOUDFLARE_API_TOKEN no configurado');
  const res = await fetch(`https://api.cloudflare.com/client/v4${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${CF_TOKEN}`,
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
    signal: AbortSignal.timeout(12_000),
  });
  const j = (await res.json()) as { success?: boolean; result?: T; errors?: Array<{ message?: string }> };
  if (!res.ok || j.success === false) {
    throw new Error(`Cloudflare API ${res.status}: ${j.errors?.[0]?.message ?? 'error'}`);
  }
  return j.result as T;
}

async function cfGraphql<T>(query: string): Promise<T> {
  if (!CF_TOKEN || !CF_ACCOUNT) throw new Error('CLOUDFLARE_API_TOKEN no configurado');
  const res = await fetch('https://api.cloudflare.com/client/v4/graphql', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${CF_TOKEN}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ query }),
    signal: AbortSignal.timeout(12_000),
  });
  const j = (await res.json()) as { data?: T; errors?: Array<{ message?: string }> };
  if (!res.ok || (j.errors && j.errors.length > 0)) {
    throw new Error(`Cloudflare GraphQL: ${j.errors?.[0]?.message ?? res.status}`);
  }
  return j.data as T;
}

async function verifyAdmin(req: Request): Promise<{ ok: true; email: string } | { ok: false; status: number; msg: string }> {
  const auth = req.headers.get('authorization') ?? '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  if (!token) return { ok: false, status: 401, msg: 'Falta token de sesión.' };
  const { data: userData, error: userErr } = await admin.auth.getUser(token);
  if (userErr || !userData.user) return { ok: false, status: 401, msg: 'Sesión inválida o vencida.' };
  const { data: prof, error: profErr } = await admin
    .from('profiles')
    .select('role')
    .eq('id', userData.user.id)
    .maybeSingle();
  if (profErr || prof?.role !== 'ADMIN') return { ok: false, status: 403, msg: 'Acceso restringido a administradores.' };
  return { ok: true, email: userData.user.email ?? '' };
}

async function handlePgDetail(target: string, ref = PROJECT_REF, token = SB_MGMT_TOKEN) {
  const m = PG_TABLE_RE.exec(target);
  if (!m) throw new Error('Tabla inválida.');
  const [, schemaName, tableName] = m;
  const safeSchema = schemaName;
  const safeTable = tableName;

  const exists = await sbSql<{ schema_name: string; table_name: string; total_bytes: number; data_bytes: number; index_bytes: number; row_estimate: number }>(
    `SELECT n.nspname AS schema_name, c.relname AS table_name,
            pg_total_relation_size(c.oid)::bigint AS total_bytes,
            pg_relation_size(c.oid)::bigint AS data_bytes,
            pg_indexes_size(c.oid)::bigint AS index_bytes,
            coalesce(s.n_live_tup, 0)::bigint AS row_estimate
     FROM pg_class c
     JOIN pg_namespace n ON n.oid = c.relnamespace
     LEFT JOIN pg_stat_user_tables s ON s.relid = c.oid
     WHERE n.nspname = '${safeSchema}' AND c.relname = '${safeTable}' AND c.relkind = 'r'
     LIMIT 1;`,
    ref,
    token,
  );
  if (exists.length === 0) throw new Error('La tabla solicitada no existe.');

  const [exactRow, columns, indexes, policies] = await Promise.all([
    sbSql<{ exact_rows: number }>(`SELECT count(*)::bigint AS exact_rows FROM "${safeSchema}"."${safeTable}";`, ref, token),
    sbSql<{ column_name: string; data_type: string; is_nullable: string }>(
      `SELECT column_name, data_type, is_nullable
       FROM information_schema.columns
       WHERE table_schema = '${safeSchema}' AND table_name = '${safeTable}'
       ORDER BY ordinal_position;`,
      ref,
      token,
    ),
    sbSql<{ indexname: string; indexdef: string }>(
      `SELECT indexname, indexdef
       FROM pg_indexes
       WHERE schemaname = '${safeSchema}' AND tablename = '${safeTable}'
       ORDER BY indexname;`,
      ref,
      token,
    ),
    sbSql<{ policyname: string; cmd: string }>(
      `SELECT policyname, cmd
       FROM pg_policies
       WHERE schemaname = '${safeSchema}' AND tablename = '${safeTable}'
       ORDER BY policyname;`,
      ref,
      token,
    ),
  ]);

  return {
    kind: 'pg',
    ...exists[0],
    exact_rows: Number(exactRow[0]?.exact_rows ?? exists[0].row_estimate ?? 0),
    columns,
    indexes,
    policies,
  };
}

async function handleD1Detail(uuid: string) {
  if (!UUID_RE.test(uuid)) throw new Error('Identificador D1 inválido.');
  const meta = await cfRest<{
    uuid: string;
    name: string;
    version: string;
    num_tables: number;
    file_size: number;
    running_in_region?: string;
    created_at?: string;
  }>(`/accounts/${CF_ACCOUNT}/d1/database/${uuid}`);

  const schemaRes = await cfRest<Array<{ results?: Array<{ name: string; type: string; sql: string | null }> }>>(
    `/accounts/${CF_ACCOUNT}/d1/database/${uuid}/query`,
    {
      method: 'POST',
      body: JSON.stringify({
        sql: "SELECT name, type, sql FROM sqlite_master WHERE type IN ('table', 'index') ORDER BY type DESC, name ASC",
      }),
    },
  );
  const objects = schemaRes?.[0]?.results ?? [];
  const userTables = objects.filter((o) => o.type === 'table' && !o.name.startsWith('sqlite_') && !o.name.startsWith('_cf_'));

  const tableStats = await Promise.all(
    userTables.slice(0, 12).map(async (t) => {
      if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(t.name)) return { name: t.name, rows: 0, expired: null };
      const countRes = await cfRest<Array<{ results?: Array<{ total: number }> }>>(
        `/accounts/${CF_ACCOUNT}/d1/database/${uuid}/query`,
        {
          method: 'POST',
          body: JSON.stringify({ sql: `SELECT COUNT(*) AS total FROM "${t.name}"` }),
        },
      );
      const total = Number(countRes?.[0]?.results?.[0]?.total ?? 0);
      let expired: number | null = null;
      if (t.sql && /\bexpires_at\b/i.test(t.sql)) {
        const nowMs = Date.now();
        const expRes = await cfRest<Array<{ results?: Array<{ expired: number }> }>>(
          `/accounts/${CF_ACCOUNT}/d1/database/${uuid}/query`,
          {
            method: 'POST',
            body: JSON.stringify({
              sql: `SELECT COUNT(*) AS expired FROM "${t.name}" WHERE (typeof(expires_at) IN ('integer', 'real') AND expires_at <= ${nowMs}) OR (typeof(expires_at) = 'text' AND expires_at <= strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`,
            }),
          },
        ).catch(() => null);
        if (expRes) expired = Number(expRes?.[0]?.results?.[0]?.expired ?? 0);
      }
      return { name: t.name, rows: total, expired };
    }),
  );

  return {
    kind: 'd1',
    uuid: meta.uuid,
    name: meta.name,
    version: meta.version,
    num_tables: meta.num_tables,
    file_size: meta.file_size,
    region: meta.running_in_region ?? 'WNAM',
    created_at: meta.created_at ?? null,
    tables: tableStats,
    objects: objects.filter((o) => !o.name.startsWith('sqlite_') && !o.name.startsWith('_cf_')),
  };
}

async function fetchSupabaseSection(ref: string, token: string, fallbackName: string, fallbackRegion: string) {
  if (!ref || !token) {
    return {
      ok: false,
      error: 'Credenciales de proyecto no configuradas.',
      plan: 'free',
      project: { ref, name: fallbackName, region: fallbackRegion, status: 'UNKNOWN', postgresVersion: '17' },
      database: { usedBytes: 0, limitBytes: 500 * 1024 * 1024, connections: 0, cacheHitPct: 100, tables: [] },
      storage: { usedBytes: 0, limitBytes: 1024 * 1024 * 1024, objectsCount: 0, buckets: [] },
      auth: { users: 0, activeSessions: 0, mauLimit: 50_000 },
      requests: { totalWindow: null, last24h: { rest: 0, auth: 0, realtime: 0, storage: 0 }, last24hTotal: 0 },
      functions: [],
      limits: {
        plan: 'Free ($0/mes)',
        databaseMb: 500,
        storageGb: 1,
        egressGb: 5,
        cachedEgressGb: 5,
        authMau: 50_000,
        edgeFunctionInvocationsMonth: 500_000,
        realtimeConcurrent: 200,
        inactivityPauseDays: 7,
      },
    };
  }

  const [
    sbProjectRes,
    sbDbSummaryRes,
    sbTablesRes,
    sbBucketsRes,
    sbApiCountsRes,
    sbApiTotalRes,
    sbFunctionsRes,
  ] = await Promise.allSettled([
    sbMgmt<{ id: string; ref?: string; name: string; organization_id: string; region: string; status: string; database?: { version?: string } }>(`/projects/${ref}`, undefined, token),
    sbSql<{ db_bytes: number; db_pretty: string; connections: number; cache_hit_pct: number; auth_users: number; active_sessions: number; storage_objects: number; storage_bytes: number }>(`
      SELECT
        pg_database_size(current_database())::bigint AS db_bytes,
        pg_size_pretty(pg_database_size(current_database())) AS db_pretty,
        (SELECT count(*)::int FROM pg_stat_activity WHERE datname = current_database()) AS connections,
        coalesce((SELECT round(100.0 * sum(blks_hit) / nullif(sum(blks_hit) + sum(blks_read), 0), 2)::float FROM pg_stat_database WHERE datname = current_database()), 100) AS cache_hit_pct,
        (SELECT count(*)::int FROM auth.users) AS auth_users,
        (SELECT count(*)::int FROM auth.sessions WHERE not_after IS NULL OR not_after > now()) AS active_sessions,
        (SELECT count(*)::int FROM storage.objects) AS storage_objects,
        (SELECT coalesce(sum((metadata->>'size')::bigint), 0)::bigint FROM storage.objects) AS storage_bytes;
    `, ref, token),
    sbSql<{ schema_name: string; table_name: string; total_bytes: number; data_bytes: number; index_bytes: number; row_estimate: number }>(`
      SELECT
        n.nspname AS schema_name,
        c.relname AS table_name,
        pg_total_relation_size(c.oid)::bigint AS total_bytes,
        pg_relation_size(c.oid)::bigint AS data_bytes,
        pg_indexes_size(c.oid)::bigint AS index_bytes,
        coalesce(s.n_live_tup, 0)::bigint AS row_estimate
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      LEFT JOIN pg_stat_user_tables s ON s.relid = c.oid
      WHERE n.nspname IN ('public', 'auth', 'storage') AND c.relkind = 'r'
      ORDER BY pg_total_relation_size(c.oid) DESC
      LIMIT 250;
    `, ref, token),
    sbMgmt<Array<{ id: string; name: string; public: boolean; created_at: string }>>(`/projects/${ref}/storage/buckets`, undefined, token),
    sbMgmt<{ result?: Array<{ timestamp: string; total_auth_requests: number; total_realtime_requests: number; total_rest_requests: number; total_storage_requests: number }> }>(`/projects/${ref}/analytics/endpoints/usage.api-counts?interval=1day`, undefined, token),
    sbMgmt<{ result?: Array<{ count: number }> }>(`/projects/${ref}/analytics/endpoints/usage.api-requests-count`, undefined, token),
    sbMgmt<Array<{ slug: string; name: string; status: string; version: number; updated_at: number }>>(`/projects/${ref}/functions`, undefined, token),
  ]);

  let sbPlan = 'free';
  if (sbProjectRes.status === 'fulfilled' && sbProjectRes.value.organization_id) {
    const org = await sbMgmt<{ plan?: string; name?: string }>(`/organizations/${sbProjectRes.value.organization_id}`, undefined, token).catch(() => null);
    if (org?.plan) sbPlan = org.plan;
  }

  const storagePerBucket = await sbSql<{ bucket_id: string; object_count: number; total_bytes: number }>(`
    SELECT bucket_id, count(*)::int AS object_count, coalesce(sum((metadata->>'size')::bigint), 0)::bigint AS total_bytes
    FROM storage.objects
    GROUP BY bucket_id;
  `, ref, token).catch(() => []);
  const bucketUsageMap = new Map(storagePerBucket.map((b) => [b.bucket_id, b]));

  const apiSeries = sbApiCountsRes.status === 'fulfilled' ? sbApiCountsRes.value.result ?? [] : [];
  const api24h = apiSeries.reduce(
    (acc, row) => ({
      rest: acc.rest + (row.total_rest_requests ?? 0),
      auth: acc.auth + (row.total_auth_requests ?? 0),
      realtime: acc.realtime + (row.total_realtime_requests ?? 0),
      storage: acc.storage + (row.total_storage_requests ?? 0),
    }),
    { rest: 0, auth: 0, realtime: 0, storage: 0 },
  );

  const dbSummary = sbDbSummaryRes.status === 'fulfilled' ? sbDbSummaryRes.value[0] : null;
  return {
    ok: sbDbSummaryRes.status === 'fulfilled',
    error: sbDbSummaryRes.status === 'rejected' ? String(sbDbSummaryRes.reason) : null,
    plan: sbPlan,
    project: sbProjectRes.status === 'fulfilled'
      ? {
          ref: sbProjectRes.value.ref ?? ref,
          name: sbProjectRes.value.name,
          region: sbProjectRes.value.region,
          status: sbProjectRes.value.status,
          postgresVersion: sbProjectRes.value.database?.version ?? '17',
        }
      : { ref, name: fallbackName, region: fallbackRegion, status: 'UNKNOWN', postgresVersion: '17' },
    database: {
      usedBytes: Number(dbSummary?.db_bytes ?? 0),
      limitBytes: 500 * 1024 * 1024,
      connections: Number(dbSummary?.connections ?? 0),
      cacheHitPct: Number(dbSummary?.cache_hit_pct ?? 0),
      tables: sbTablesRes.status === 'fulfilled'
        ? sbTablesRes.value.map((t) => ({
            schema: t.schema_name,
            name: t.table_name,
            totalBytes: Number(t.total_bytes),
            dataBytes: Number(t.data_bytes),
            indexBytes: Number(t.index_bytes),
            rows: Number(t.row_estimate),
          }))
        : [],
    },
    storage: {
      usedBytes: Number(dbSummary?.storage_bytes ?? 0),
      limitBytes: 1024 * 1024 * 1024,
      objectsCount: Number(dbSummary?.storage_objects ?? 0),
      buckets: sbBucketsRes.status === 'fulfilled'
        ? sbBucketsRes.value.map((b) => {
            const st = bucketUsageMap.get(b.id);
            return {
              id: b.id,
              name: b.name,
              public: b.public,
              objects: Number(st?.object_count ?? 0),
              bytes: Number(st?.total_bytes ?? 0),
            };
          })
        : [],
    },
    auth: {
      users: Number(dbSummary?.auth_users ?? 0),
      activeSessions: Number(dbSummary?.active_sessions ?? 0),
      mauLimit: 50_000,
    },
    requests: {
      totalWindow: sbApiTotalRes.status === 'fulfilled' ? Number(sbApiTotalRes.value.result?.[0]?.count ?? 0) : null,
      last24h: api24h,
      last24hTotal: api24h.rest + api24h.auth + api24h.realtime + api24h.storage,
    },
    functions: sbFunctionsRes.status === 'fulfilled'
      ? sbFunctionsRes.value.map((f) => ({
          slug: f.slug,
          status: f.status,
          version: f.version,
          updatedAt: f.updated_at,
        }))
      : [],
    limits: {
      plan: sbPlan === 'free' ? 'Free ($0/mes)' : sbPlan,
      databaseMb: 500,
      storageGb: 1,
      egressGb: 5,
      cachedEgressGb: 5,
      authMau: 50_000,
      edgeFunctionInvocationsMonth: 500_000,
      realtimeConcurrent: 200,
      inactivityPauseDays: 7,
    },
  };
}

async function buildSummary() {
  const now = new Date();
  const dayStart = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const monthStart = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const today = now.toISOString().slice(0, 10);
  const dt24h = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString();
  const dtNow = now.toISOString();

  // 1) Supabase principal (Studio Lexair) + Supabase aislada (StockDesk) en paralelo
  const [supabaseSection, stockdeskSection] = await Promise.all([
    fetchSupabaseSection(PROJECT_REF, SB_MGMT_TOKEN, 'Studio Lexair', 'us-west-2'),
    fetchSupabaseSection(STOCKDESK_REF, STOCKDESK_SB_PAT, 'StockDesk Licencias', 'us-east-1'),
  ]);

  // 2) Cloudflare (en paralelo)
  const [cfAccountRes, cfPagesRes, cfDeploysP1Res, cfDeploysP2Res, cfDomainsRes, cfD1ListRes, cfGqlRes] = await Promise.allSettled([
    cfRest<{ id: string; name: string; type: string }>(`/accounts/${CF_ACCOUNT}`),
    cfRest<{ name: string; subdomain: string; domains: string[]; latest_deployment?: { short_id: string; url: string; created_on: string; latest_stage?: { status: string } } }>(`/accounts/${CF_ACCOUNT}/pages/projects/studiolexair`),
    cfRest<Array<{ id: string; short_id: string; url: string; created_on: string; environment: string; latest_stage?: { status: string }; deployment_trigger?: { metadata?: { branch?: string; commit_hash?: string; commit_message?: string } } }>>(`/accounts/${CF_ACCOUNT}/pages/projects/studiolexair/deployments?page=1&per_page=25`),
    cfRest<Array<{ id: string; short_id: string; url: string; created_on: string; environment: string; latest_stage?: { status: string }; deployment_trigger?: { metadata?: { branch?: string; commit_hash?: string; commit_message?: string } } }>>(`/accounts/${CF_ACCOUNT}/pages/projects/studiolexair/deployments?page=2&per_page=25`),
    cfRest<Array<{ name: string; status: string; certificate_authority?: string; validation_data?: { status?: string } }>>(`/accounts/${CF_ACCOUNT}/pages/projects/studiolexair/domains`),
    cfRest<Array<{ uuid: string; name: string; created_at: string; version: string; num_tables: number; file_size: number }>>(`/accounts/${CF_ACCOUNT}/d1/database?per_page=50`),
    cfGraphql<{
      viewer?: {
        accounts?: Array<{
          d1_30d?: Array<{ dimensions: { databaseId: string }; sum: { readQueries: number; writeQueries: number; rowsRead: number; rowsWritten: number } }>;
          d1_24h?: Array<{ dimensions: { databaseId: string }; sum: { readQueries: number; writeQueries: number; rowsRead: number; rowsWritten: number } }>;
          pages_24h?: Array<{ sum: { requests: number; errors: number; subrequests: number } }>;
        }>;
      };
    }>(`{
      viewer {
        accounts(filter: {accountTag: "${CF_ACCOUNT}"}) {
          d1_30d: d1AnalyticsAdaptiveGroups(limit: 50, filter: {date_geq: "${monthStart}", date_leq: "${today}"}) {
            dimensions { databaseId }
            sum { readQueries writeQueries rowsRead rowsWritten }
          }
          d1_24h: d1AnalyticsAdaptiveGroups(limit: 50, filter: {date_geq: "${dayStart}", date_leq: "${today}"}) {
            dimensions { databaseId }
            sum { readQueries writeQueries rowsRead rowsWritten }
          }
          pages_24h: pagesFunctionsInvocationsAdaptiveGroups(limit: 10, filter: {datetime_geq: "${dt24h}", datetime_leq: "${dtNow}"}) {
            sum { requests errors subrequests }
          }
        }
      }
    }`),
  ]);

  const d1ListRaw = cfD1ListRes.status === 'fulfilled' ? cfD1ListRes.value : [];
  // Fetch per-DB details so num_tables & running_in_region are accurate (list endpoint often reports num_tables=0)
  const d1Details = await Promise.allSettled(
    d1ListRaw.map((db) =>
      cfRest<{ uuid: string; name: string; num_tables: number; file_size: number; running_in_region?: string; version: string; created_at: string }>(
        `/accounts/${CF_ACCOUNT}/d1/database/${db.uuid}`,
      ),
    ),
  );

  const gqlAccount = cfGqlRes.status === 'fulfilled' ? cfGqlRes.value.viewer?.accounts?.[0] : undefined;
  const d1Map30d = new Map((gqlAccount?.d1_30d ?? []).map((g) => [g.dimensions.databaseId, g.sum]));
  const d1Map24h = new Map((gqlAccount?.d1_24h ?? []).map((g) => [g.dimensions.databaseId, g.sum]));

  const d1Databases = d1ListRaw
    .map((base, idx) => {
      const det = d1Details[idx]?.status === 'fulfilled' ? d1Details[idx].value : null;
      const m30 = d1Map30d.get(base.uuid);
      const m24 = d1Map24h.get(base.uuid);
      return {
        uuid: base.uuid,
        name: base.name,
        version: det?.version ?? base.version,
        region: det?.running_in_region ?? 'WNAM',
        numTables: Number(det?.num_tables ?? base.num_tables ?? 0),
        fileSizeBytes: Number(det?.file_size ?? base.file_size ?? 0),
        createdAt: base.created_at,
        stats24h: {
          readQueries: Number(m24?.readQueries ?? 0),
          writeQueries: Number(m24?.writeQueries ?? 0),
          rowsRead: Number(m24?.rowsRead ?? 0),
          rowsWritten: Number(m24?.rowsWritten ?? 0),
        },
        stats30d: {
          readQueries: Number(m30?.readQueries ?? 0),
          writeQueries: Number(m30?.writeQueries ?? 0),
          rowsRead: Number(m30?.rowsRead ?? 0),
          rowsWritten: Number(m30?.rowsWritten ?? 0),
        },
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));

  const d1TotalBytes = d1Databases.reduce((s, x) => s + x.fileSizeBytes, 0);
  const d1RowsRead24h = d1Databases.reduce((s, x) => s + x.stats24h.rowsRead, 0);
  const d1RowsWritten24h = d1Databases.reduce((s, x) => s + x.stats24h.rowsWritten, 0);
  const d1Queries30d = d1Databases.reduce((s, x) => s + x.stats30d.readQueries + x.stats30d.writeQueries, 0);

  const deploys = [
    ...(cfDeploysP1Res.status === 'fulfilled' ? cfDeploysP1Res.value : []),
    ...(cfDeploysP2Res.status === 'fulfilled' ? cfDeploysP2Res.value : []),
  ];
  const monthPrefix = now.toISOString().slice(0, 7);
  const buildsThisMonth = deploys.filter((d) => d.created_on.startsWith(monthPrefix)).length;
  const pagesFn24h = (gqlAccount?.pages_24h ?? []).reduce(
    (acc, x) => ({
      requests: acc.requests + (x.sum.requests ?? 0),
      errors: acc.errors + (x.sum.errors ?? 0),
    }),
    { requests: 0, errors: 0 },
  );

  const cloudflareSection = {
    ok: cfD1ListRes.status === 'fulfilled' || cfPagesRes.status === 'fulfilled',
    error: cfD1ListRes.status === 'rejected' ? String(cfD1ListRes.reason) : null,
    account: cfAccountRes.status === 'fulfilled'
      ? { id: cfAccountRes.value.id, name: cfAccountRes.value.name, plan: cfAccountRes.value.type === 'standard' ? 'Free / Standard' : cfAccountRes.value.type }
      : { id: CF_ACCOUNT, name: 'Studio Lexair', plan: 'Free / Standard' },
    d1: {
      databases: d1Databases,
      count: d1Databases.length,
      limitCount: 10,
      totalBytes: d1TotalBytes,
      accountLimitBytes: 5 * 1024 * 1024 * 1024, // 5 GB
      perDbLimitBytes: 500 * 1024 * 1024, // 500 MB per DB on Free
      rowsRead24h: d1RowsRead24h,
      rowsReadDailyLimit: 5_000_000,
      rowsWritten24h: d1RowsWritten24h,
      rowsWrittenDailyLimit: 100_000,
      queries30d: d1Queries30d,
    },
    pages: {
      projectName: cfPagesRes.status === 'fulfilled' ? cfPagesRes.value.name : 'studiolexair',
      subdomain: cfPagesRes.status === 'fulfilled' ? cfPagesRes.value.subdomain : 'studiolexair.pages.dev',
      domains: cfDomainsRes.status === 'fulfilled'
        ? cfDomainsRes.value.map((d) => ({ name: d.name, status: d.status, ssl: d.validation_data?.status ?? 'active', ca: d.certificate_authority ?? 'google' }))
        : [],
      buildsThisMonth,
      buildsMonthlyLimit: 500,
      functionsRequests24h: pagesFn24h.requests,
      functionsErrors24h: pagesFn24h.errors,
      functionsDailyLimit: 100_000,
      recentDeployments: deploys.slice(0, 8).map((d) => ({
        shortId: d.short_id,
        url: d.url,
        createdOn: d.created_on,
        status: d.latest_stage?.status ?? 'unknown',
        branch: d.deployment_trigger?.metadata?.branch ?? 'main',
        commitHash: (d.deployment_trigger?.metadata?.commit_hash ?? '').slice(0, 7),
        commitMessage: (d.deployment_trigger?.metadata?.commit_message ?? '').split('\n')[0] ?? '',
      })),
    },
    limits: {
      plan: 'Workers & Pages Free ($0/mes)',
      pagesBandwidth: 'Ilimitado (archivos estáticos)',
      pagesStaticRequests: 'Ilimitadas',
      pagesBuildsMonth: 500,
      pagesFilesLimit: 20_000,
      pagesMaxFileMb: 25,
      pagesFunctionsReqDay: 100_000,
      d1DatabasesLimit: 10,
      d1StorageTotalGb: 5,
      d1MaxDbMb: 500,
      d1RowsReadDay: 5_000_000,
      d1RowsWrittenDay: 100_000,
    },
  };

  return {
    generatedAt: now.toISOString(),
    supabase: supabaseSection,
    stockdeskDb: stockdeskSection,
    cloudflare: cloudflareSection,
  };
}

Deno.serve(async (req) => {
  const origin = req.headers.get('origin');
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders(origin) });
  if (req.method !== 'GET') return json({ error: 'Método no permitido' }, 405, origin);

  const auth = await verifyAdmin(req);
  if (!auth.ok) return json({ error: auth.msg }, auth.status, origin);

  const url = new URL(req.url);
  const detail = url.searchParams.get('detail');

  try {
    if (detail) {
      if (detail.startsWith('pg:')) return json(await handlePgDetail(detail.slice(3)), 200, origin);
      if (detail.startsWith('sd:')) return json(await handlePgDetail(detail.slice(3), STOCKDESK_REF, STOCKDESK_SB_PAT), 200, origin);
      if (detail.startsWith('d1:')) return json(await handleD1Detail(detail.slice(3)), 200, origin);
      return json({ error: 'Detalle no soportado' }, 400, origin);
    }
    return json(await buildSummary(), 200, origin);
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : 'Error consultando infraestructura' }, 500, origin);
  }
});
