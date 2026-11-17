// Editor de rangos y comisiones por cliente (5 niveles oficiales, sin añadir rangos extra).
// Incluye historial Deshacer paso a paso, Descartar y vista previa de escala en vivo.
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { formatCup } from '../data/repo';
import { useAmbassadorTiers } from '../data/settings';
import { Icon } from '../components/Icon';
import { CupMoneyIcon, RankEmblem, cumulativeCommissionCup } from '../components/RankBadge';
import { logAdminAction } from '../lib/audit';
import {
  AMBASSADOR_TIERS,
  TIER_CUP_MAX,
  TIER_CUP_MIN,
  TIER_MIN_PAID_MAX,
  cloneDefaultTiers,
  isAmbassadorTierList,
  saveAmbassadorTiers,
  type Tier,
} from '../lib/ambassadors';

function cloneList(list: Tier[]): Tier[] {
  return list.map((t) => ({ ...t }));
}

function sameTiers(a: Tier[], b: Tier[]): boolean {
  if (a.length !== b.length) return false;
  return a.every(
    (t, i) => t.rank === b[i]?.rank && t.name === b[i]?.name && t.minPaid === b[i]?.minPaid && t.cup === b[i]?.cup,
  );
}

export function RankTiersEditor() {
  const liveTiers = useAmbassadorTiers();
  const [draft, setDraft] = useState<Tier[]>(() => cloneList(liveTiers));
  const [history, setHistory] = useState<Tier[][]>([]);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const activeFieldRef = useRef<string | null>(null);

  useEffect(() => {
    if (!dirty) {
      setDraft(cloneList(liveTiers));
      setHistory([]);
      activeFieldRef.current = null;
    }
  }, [liveTiers, dirty]);

  const valid = useMemo(() => isAmbassadorTierList(draft), [draft]);
  const topThreshold = draft[draft.length - 1]?.minPaid ?? 15;
  const maxTierCup = draft[draft.length - 1]?.cup ?? 10000;
  const totalAtMax = useMemo(
    () => (valid ? cumulativeCommissionCup(topThreshold, draft) : null),
    [draft, topThreshold, valid],
  );
  const hasUnsaved = useMemo(() => dirty && !sameTiers(draft, liveTiers), [dirty, draft, liveTiers]);

  const pushHistory = (snapshot: Tier[]) => {
    setHistory((prev) => [...prev.slice(-29), cloneList(snapshot)]);
  };

  const patch = (index: number, fields: Partial<Tier>, fieldKey: string) => {
    setDirty(true);
    setMsg(null);
    setDraft((prev) => {
      if (activeFieldRef.current !== fieldKey) {
        pushHistory(prev);
        activeFieldRef.current = fieldKey;
      }
      return prev.map((t, i) => (i === index ? { ...t, ...fields, rank: i + 1 } : t));
    });
  };

  const applyDouble = () => {
    activeFieldRef.current = null;
    setDirty(true);
    setMsg(null);
    setDraft((prev) => {
      pushHistory(prev);
      return prev.map((t) => ({
        ...t,
        cup: Math.min(TIER_CUP_MAX, Math.max(TIER_CUP_MIN, Math.round(t.cup * 2))),
      }));
    });
  };

  const resetOfficial = () => {
    activeFieldRef.current = null;
    const base = cloneDefaultTiers();
    setDirty(true);
    setMsg(null);
    setDraft((prev) => {
      if (!sameTiers(prev, base)) pushHistory(prev);
      return base;
    });
  };

  const undo = () => {
    activeFieldRef.current = null;
    setMsg(null);
    setHistory((prev) => {
      if (prev.length === 0) return prev;
      const last = prev[prev.length - 1];
      const nextHist = prev.slice(0, -1);
      setDraft(cloneList(last));
      setDirty(!sameTiers(last, liveTiers));
      return nextHist;
    });
  };

  const discard = () => {
    activeFieldRef.current = null;
    setDraft(cloneList(liveTiers));
    setHistory([]);
    setDirty(false);
    setMsg({ kind: 'ok', text: 'Se restauró la escala guardada actualmente.' });
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setMsg(null);
    if (!isAmbassadorTierList(draft)) {
      setMsg({
        kind: 'err',
        text: `Revisa la escala: 5 nombres válidos (2–40 letras), mínimos ascendentes (0 para Inicial, máx ${TIER_MIN_PAID_MAX}) y comisiones entre ${formatCup(TIER_CUP_MIN)} y ${formatCup(TIER_CUP_MAX)}.`,
      });
      return;
    }
    setBusy(true);
    try {
      const saved = await saveAmbassadorTiers(draft);
      void logAdminAction('embajadores', 'guardar_rangos', saved.map((t) => `${t.rank}:${t.cup}`).join(', '));
      setDraft(cloneList(saved));
      setHistory([]);
      activeFieldRef.current = null;
      setDirty(false);
      setMsg({
        kind: 'ok',
        text: 'Escala de rangos guardada en vivo. Ya aplica en la web pública y al aprobar nuevos pagos.',
      });
    } catch (err) {
      setMsg({
        kind: 'err',
        text: err instanceof Error ? err.message : 'No pudimos guardar los rangos.',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="adm-tier-editor" onSubmit={onSubmit} noValidate>
      <div className="adm-tier-editor__head">
        <div>
          <div className="adm-tier-editor__title-row">
            <h3>Escala oficial de 5 rangos y comisiones (CUP)</h3>
            {hasUnsaved && <span className="adm-pill-warn">Cambios sin guardar</span>}
          </div>
          <p className="adm-small adm-muted">
            Edita el nombre, los clientes necesarios y el pago por cliente de los 5 rangos oficiales.
            Las comisiones ya aprobadas en el historial conservan su importe; cada nuevo pago usará esta escala.
          </p>
        </div>
        <div className="adm-tier-editor__presets">
          <button
            type="button"
            className="btn btn--ghost btn--small"
            onClick={undo}
            disabled={history.length === 0 || busy}
            title="Volver al cambio anterior"
          >
            <Icon name="undo" size={15} /> Deshacer{history.length > 0 ? ` (${history.length})` : ''}
          </button>
          <button type="button" className="btn btn--ghost btn--small" onClick={applyDouble} disabled={busy}>
            Multiplicar x2 actual
          </button>
          <button type="button" className="btn btn--ghost btn--small" onClick={resetOfficial} disabled={busy}>
            Escala base (6.000–10.000 CUP)
          </button>
          {hasUnsaved && (
            <button type="button" className="btn btn--ghost btn--small" onClick={discard} disabled={busy}>
              Descartar
            </button>
          )}
        </div>
      </div>

      <div className="adm-tier-grid">
        {draft.map((t, i) => {
          const next = draft[i + 1];
          const rangeText = next && next.minPaid > t.minPaid
            ? `${t.minPaid}–${next.minPaid - 1} clientes`
            : `${t.minPaid}+ clientes`;
          const stepFallback = AMBASSADOR_TIERS[i]?.cup ?? 6000;
          const formattedCup = Number.isFinite(t.cup) ? formatCup(Math.max(0, Math.round(t.cup))) : '-';
          return (
            <div key={t.rank} className="adm-tier-row">
              <div className="adm-tier-row__badge">
                <RankEmblem rank={t.rank} size={38} />
                <div>
                  <strong>Rango {t.rank}</strong>
                  <span className="adm-small adm-muted">{rangeText}</span>
                </div>
              </div>

              <label className="field">
                <span>Nombre del rango</span>
                <input
                  value={t.name}
                  maxLength={40}
                  aria-label={`Nombre del rango ${t.rank}`}
                  onChange={(e) => patch(i, { name: e.target.value }, `name-${i}`)}
                  onBlur={() => { activeFieldRef.current = null; }}
                  required
                />
              </label>

              <label className="field">
                <span>Clientes mínimos</span>
                <input
                  type="number"
                  min={i === 0 ? 0 : (draft[i - 1]?.minPaid ?? 0) + 1}
                  max={TIER_MIN_PAID_MAX}
                  step={1}
                  disabled={i === 0}
                  value={t.minPaid}
                  aria-label={`Clientes mínimos para rango ${t.rank}`}
                  onChange={(e) => patch(i, { minPaid: Number(e.target.value) }, `min-${i}`)}
                  onBlur={() => { activeFieldRef.current = null; }}
                  required
                />
              </label>

              <label className="field">
                <span className="adm-tier-row__cup-head">
                  <span>Pago por cliente</span>
                  <strong className="adm-tier-cup-pill">{formattedCup}</strong>
                </span>
                <input
                  type="number"
                  min={TIER_CUP_MIN}
                  max={TIER_CUP_MAX}
                  step={500}
                  value={t.cup}
                  placeholder={String(stepFallback)}
                  aria-label={`Comisión en CUP para rango ${t.rank}`}
                  onChange={(e) => patch(i, { cup: Number(e.target.value) }, `cup-${i}`)}
                  onBlur={() => { activeFieldRef.current = null; }}
                  required
                />
              </label>
            </div>
          );
        })}
      </div>

      <div className="adm-tier-preview" role="region" aria-label="Vista previa de ganancias">
        <CupMoneyIcon size={20} />
        <div>
          {valid && totalAtMax !== null ? (
            <>
              <strong>Tope Máximo Élite: {formatCup(maxTierCup)} por cliente</strong>
              <p className="adm-small adm-muted">
                Un embajador que alcance {topThreshold} clientes pagados habrá acumulado {formatCup(totalAtMax)} en total.
              </p>
            </>
          ) : (
            <p className="adm-small adm-err">
              Verifica que cada mínimo sea mayor que el rango anterior y que las comisiones estén entre {formatCup(TIER_CUP_MIN)} y {formatCup(TIER_CUP_MAX)}.
            </p>
          )}
        </div>
        <button className="btn btn--primary" type="submit" disabled={busy || !valid}>
          {busy ? 'Guardando…' : hasUnsaved ? 'Guardar rangos en vivo' : 'Guardar rangos'}
        </button>
      </div>

      {msg && (
        <p className={msg.kind === 'ok' ? 'adm-ok' : 'config__error'} role={msg.kind === 'err' ? 'alert' : 'status'}>
          {msg.text}
        </p>
      )}
    </form>
  );
}
