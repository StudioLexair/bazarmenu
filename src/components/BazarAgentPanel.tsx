import { useRef, useState, type FormEvent } from 'react';
import {
  BAZ_ACTION_COSTS,
  BAZAR_STORE_STYLES,
  applyBazarPaidChanges,
  formatBaz,
  newBazarOperationId,
  publicStoreUrl,
  undoBazarOperation,
  updateBazarBusiness,
  type BazarAgentConfig,
  type BazarBusiness,
  type BazarProduct,
  type BazarStoreStyle,
} from '../lib/bazar';
import { agentPlanExecution, buildAgentPlan, enhanceTextWithUserApi, type AgentExecution, type AgentPlan } from '../lib/bazarAgent';
import { formatCup } from '../lib/formatCup';
import { BazarTokenLabel } from './BazarTokenLabel';
import { BazarIcon as Icon } from './BazarIcon';

/**
 * Agent flow: diagnosis → proposal → owner approval → atomic execution → record.
 * - Writing a prompt or tapping a chip only builds a proposal locally: nothing changes and nothing is charged.
 * - "Aprobar" sends ONE server transaction (change + BAZ debit). If it fails, nothing is applied or charged.
 * - The operation id is fixed when the proposal is created, so a retry after an uncertain failure never charges twice.
 * - An applied proposal can be undone once (compensation); the BAZ of the operation are not refunded.
 */
type ProposalStatus = 'propuesta' | 'aplicando' | 'aplicada' | 'descartada' | 'error' | 'caducada' | 'deshecha';

interface Proposal {
  plan: AgentPlan;
  execution: AgentExecution | null;
  operationId: string;
  undoOperationId: string;
  status: ProposalStatus;
  insufficientBaz?: boolean;
  error?: string;
  chargedBaz?: number;
  undoAvailable?: boolean;
  undoing?: boolean;
}

interface ChatTurn {
  id: string;
  role: 'user' | 'agent';
  text: string;
  proposal?: Proposal;
  extraNote?: string;
}

let turnSeq = 0;
const nextTurnId = (prefix: string) => `${prefix}-${Date.now()}-${++turnSeq}`;

