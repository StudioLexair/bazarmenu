// Consulta real del historial público de disponibilidad (30 días) en web_health_checks.
import { getSupabase } from './supabase';

export interface HealthCheckRow {
  id: number;
  ok: boolean;
  avg_latency_ms: number;
  checked_projects: number;
  down_projects: string[];
  checked_at: string;
}

export interface PublicHealthSummary {
  checks: HealthCheckRow[];
  uptimePct: number;
  avgLatencyMs: number;
  lastCheckedAt: string | null;
}

export async function loadPublicHealthHistory(limit = 30): Promise<PublicHealthSummary> {
  const sb = getSupabase();
  if (!sb) return { checks: [], uptimePct: 100, avgLatencyMs: 0, lastCheckedAt: null };
  const { data, error } = await sb
    .from('web_health_checks')
    .select('id, ok, avg_latency_ms, checked_projects, down_projects, checked_at')
    .order('checked_at', { ascending: false })
    .limit(limit);
  if (error || !Array.isArray(data) || data.length === 0) {
    return { checks: [], uptimePct: 100, avgLatencyMs: 0, lastCheckedAt: null };
  }
  const checks = (data as HealthCheckRow[]).reverse();
  const okCount = checks.filter((c) => c.ok).length;
  const uptimePct = Math.round((okCount / checks.length) * 1000) / 10;
  const avgLatencyMs = Math.round(checks.reduce((s, c) => s + Number(c.avg_latency_ms || 0), 0) / checks.length);
  const lastCheckedAt = checks[checks.length - 1]?.checked_at ?? null;
  return { checks, uptimePct, avgLatencyMs, lastCheckedAt };
}
