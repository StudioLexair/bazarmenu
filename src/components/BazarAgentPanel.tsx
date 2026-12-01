import { useRef, useState, type FormEvent } from 'react';
import {
  BAZ_ACTION_COSTS,
  BAZAR_STORE_STYLES,
  consumeBazarBaz,
  formatBaz,
  publicStoreUrl,
  saveBazarProduct,
  updateBazarBusiness,
  type BazarAgentConfig,
  type BazarBusiness,
  type BazarProduct,
  type BazarStoreStyle,
} from '../lib/bazar';
import { buildAgentPlan, enhanceTextWithUserApi, type AgentPlan } from '../lib/bazarAgent';
import { formatCup } from '../data/repo';
import { BazTokenIcon } from './BazarVisualControls';
import { BazarIcon as Icon } from './BazarIcon';

interface ChatTurn {
  id: string;
  role: 'user' | 'agent';
  text: string;
  plan?: AgentPlan;
  applied?: boolean;
  insufficientBaz?: boolean;
  extraNote?: string;
}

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
  const [thinking, setThinking] = useState(false);
  const executionLock = useRef(false);

  const [apiCfgOpen, setApiCfgOpen] = useState(false);
  const [apiEndpoint, setApiEndpoint] = useState(biz.agent_config_json?.api_endpoint || '');
  const [apiModel, setApiModel] = useState(biz.agent_config_json?.api_model || 'gpt-4o-mini');
  const [apiKey, setApiKey] = useState(biz.agent_config_json?.api_key || '');

  const [turns, setTurns] = useState<ChatTurn[]>([
    {
      id: 'welcome-agent',
      role: 'agent',
      text:
        `¡Hola ${biz.name}! Soy tu Asistente del Modo Agente (Pro). Todo lo que me pidas o selecciones arriba se aplica directo en tu vitrina al instante consumiendo solo los BAZ de la acción:\n• Diseños Shein, Temu, Amazon, Boutique o Clásico\n• Creación de productos desde lista rápida\n• Ajuste de precios, auditoría, promos e inventario`,
    },
  ]);

  const executePlanImmediately = async (plan: AgentPlan): Promise<{ latestBiz: BazarBusiness; applied: boolean; insufficientBaz: boolean }> => {
    const nothingToAudit =
      plan.actionKind === 'audit' && (!plan.businessPatch || Object.keys(plan.businessPatch).length === 0);
    const nothingToPrice = plan.actionKind === 'prices' && !plan.priceChanges?.length;
    const nothingToStockHide =
      plan.actionKind === 'stock' && (!plan.stockReport || plan.stockReport.outOfStock.length === 0);

    if (plan.costBaz <= 0 || nothingToAudit || nothingToStockHide || nothingToPrice) {
      return { latestBiz: biz, applied: true, insufficientBaz: false };
    }

    if (bazBalance < plan.costBaz) {
      onFlash('err', `Necesitas ${plan.costBaz} BAZ (tienes ${formatBaz(bazBalance)}). Compra BAZ para continuar.`);
      return { latestBiz: biz, applied: false, insufficientBaz: true };
    }

    let latestBiz = await consumeBazarBaz(biz.id, plan.costBaz, `agent_${plan.actionKind}`, plan.title);
    // Reflect the committed debit even if a later catalog write fails.
    onBusinessUpdated(latestBiz);

    if (plan.actionKind === 'catalog' && plan.draftProducts?.length) {
      for (const item of plan.draftProducts) {
        await saveBazarProduct(biz.id, {
          title: item.title,
          price_cup: item.price_cup,
          bazar_category: item.bazar_category,
          description: item.description,
          is_featured: item.is_featured,
          active: true,
          currency: biz.currency || 'CUP',
        });
      }
      if (plan.targetStyle) {
        latestBiz = await updateBazarBusiness(biz.id, { store_style: plan.targetStyle });
      }
      await onReloadStore(biz.id);
    } else if (plan.actionKind === 'style' && plan.targetStyle) {
      latestBiz = await updateBazarBusiness(biz.id, { store_style: plan.targetStyle });
    } else if (plan.actionKind === 'prices' && plan.priceChanges?.length) {
      for (const ch of plan.priceChanges) {
        const orig = products.find((p) => p.id === ch.id);
        if (!orig) continue;
        await saveBazarProduct(biz.id, { ...orig, price_cup: ch.newPrice });
      }
      await onReloadStore(biz.id);
    } else if (plan.actionKind === 'audit' && plan.businessPatch && Object.keys(plan.businessPatch).length > 0) {
      latestBiz = await updateBazarBusiness(biz.id, plan.businessPatch);
    } else if (plan.actionKind === 'promo' && plan.promoCopy) {
      latestBiz = await updateBazarBusiness(biz.id, { marquee_text: plan.promoCopy.marquee });
    } else if (plan.actionKind === 'stock' && plan.stockReport?.outOfStock.length) {
      for (const outP of plan.stockReport.outOfStock) {
        await saveBazarProduct(biz.id, { ...outP, active: false });
      }
      await onReloadStore(biz.id);
    }

    onBusinessUpdated(latestBiz);
    onFlash('ok', `Aplicado al instante (-${plan.costBaz} BAZ).`);
    return { latestBiz, applied: true, insufficientBaz: false };
  };

  const sendPrompt = async (rawPrompt: string) => {
    const clean = rawPrompt.trim();
    if (!clean || executionLock.current) return;
    executionLock.current = true;

    const userTurn: ChatTurn = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: clean,
    };

    setInput('');
    setThinking(true);
    setTurns((prev) => [...prev, userTurn]);

    try {
      const plan = buildAgentPlan(clean, biz, products);
      // Execute before contacting an optional external service.
      const exec = await executePlanImmediately(plan);
      const agentTurnId = `a-${Date.now()}`;
      setTurns((prev) => [
        ...prev,
        {
          id: agentTurnId,
          role: 'agent',
          text: exec.insufficientBaz
            ? `No cuentas con suficientes BAZ para "${plan.title}" (${plan.costBaz} BAZ requeridos).`
            : plan.reply,
          plan,
          applied: exec.applied,
          insufficientBaz: exec.insufficientBaz,
        },
      ]);
      if (exec.applied && apiKey.trim() && apiEndpoint.trim()) {
        // Optional advice arrives independently; never delay the action or next prompt.
        void enhanceTextWithUserApi(
          `Tienda: ${biz.name} (${biz.categories[0] || 'General'}). Solicitud del dueño: ${clean}`,
          { api_endpoint: apiEndpoint, api_model: apiModel, api_key: apiKey }, biz.id,
        ).then((extraNote) => setTurns((prev) => prev.map((turn) => turn.id === agentTurnId
          ? { ...turn, extraNote: extraNote || 'El proveedor externo no está disponible; el motor incluido ya procesó la instrucción.' }
          : turn)));
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'No se pudo ejecutar la instrucción.';
      onFlash('err', msg);
      setTurns((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'agent',
          text: msg,
        },
      ]);
    } finally {
      executionLock.current = false;
      setThinking(false);
    }
  };

  const handleFormSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendPrompt(input);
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
    <div className="bazar-panel-section">
      {/* Cabecera Modo Agente + Billetera BAZ */}
      <div className="bazar-panel-card bazar-agent-headcard">
        <div className="bazar-agent-headcard__top">
          <div>
            <span className="bazar-agent-pro-pill">PRO · MODO AGENTE</span>
            <h2>Diseña y gestiona tu tienda conversando</h2>
            <p className="bazar-muted-note">
              Motor nativo rápido de Bazar. Cada instrucción se aplica al instante consumiendo solo los BAZ de la acción.
            </p>
          </div>
          <div className="bazar-agent-walletbox">
            <span className="bazar-token-inline"><BazTokenIcon size={15} /> Disponible (acumulativo)</span>
            <strong>{formatBaz(bazBalance)}</strong>
            <button type="button" className="btn btn--ghost btn--small" onClick={onGoRecharge}>
              + Comprar tokens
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
                onClick={() => void sendPrompt(`Cambiar mi vitrina a estilo ${st.id}`)}
              >
                <span className="bazar-style-card__dot" style={{ background: st.accent }} />
                <div>
                  <strong>{st.label}</strong>
                  <small>{active ? 'Activo ahora' : `${BAZ_ACTION_COSTS.agent_style} BAZ · Aplicar al toque`}</small>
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
              onClick={() => void sendPrompt(qa.prompt)}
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

                {turn.plan && turn.plan.costBaz > 0 && (
                  <div className="bazar-agent-plancard">
                    <div className="bazar-agent-plancard__head">
                      <strong>{turn.plan.title}</strong>
                      <span className="bazar-pill-sky">{turn.plan.costBaz} BAZ</span>
                    </div>

                    {turn.plan.draftProducts && turn.plan.draftProducts.length > 0 && (
                      <ul className="bazar-agent-previewlist">
                        {turn.plan.draftProducts.map((dp, i) => (
                          <li key={i}>
                            <span>{dp.title} <small>({dp.bazar_category})</small></span>
                            <strong>{formatCup(dp.price_cup)}</strong>
                          </li>
                        ))}
                      </ul>
                    )}

                    {turn.plan.priceChanges && turn.plan.priceChanges.length > 0 && (
                      <ul className="bazar-agent-previewlist">
                        {turn.plan.priceChanges.slice(0, 8).map((pc) => (
                          <li key={pc.id}>
                            <span>{pc.title}</span>
                            <strong>{formatCup(pc.oldPrice)} → {formatCup(pc.newPrice)}</strong>
                          </li>
                        ))}
                      </ul>
                    )}

                    {turn.plan.businessPatch && Object.keys(turn.plan.businessPatch).length > 0 && (
                      <div className="bazar-agent-auditbox">
                        {turn.plan.businessPatch.description && <p><strong>Descripción:</strong> {turn.plan.businessPatch.description}</p>}
                        {turn.plan.businessPatch.specialty_badge && <p><strong>Especialidad:</strong> {turn.plan.businessPatch.specialty_badge}</p>}
                        {turn.plan.businessPatch.marquee_text && <p><strong>Cintillo:</strong> {turn.plan.businessPatch.marquee_text}</p>}
                      </div>
                    )}

                    {turn.plan.promoCopy && (
                      <div className="bazar-agent-auditbox">
                        <p><strong>Cintillo propuesto:</strong> {turn.plan.promoCopy.marquee}</p>
                        <p style={{ whiteSpace: 'pre-line' }}><strong>Estado WhatsApp:</strong> {turn.plan.promoCopy.whatsappStatus}</p>
                        <button
                          type="button"
                          className="btn btn--ghost btn--small"
                          onClick={() => {
                            navigator.clipboard?.writeText(turn.plan!.promoCopy!.whatsappStatus);
                            onFlash('ok', 'Texto de WhatsApp copiado al portapapeles.');
                          }}
                        >
                          <Icon name="copy" size={13} /> Copiar WhatsApp
                        </button>
                      </div>
                    )}

                    {turn.plan.stockReport && (
                      <div className="bazar-agent-auditbox">
                        <p>
                          Agotados: <strong>{turn.plan.stockReport.outOfStock.length}</strong> · Stock bajo:{' '}
                          <strong>{turn.plan.stockReport.lowStock.length}</strong> · Ilimitados:{' '}
                          <strong>{turn.plan.stockReport.unlimited}</strong>
                        </p>
                      </div>
                    )}

                    <div className="bazar-agent-plancard__actions">
                      {turn.insufficientBaz ? (
                        <button type="button" className="btn bazar-btn-sky btn--small" onClick={onGoRecharge}>
                          Comprar BAZ ({turn.plan.costBaz} BAZ)
                        </button>
                      ) : (
                        <>
                          <span className="bazar-pill-green">Aplicado · -{turn.plan.costBaz} BAZ</span>
                          <a href={publicStoreUrl(biz)} target="_blank" rel="noopener noreferrer" className="btn btn--ghost btn--small">
                            Ver tienda actualizada <Icon name="external" size={12} />
                          </a>
                        </>
                      )}
                    </div>
                  </div>
                )}

                {turn.plan?.suggestions && (
                  <div className="bazar-agent-suggestions">
                    {turn.plan.suggestions.map((sg) => (
                      <button key={sg} type="button" onClick={() => void sendPrompt(sg)}>
                        {sg}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))}
          {thinking && (
            <div className="bazar-agent-msg is-agent">
              <div className="bazar-agent-bubble">Aplicando cambios en tu tienda...</div>
            </div>
          )}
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
                void sendPrompt(input);
              }
            }}
          />
          <button type="submit" className="btn bazar-btn-sky" disabled={!input.trim() || thinking}>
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