export function BazarAgentPanel({
  biz,
  products,
  onBusinessUpdated,
  onReloadStore,
  onFlash,
  onGoRecharge,
}: {
  biz: BazarBusiness;
  products: BazarProduct[];
  onBusinessUpdated: (updated: BazarBusiness) => void;
  onReloadStore: (bizId: string) => Promise<void>;
  onFlash: (kind: 'ok' | 'err', text: string) => void;
  onGoRecharge: () => void;
}) {
  const bazBalance = Math.max(0, Number(biz.baz_credits ?? 0));
  const currentStyle: BazarStoreStyle = biz.store_style || 'clasico';
  const [input, setInput] = useState('');
  // Synchronous guard: one server call per proposal at a time, even with double clicks.
  const busy = useRef(new Set<string>());

  const [apiCfgOpen, setApiCfgOpen] = useState(false);
  const [apiEndpoint, setApiEndpoint] = useState(biz.agent_config_json?.api_endpoint || '');
  const [apiModel, setApiModel] = useState(biz.agent_config_json?.api_model || 'gpt-4o-mini');
  const [apiKey, setApiKey] = useState(biz.agent_config_json?.api_key || '');

  const [turns, setTurns] = useState<ChatTurn[]>([
    {
      id: 'welcome-agent',
      role: 'agent',
      text:
        `Hola, ${biz.name}. ¿Qué cambiamos hoy en tu tienda? Te mostraré una propuesta y solo se aplica si la apruebas.`,
    },
  ]);

  const patchProposal = (turnId: string, patch: Partial<Proposal>) => {
    setTurns((prev) => prev.map((t) => (t.id === turnId && t.proposal ? { ...t, proposal: { ...t.proposal, ...patch } } : t)));
  };

  /** Diagnosis + proposal only. Never writes to the database and never charges. */
  const sendPrompt = (rawPrompt: string) => {
    const clean = rawPrompt.trim();
    if (!clean) return;
    const plan = buildAgentPlan(clean, biz, products);
    const execution = plan.costBaz > 0 ? agentPlanExecution(plan, biz) : null;
    const agentTurnId = nextTurnId('a');
    setInput('');
    setTurns((prev) => [
      ...prev,
      { id: nextTurnId('u'), role: 'user', text: clean },
      {
        id: agentTurnId,
        role: 'agent',
        text: plan.reply,
        proposal: { plan, execution, operationId: newBazarOperationId(), undoOperationId: newBazarOperationId(), status: 'propuesta' },
      },
    ]);
    if (apiKey.trim() && apiEndpoint.trim()) {
      // Optional advice arrives independently; it never delays the proposal or the next prompt.
      void enhanceTextWithUserApi(
        `Tienda: ${biz.name} (${biz.categories[0] || 'General'}). Solicitud del dueño: ${clean}`,
        { api_endpoint: apiEndpoint, api_model: apiModel, api_key: apiKey }, biz.id,
      ).then((extraNote) => setTurns((prev) => prev.map((turn) => turn.id === agentTurnId
        ? { ...turn, extraNote: extraNote || 'El proveedor externo no está disponible; la propuesta del motor incluido sigue vigente.' }
        : turn)));
    }
  };

  /** Owner approval: one atomic server transaction (change + debit), idempotent by the proposal's operation id. */
  const approve = async (turnId: string, proposal: Proposal) => {
    const { plan, execution } = proposal;
    if (!execution || busy.current.has(turnId) || !(proposal.status === 'propuesta' || proposal.status === 'error')) return;
    if (bazBalance < plan.costBaz && proposal.status === 'propuesta') {
      patchProposal(turnId, { insufficientBaz: true });
      onFlash('err', `Necesitas ${plan.costBaz} BAZ (tienes ${formatBaz(bazBalance)}). No se aplicó ningún cambio.`);
      return;
    }
    busy.current.add(turnId);
    patchProposal(turnId, { status: 'aplicando', error: undefined, insufficientBaz: false });
    try {
      const result = await applyBazarPaidChanges(biz.id, execution.action, proposal.operationId, execution.changes, plan.title);
      const latestBiz = result.business ? { ...biz, ...result.business } : biz;
      onBusinessUpdated(latestBiz);
      if (execution.changes.products?.length) await onReloadStore(biz.id);
      patchProposal(turnId, { status: 'aplicada', chargedBaz: result.costBaz, undoAvailable: result.undoAvailable });
      onFlash('ok', `${plan.doneText} (-${result.costBaz} BAZ)`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'No se pudo aplicar la propuesta.';
      const stale = /cambi[óo] desde la propuesta/i.test(msg);
      patchProposal(turnId, { status: stale ? 'caducada' : 'error', error: msg });
      onFlash('err', msg);
    } finally {
      busy.current.delete(turnId);
    }
  };

  const discard = (turnId: string, proposal: Proposal) => {
    if (busy.current.has(turnId) || proposal.status !== 'propuesta') return;
    patchProposal(turnId, { status: 'descartada' });
  };

  /** Compensation: restores the previous values once. The BAZ of the operation are not refunded. */
  const undo = async (turnId: string, proposal: Proposal) => {
    if (busy.current.has(turnId) || proposal.status !== 'aplicada' || !proposal.undoAvailable) return;
    busy.current.add(turnId);
    patchProposal(turnId, { undoing: true });
    try {
      const business = await undoBazarOperation(biz.id, proposal.operationId, proposal.undoOperationId);
      if (business) onBusinessUpdated({ ...biz, ...business });
      if (proposal.execution?.changes.products?.length) await onReloadStore(biz.id);
      patchProposal(turnId, { status: 'deshecha', undoing: false });
      onFlash('ok', 'Cambios revertidos. Los BAZ de la operación no se devuelven.');
    } catch (err) {
      patchProposal(turnId, { undoing: false });
      onFlash('err', err instanceof Error ? err.message : 'No pudimos deshacer la operación.');
    } finally {
      busy.current.delete(turnId);
    }
  };

  const handleFormSubmit = (e: FormEvent) => {
    e.preventDefault();
    sendPrompt(input);
  };

  const handleSaveApiConfig = async () => {
    try {
      const cfg: BazarAgentConfig = {
        ...(biz.agent_config_json ?? {}),
        api_endpoint: apiEndpoint.trim(),
        api_model: apiModel.trim() || 'gpt-4o-mini',
        api_key: apiKey.trim(),
      };
      const updated = await updateBazarBusiness(biz.id, { agent_config_json: cfg });
      onBusinessUpdated(updated);
      onFlash('ok', 'Configuración privada de API guardada.');
    } catch (err) {
      onFlash('err', err instanceof Error ? err.message : 'No pudimos guardar esa configuración.');
    }
  };

  const quickActions = [
    { label: 'Estilo Shein + Lista', prompt: 'Estilo Shein con: Blusa satinada 3200, Jeans wide leg 6800, Tenis urbanos 5400' },
    { label: 'Diseño Temu', prompt: 'Cambiar mi vitrina a estilo Temu' },
    { label: 'Diseño Amazon', prompt: 'Cambiar mi vitrina a estilo Amazon' },
    { label: 'Subir precios 10%', prompt: 'Sube 10% a todos los productos' },
    { label: 'Auditar tienda', prompt: 'Auditar y mejorar perfil del negocio' },
    { label: 'Promo WhatsApp', prompt: 'Generar promo y cintillo para WhatsApp' },
    { label: 'Revisar stock', prompt: 'Revisar mi stock e inventario' },
  ];

  return (
    <div className="bazar-panel-section bazar-agent-v21">
      {/* Cabecera Modo Agente + Billetera BAZ */}
      <div className="bazar-panel-card bazar-agent-headcard">
        <div className="bazar-agent-headcard__top">
          <div>
            <span className="bazar-agent-pro-pill"><Icon name="sparkle" size={14}/> TU ASISTENTE</span>
            <h2>Tu próxima idea, en tu tienda.</h2>
            <p className="bazar-muted-note">
              Elige un estilo o cuéntame qué necesitas.
            </p>
          </div>
          <div className="bazar-agent-walletbox">
            <BazarTokenLabel code="BAZ" size={28}/>
            <strong>{bazBalance.toLocaleString('es-ES', { maximumFractionDigits: 2 })}</strong>
            <button type="button" className="btn btn--ghost btn--small" onClick={onGoRecharge}>
              Mi billetera
            </button>
          </div>
        </div>

        {/* Selector rápido de Estilo de Vitrina */}
        <div className="bazar-style-strip" aria-label="Estilos visuales de tienda">
          {BAZAR_STORE_STYLES.map((st) => {
            const active = currentStyle === st.id;
            return (
              <button
                key={st.id}
                type="button"
                className={`bazar-style-card ${active ? 'is-active' : ''}`}
                onClick={() => sendPrompt(`Cambiar mi vitrina a estilo ${st.id}`)}
              >
                <span className="bazar-style-card__dot" style={{ background: st.accent }} />
                <div>
                  <strong>{st.label}</strong>
                  <small>{active ? <><Icon name="check" size={14}/> Activo</> : <>{BAZ_ACTION_COSTS.agent_style} <BazarTokenLabel code="BAZ" size={16}/></>}</small>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Hilo Conversacional */}
      <div className="bazar-panel-card bazar-agent-chat">
        <div className="bazar-agent-quickchips">
          {quickActions.map((qa) => (
            <button
              key={qa.label}
              type="button"
              className="bazar-tag-chip"
              onClick={() => sendPrompt(qa.prompt)}
            >
              <Icon name="sparkle" size={12} />
              <span>{qa.label}</span>
            </button>
          ))}
        </div>

        <div className="bazar-agent-thread">
          {turns.map((turn) => (
            <div key={turn.id} className={`bazar-agent-msg is-${turn.role}`}>
              <div className="bazar-agent-bubble">
                <p style={{ whiteSpace: 'pre-line', margin: 0 }}>{turn.text}</p>
                {turn.extraNote && (
                  <div className="bazar-agent-extra">
                    <strong>Sugerencia adicional (tu API):</strong>
                    <p style={{ margin: '4px 0 0', whiteSpace: 'pre-line' }}>{turn.extraNote}</p>
                  </div>
                )}

                {turn.proposal && turn.proposal.plan.costBaz > 0 && (() => { const pr = turn.proposal; if (!pr) return null; const plan = pr.plan; return (
                  <div className="bazar-agent-plancard">
                    <div className="bazar-agent-plancard__head">
                      <strong>{plan.title}</strong>
                      <span className="bazar-pill-sky">{pr.execution ? `${plan.costBaz} BAZ` : 'Sin coste'}</span>
                    </div>

                    {plan.draftProducts && plan.draftProducts.length > 0 && (
                      <ul className="bazar-agent-previewlist">
                        {plan.draftProducts.map((dp, i) => (
                          <li key={i}>
                            <span>{dp.title} <small>({dp.bazar_category})</small></span>
                            <strong>{formatCup(dp.price_cup)}</strong>
                          </li>
                        ))}
                      </ul>
                    )}

                    {plan.priceChanges && plan.priceChanges.length > 0 && (
                      <ul className="bazar-agent-previewlist">
                        {plan.priceChanges.slice(0, 8).map((pc) => (
                          <li key={pc.id}>
                            <span>{pc.title}</span>
                            <strong>{formatCup(pc.oldPrice)} → {formatCup(pc.newPrice)}</strong>
                          </li>
                        ))}
                      </ul>
                    )}

                    {plan.businessPatch && Object.keys(plan.businessPatch).length > 0 && (
                      <div className="bazar-agent-auditbox">
                        {plan.businessPatch.description && <p><strong>Descripción:</strong> {plan.businessPatch.description}</p>}
                        {plan.businessPatch.specialty_badge && <p><strong>Especialidad:</strong> {plan.businessPatch.specialty_badge}</p>}
                        {plan.businessPatch.marquee_text && <p><strong>Cintillo:</strong> {plan.businessPatch.marquee_text}</p>}
                      </div>
                    )}

                    {plan.promoCopy && (
                      <div className="bazar-agent-auditbox">
                        <p><strong>Cintillo propuesto:</strong> {plan.promoCopy.marquee}</p>
                        <p style={{ whiteSpace: 'pre-line' }}><strong>Estado WhatsApp:</strong> {plan.promoCopy.whatsappStatus}</p>
                        {pr.status === 'aplicada' && (
                          <button
                            type="button"
                            className="btn btn--ghost btn--small"
                            onClick={() => {
                              const text = plan.promoCopy?.whatsappStatus ?? '';
                              navigator.clipboard?.writeText(text).then(
                                () => onFlash('ok', 'Texto de WhatsApp copiado al portapapeles.'),
                                () => onFlash('err', 'No se pudo copiar; selecciona el texto y cópialo manualmente.'),
                              );
                            }}
                          >
                            <Icon name="copy" size={13} /> Copiar WhatsApp
                          </button>
                        )}
                      </div>
                    )}

                    {plan.stockReport && (
                      <div className="bazar-agent-auditbox">
                        <p>
                          Agotados: <strong>{plan.stockReport.outOfStock.length}</strong> · Stock bajo:{' '}
                          <strong>{plan.stockReport.lowStock.length}</strong> · Ilimitados:{' '}
                          <strong>{plan.stockReport.unlimited}</strong>
                        </p>
                      </div>
                    )}

                    <div className="bazar-agent-plancard__actions" data-status={pr.status}>
                      {pr.status === 'propuesta' && !pr.execution && (
                        <span className="bazar-pill-sky">Solo diagnóstico · sin coste</span>
                      )}
                      {pr.status === 'propuesta' && pr.execution && pr.insufficientBaz && (
                        <button type="button" className="btn bazar-btn-sky btn--small" onClick={onGoRecharge}>
                          Comprar BAZ ({plan.costBaz} BAZ)
                        </button>
                      )}
                      {(pr.status === 'propuesta' || pr.status === 'error') && pr.execution && !pr.insufficientBaz && (
                        <button type="button" className="btn bazar-btn-sky btn--small" onClick={() => void approve(turn.id, pr)}>
                          {pr.status === 'error' ? `Reintentar (${plan.costBaz} BAZ)` : `Aprobar y aplicar (${plan.costBaz} BAZ)`}
                        </button>
                      )}
                      {pr.status === 'propuesta' && pr.execution && (
                        <button type="button" className="btn btn--ghost btn--small" onClick={() => discard(turn.id, pr)}>
                          Descartar
                        </button>
                      )}
                      {pr.status === 'aplicando' && <span className="bazar-pill-sky" role="status">Aplicando…</span>}
                      {pr.status === 'descartada' && <span className="bazar-muted-note">Propuesta descartada. No se cambió nada ni se cobró.</span>}
                      {pr.status === 'caducada' && (
                        <span className="bazar-muted-note">Tu tienda cambió desde esta propuesta. No se aplicó ni se cobró; pide una nueva.</span>
                      )}
                      {pr.status === 'error' && pr.error && <span className="bazar-muted-note" role="alert">{pr.error}</span>}
                      {pr.status === 'aplicada' && (
                        <>
                          <span className="bazar-pill-green">Aplicado · -{pr.chargedBaz ?? plan.costBaz} BAZ</span>
                          <a href={publicStoreUrl(biz)} target="_blank" rel="noopener noreferrer" className="btn btn--ghost btn--small">
                            Ver tienda actualizada <Icon name="external" size={12} />
                          </a>
                          {pr.undoAvailable && (
                            <button type="button" className="btn btn--ghost btn--small" disabled={pr.undoing} onClick={() => void undo(turn.id, pr)}>
                              {pr.undoing ? 'Deshaciendo…' : 'Deshacer (sin reembolso de BAZ)'}
                            </button>
                          )}
                        </>
                      )}
                      {pr.status === 'deshecha' && <span className="bazar-muted-note">Cambios revertidos. Los BAZ de la operación no se devuelven.</span>}
                    </div>
                    {pr.status === 'aplicada' && plan.doneText && <p className="bazar-muted-note" role="status">{plan.doneText}</p>}
                  </div>
                ); })()}

                {turn.proposal?.plan.suggestions && (
                  <div className="bazar-agent-suggestions">
                    {turn.proposal.plan.suggestions.map((sg) => (
                      <button key={sg} type="button" onClick={() => sendPrompt(sg)}>
                        {sg}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>

        <form onSubmit={handleFormSubmit} className="bazar-agent-composer">
          <textarea
            rows={2}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ej. Estilo Shein con: Blusa lino 3200, Pantalón cargo 4800, Tenis blancos 6200..."
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                sendPrompt(input);
              }
            }}
          />
          <button type="submit" className="btn bazar-btn-sky" disabled={!input.trim()}>
            <Icon name="send" size={15} /> Enviar
          </button>
        </form>
      </div>

      {/* Configuración avanzada opcional de API Key propia */}
      <div className="bazar-panel-card">
        <button
          type="button"
          className="bazar-panel-accordion__trigger"
          onClick={() => setApiCfgOpen((o) => !o)}
        >
          <span className="bazar-panel-accordion__lbl">
            <Icon name="key" size={16} />
            <span>Conectar tu propia API Key (opcional avanzado)</span>
          </span>
          <span className={`bazar-panel-accordion__chev ${apiCfgOpen ? 'is-open' : ''}`}>
            <Icon name="chevronDown" size={15} />
          </span>
        </button>

        {apiCfgOpen && (
          <div className="bazar-form" style={{ marginTop: 12 }}>
            <p className="bazar-muted-note">
              El motor incluido funciona sin API externa. Puedes conectar una clave compatible con OpenAI de OpenAI, Groq, DeepSeek, Mistral, OpenRouter, Together, Fireworks o Gemini. Se guarda de forma privada y las llamadas pasan por un proxy autenticado; nunca bloquean la ejecución local.
            </p>
            <div className="bazar-field-row">
              <div className="bazar-field">
                <label>Endpoint compatible (OpenAI / Groq / OpenRouter)</label>
                <input
                  type="url"
                  value={apiEndpoint}
                  onChange={(e) => setApiEndpoint(e.target.value)}
                  placeholder="https://api.openai.com/v1/chat/completions"
                />
              </div>
              <div className="bazar-field">
                <label>Modelo</label>
                <input
                  type="text"
                  value={apiModel}
                  onChange={(e) => setApiModel(e.target.value)}
                  placeholder="gpt-4o-mini"
                />
              </div>
            </div>
            <div className="bazar-field">
              <label>Tu API Key / Token Bearer</label>
              <input
                type="password"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder="sk-..."
              />
            </div>
            <div className="bazar-form-actions">
              <button type="button" className="btn bazar-btn-sky btn--small" onClick={() => void handleSaveApiConfig()}>
                Guardar configuración opcional
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
