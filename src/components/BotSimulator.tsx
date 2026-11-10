import { useEffect, useRef, useState } from 'react';
import { BOT_SCENARIOS, cartCount, cartTotal, replyFor, type BotAction, type BotScenario, type Cart, type ScenarioId } from '../data/botScenarios';
import { Icon } from './Icon';
import { groupThousands } from '../lib/currency';
import { ALL_MUNICIPALITY, PICKUP_ID, deliveryFee, type OrderLine } from '../lib/delivery';
import { useDeliveryZones } from '../data/delivery';
import { DeliveryPicker } from './DeliveryPicker';

interface Msg {
  id: number;
  from: 'bot' | 'user';
  text: string;
  showProducts?: boolean;
}

const ICON_BY_SCENARIO: Record<ScenarioId, string> = { restaurante: 'utensils', tienda: 'cart', servicios: 'wrench' };
const TYPING_MS = 650;

function reducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
}

function initialMessages(scenario: BotScenario): Msg[] {
  return [{ id: 0, from: 'bot', text: scenario.greeting }];
}

/** Simulador de bot: escenario, chat con respuestas predefinidas, fichas de producto y pedido calculado. Datos de ejemplo. */
export function BotSimulator({ variant = 'inline' }: { variant?: 'inline' | 'modal' } = {}) {
  const [scenarioId, setScenarioId] = useState<ScenarioId>('restaurante');
  const scenario = BOT_SCENARIOS.find((s) => s.id === scenarioId) ?? BOT_SCENARIOS[0];
  const [messages, setMessages] = useState<Msg[]>(() => initialMessages(scenario));
  const [cart, setCart] = useState<Cart>({});
  const [typing, setTyping] = useState(false);
  const [showFaq, setShowFaq] = useState(false);
  const [zoneId, setZoneId] = useState<string>(PICKUP_ID);
  const [reference, setReference] = useState('');
  const zones = useDeliveryZones();
  const nextId = useRef(1);
  const timer = useRef<number | undefined>(undefined);
  const logRef = useRef<HTMLDivElement>(null);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  useEffect(() => {
    const el = logRef.current;
    // El desplazamiento suave lo pone el CSS (scroll-behavior) y se anula con prefers-reduced-motion.
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, typing]);

  const push = (msg: Omit<Msg, 'id'>) => {
    const id = nextId.current++;
    setMessages((m) => [...m, { ...msg, id }]);
  };

  const chooseScenario = (id: ScenarioId) => {
    window.clearTimeout(timer.current);
    const next = BOT_SCENARIOS.find((s) => s.id === id) ?? BOT_SCENARIOS[0];
    setScenarioId(id);
    setCart({});
    setTyping(false);
    setShowFaq(false);
    setMessages(initialMessages(next));
    nextId.current = 1;
  };

  const act = (action: BotAction, label: string) => {
    if (typing) return;
    push({ from: 'user', text: label });
    setTyping(true);
    const { reply, cart: nextCart } = replyFor(scenario, action, cart);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      setCart(nextCart);
      push({ from: 'bot', text: reply.text, showProducts: reply.showProducts });
      setTyping(false);
    }, reducedMotion() ? 0 : TYPING_MS);
  };

  const count = cartCount(cart);
  const total = cartTotal(scenario, cart);
  const fee = deliveryFee(zones, zoneId);
  const grand = total + fee;
  const delivering = zoneId !== PICKUP_ID;
  const chosenZone = zones.find((z) => z.id === zoneId);
  const deliveryLabel = chosenZone
    ? (chosenZone.zone === ALL_MUNICIPALITY ? chosenZone.municipality : `${chosenZone.municipality}, ${chosenZone.zone}`)
    : null;
  const orderLines: OrderLine[] = scenario.products
    .filter((p) => cart[p.id])
    .map((p) => ({ name: p.name, qty: cart[p.id], lineCup: p.price_cup * cart[p.id] }));
  const disabled = typing;

  return (
    <div className={variant === 'modal' ? 'bot bot--modal' : 'bot'}>
      <div className="seg bot__tabs" role="tablist" aria-label="Tipo de negocio">
        {BOT_SCENARIOS.map((s) => (
          <button key={s.id} type="button" role="tab" aria-selected={s.id === scenarioId} className={s.id === scenarioId ? 'seg__btn is-on' : 'seg__btn'} onClick={() => chooseScenario(s.id)}>
            <Icon name={ICON_BY_SCENARIO[s.id]} size={16} /> {s.label}
          </button>
        ))}
      </div>

      <div className="bot__grid">
        <section className="bot__chat card" aria-label={`Chat de ejemplo: ${scenario.business}`}>
          <header className="bot__head">
            <span className="bot__avatar" aria-hidden="true"><Icon name="bot" size={22} /></span>
            <div>
              <strong>{scenario.business}</strong>
              <span className="portal-muted bot__status">{typing ? 'Escribiendo…' : 'En línea · ejemplo'}</span>
            </div>
          </header>
          <div className="bot__log" ref={logRef} role="log" aria-live="polite" aria-relevant="additions">
            {messages.map((m) => (
              <div key={m.id} className={`bubble bubble--${m.from}`}>
                <p>{m.text}</p>
                {m.from === 'bot' && m.showProducts && (
                  <ProductGrid scenario={scenario} onAdd={(id, name) => act({ kind: 'add', productId: id }, `Añadir ${name}`)} disabled={disabled} />
                )}
              </div>
            ))}
            {typing && (
              <div className="bubble bubble--bot bubble--typing" aria-hidden="true"><span /><span /><span /></div>
            )}
          </div>
          <div className="bot__chips" role="group" aria-label="Opciones rápidas">
            <button type="button" className="bot-chip" disabled={disabled} onClick={() => act({ kind: 'products' }, 'Ver productos')}>Ver productos</button>
            <button type="button" className="bot-chip" disabled={disabled} onClick={() => act({ kind: 'hours' }, '¿Cuál es el horario?')}>Horario</button>
            <button type="button" className="bot-chip" disabled={disabled} onClick={() => act({ kind: 'address' }, '¿Dónde están?')}>Dirección</button>
            <button type="button" className="bot-chip" disabled={disabled} onClick={() => setShowFaq((v) => !v)} aria-expanded={showFaq}>Preguntas frecuentes</button>
          </div>
          {variant === 'modal' && (
            <div className="bot-modal__quick" role="group" aria-label="Preguntas rápidas">
              <button type="button" className="bot-chip" disabled={disabled} onClick={() => act({ kind: 'products' }, 'Ver Menú')}>Ver Menú</button>
              <button type="button" className="bot-chip" disabled={disabled} onClick={() => act({ kind: 'products' }, 'Consultar Precios')}>Consultar Precios</button>
              <button type="button" className="bot-chip" disabled={disabled} onClick={() => act({ kind: 'hours' }, 'Horarios y Envíos')}>Horarios y Envíos</button>
            </div>
          )}
          {showFaq && (
            <ul className="bot__faq">
              <li><strong>¿Puede responder a cualquier hora?</strong> Sí. El bot atiende 24/7 y avisa al negocio cuando hay un pedido.</li>
              <li><strong>¿Puedo cambiar las respuestas?</strong> Sí, las ajustamos a tu negocio, tus productos y tus horarios.</li>
              <li><strong>¿Cómo se paga?</strong> El bot confirma el total; el cobro se acuerda por WhatsApp con el negocio.</li>
            </ul>
          )}
        </section>

        <aside className="bot__cart card" aria-labelledby="cart-title">
          <h3 id="cart-title">Tu {scenario.unit}</h3>
          {count === 0 ? (
            <p className="portal-muted">Aún no has añadido nada. Pulsa un producto en el chat.</p>
          ) : (
            <ul className="cart-list">
              {scenario.products.filter((p) => cart[p.id]).map((p) => (
                <li key={p.id}>
                  <span>{p.name} × {cart[p.id]}</span>
                  <span>{groupThousands(p.price_cup * cart[p.id])} CUP</span>
                </li>
              ))}
            </ul>
          )}
          {count > 0 && (
            <>
              <DeliveryPicker
                zones={zones}
                zoneId={zoneId}
                onZoneChange={setZoneId}
                reference={reference}
                onReferenceChange={(t) => setReference(t)}
                lines={orderLines}
                subtotalCup={total}
                deliveryLabel={deliveryLabel}
                feeCup={fee}
              />
            </>
          )}
          <p className="cart-sub"><span>Productos</span><span>{groupThousands(total)} CUP</span></p>
          <p className="cart-sub"><span>Envío</span><span>{delivering ? `${groupThousands(fee)} CUP` : 'Sin envío'}</span></p>
          <p className="cart-total"><span>Total</span><strong key={grand} className="is-bump">{groupThousands(grand)} CUP</strong></p>
          <div className="bot__actions">
            <button type="button" className="btn btn--primary btn--small" disabled={disabled} onClick={() => act({ kind: 'order' }, 'Confirmar pedido')}>Confirmar pedido</button>
            <button type="button" className="btn btn--ghost btn--small" disabled={disabled || count === 0} onClick={() => act({ kind: 'clear' }, 'Vaciar')}>Vaciar</button>
          </div>
          <p className="portal-muted bot__note">Productos y precios de ejemplo para la demostración.</p>
        </aside>
      </div>
    </div>
  );
}

function ProductGrid({ scenario, onAdd, disabled }: { scenario: BotScenario; onAdd: (id: string, name: string) => void; disabled: boolean }) {
  return (
    <ul className="product-grid">
      {scenario.products.map((p) => (
        <li key={p.id}>
          <button type="button" className="product" onClick={() => onAdd(p.id, p.name)} disabled={disabled} aria-label={`Añadir ${p.name}, ${groupThousands(p.price_cup)} CUP`}>
            <span className="product__name">{p.name}</span>
            <span className="product__price">{groupThousands(p.price_cup)} CUP</span>
            <span className="product__add" aria-hidden="true">+ Añadir</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
