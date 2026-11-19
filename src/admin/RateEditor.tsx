import { useEffect, useState, type FormEvent } from 'react';
import { getSupabase } from '../lib/supabase';
import { writeCache } from '../lib/cache';
import { MLC_KEY, MLC_MAX, RATE_KEY, RATE_MAX, RATE_MIN, USD_RATE_EVENT, isMlcRate, isRate } from '../data/settings';
import { USD_REFERENCE_CUP } from '../lib/currency';

/** Tasas de referencia CUP por USD y CUP por MLC que muestran /planes y las tarjetas PNG. Se cambian desde el admin. */
export function RateEditor() {
  const sb = getSupabase();
  const [usd, setUsd] = useState(String(USD_REFERENCE_CUP));
  const [mlc, setMlc] = useState('');
  const [savedUsd, setSavedUsd] = useState<number | null>(null);
  const [savedMlc, setSavedMlc] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    if (!sb) return;
    void sb
      .from('web_site_settings')
      .select('key, value')
      .in('key', [RATE_KEY, MLC_KEY])
      .then(({ data, error }) => {
        if (error) return setMsg({ kind: 'err', text: 'No pudimos leer las tasas actuales.' });
        for (const row of data ?? []) {
          if (row.key === RATE_KEY && isRate(row.value)) {
            setUsd(String(row.value));
            setSavedUsd(row.value);
          }
          if (row.key === MLC_KEY && isMlcRate(row.value)) {
            setMlc(String(row.value));
            setSavedMlc(row.value);
          }
        }
      });
    // Solo al montar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sb]);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!sb) return;
    setMsg(null);
    const usdRate = Number(usd);
    if (!isRate(usdRate)) return setMsg({ kind: 'err', text: `La tasa USD debe ser un número entero entre ${RATE_MIN} y ${RATE_MAX} CUP por USD.` });
    const hasMlc = mlc.trim() !== '';
    const mlcRate = Number(mlc);
    if (hasMlc && !isMlcRate(mlcRate)) return setMsg({ kind: 'err', text: `La tasa MLC debe ser un número entero entre ${RATE_MIN} y ${MLC_MAX} CUP por MLC.` });

    setBusy(true);
    const rows = [{ key: RATE_KEY, value: usdRate }, ...(hasMlc ? [{ key: MLC_KEY, value: mlcRate }] : [])];
    const { error } = await sb.from('web_site_settings').upsert(rows, { onConflict: 'key' });
    setBusy(false);
    if (error) return setMsg({ kind: 'err', text: error.message });
    setSavedUsd(usdRate);
    writeCache('web_usd_rate', usdRate);
    window.dispatchEvent(new CustomEvent(USD_RATE_EVENT, { detail: usdRate }));
    if (hasMlc) setSavedMlc(mlcRate);
    setMsg({ kind: 'ok', text: 'Tasas guardadas. /planes y /stockdesk ya muestran los nuevos valores.' });
  };

  return (
    <form className="adm-card rate-editor" onSubmit={onSubmit} noValidate>
      <h3>Tasas de referencia (CUP por USD y por MLC)</h3>
      <p className="adm-small adm-muted">
        Solo sirven para mostrar un precio aproximado en USD o MLC en /planes y en la tarjeta PNG. El precio oficial sigue en CUP.
        {savedUsd !== null && <> USD actual: <strong>{savedUsd}</strong>.</>}
        {savedMlc !== null ? <> MLC actual: <strong>{savedMlc}</strong>.</> : <> MLC: sin configurar; el botón MLC permanece deshabilitado.</>}
      </p>
      <div className="adm-row">
        <label>
          CUP por 1 USD
          <input inputMode="numeric" value={usd} onChange={(e) => setUsd(e.target.value.replace(/[^0-9]/g, ''))} aria-describedby="tasa-usd-ayuda" />
        </label>
        <label>
          CUP por 1 MLC (opcional)
          <input inputMode="numeric" value={mlc} onChange={(e) => setMlc(e.target.value.replace(/[^0-9]/g, ''))} aria-describedby="tasa-mlc-ayuda" placeholder="Sin configurar" />
        </label>
        <button className="btn btn--primary btn--small" type="submit" disabled={busy}>{busy ? 'Guardando…' : 'Guardar tasas'}</button>
      </div>
      <small id="tasa-usd-ayuda" className="adm-muted">USD: entre {RATE_MIN} y {RATE_MAX}. Referencias: BCC 781 (oficial), mercado informal ~915.</small>
      <small id="tasa-mlc-ayuda" className="adm-muted"> MLC: entre {RATE_MIN} y {MLC_MAX}. Déjalo vacío para no cambiar su valor actual.</small>
      {msg && <p className={msg.kind === 'ok' ? 'adm-ok' : 'adm-small adm-err'} role={msg.kind === 'err' ? 'alert' : 'status'}>{msg.text}</p>}
    </form>
  );
}
