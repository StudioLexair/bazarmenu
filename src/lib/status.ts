// Monitor de estado con mediciones reales hechas desde el navegador en el momento de la consulta.
// No es un historial de disponibilidad ni un acuerdo de nivel de servicio.

export type Nivel = 'ok' | 'aviso' | 'error';

export interface Indicador {
  id: string;
  label: string;
  valor: string;
  nivel: Nivel;
}

export interface MedicionEstado {
  https: boolean;
  manifest: boolean;
  swRegistrado: boolean;
  cacheListas: boolean;
  /** Milisegundos que tardó la base en responder. null si no respondió. */
  baseMs: number | null;
}

export function indicadores(m: MedicionEstado): Indicador[] {
  const offline = m.swRegistrado && m.cacheListas;
  return [
    {
      id: 'https',
      label: 'Conexión segura (HTTPS)',
      valor: m.https ? 'Activa' : 'No activa. Normal en pruebas locales.',
      nivel: m.https ? 'ok' : 'aviso',
    },
    {
      id: 'pwa',
      label: 'Instalable como app',
      valor: m.manifest ? 'Manifiesto de la app presente' : 'Falta el manifiesto',
      nivel: m.manifest ? 'ok' : 'error',
    },
    {
      id: 'offline',
      label: 'Funciona sin conexión',
      valor: offline ? 'Servicio activo y copia guardada' : 'Pendiente. Recarga la página una vez con conexión.',
      nivel: offline ? 'ok' : 'aviso',
    },
    {
      id: 'base',
      label: 'Base de datos',
      valor: m.baseMs === null ? 'No respondió desde este navegador' : `Respondió en ${m.baseMs} ms`,
      nivel: m.baseMs === null ? 'error' : m.baseMs > 2000 ? 'aviso' : 'ok',
    },
  ];
}

/** Mide cuánto tarda la base en responder. Cualquier respuesta por debajo de 500 cuenta como respuesta. */
export async function medirBase(url: string, apiKey: string, timeoutMs = 4000, fetchFn: typeof fetch = fetch): Promise<number | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const inicio = Date.now();
  try {
    const res = await fetchFn(url, { headers: { apikey: apiKey }, signal: controller.signal, cache: 'no-store' });
    return res.status < 500 ? Date.now() - inicio : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
