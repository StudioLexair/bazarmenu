import { useEffect, useState, type FormEvent } from 'react';
import { getSupabase } from '../lib/supabase';
import { RATE_KEY, RATE_MAX, RATE_MIN, isRate } from '../data/settings';
import { USD_REFERENCE_CUP } from '../lib/currency';

/** Campo del admin para cambiar la tasa CUP/USD de referencia que muestran /planes y la tarjeta PNG. */
export function RateEditor() {
  const sb = getSupabase();
  const [value, setValue] = useState(String(USD_REFERENCE_CUP));
  const [saved, setSaved] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    if (!sb) return;
    void sb
      .from('web_site_settings')
      .select('value')
      .eq('key', RATE_KEY)
      .maybeSingle()
      .then(({ data, error }) => {
        if (error) return setMsg({ kind: 'err', text: 'No pudimos leer la tasa actual.' });
        if (data && isRate(data.value)) {
          setValue(String(data.value));
          setSaved(data.value);
        }
      });
    // Solo al montar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sb]);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!sb) return;
    setMsg(null);
    const rate = Number(value);
    if (!isRate(rate)) return setMsg({ kind: 'err', text: `La tasa debe ser un número entero entre ${RATE_MIN} y ${RATE_MAX} CUP por USD.` });
    setBusy(true);
    const { error } = await sb.from('web_site_settings').upsert({ key: RATE_KEY, value: rate }, { onConflict: 'key' });
    setBusy(false);
    if (error) return setMsg({ kind: 'err', text: error.message });
    setSaved(rate);
    setMsg({ kind: 'ok', text: 'Tasa guardada. /planes ya muestra el nuevo valor.' });
  };

  return (
    <form className="adm-card rate-editor" onSubmit={onSubmit} noValidate>
      <h3>Tasa CUP por USD (referencia)</h3>
      <p className="adm-small adm-muted">
        Solo sirve para mostrar un precio aproximado en USD en /planes y en la tarjeta PNG. El precio oficial sigue en CUP.
        {saved !== null && <> Valor actual: <strong>{saved}</strong>.</>}
      </p>
      <div className="adm-row">
        <label>
          CUP por 1 USD
          <input inputMode="numeric" value={value} onChange={(e) => setValue(e.target.value.replace(/[^0-9]/g, ''))} aria-describedby="tasa-ayuda" />
        </label>
        <button className="btn btn--primary btn--small" type="submit" disabled={busy}>{busy ? 'Guardando…' : 'Guardar tasa'}</button>
      </div>
      <small id="tasa-ayuda" className="adm-muted">Entre {RATE_MIN} y {RATE_MAX}. Referencias: BCC 781 (oficial), mercado informal ~915.</small>
      {msg && <p className={msg.kind === 'ok' ? 'adm-ok' : 'adm-small adm-err'} role={msg.kind === 'err' ? 'alert' : 'status'}>{msg.text}</p>}
    </form>
  );
}
