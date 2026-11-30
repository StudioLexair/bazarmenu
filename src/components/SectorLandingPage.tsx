import { useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import { formatCup, effectivePlanPriceCup, FALLBACK_PLANS, planLink } from '../data/repo';
import { TEMPLATES } from '../editor/templates';
import { setRobots } from '../lib/pageMeta';
import { Icon } from './Icon';

interface SectorConfig {
  slug: string;
  title: string;
  headline: string;
  subtitle: string;
  templateSlug: string;
  planCode: 'basica' | 'avanzada' | 'bots' | 'sistema';
  bullets: string[];
  faqs: Array<{ q: string; a: string }>;
}

export const SECTORS: Record<string, SectorConfig> = {
  'tiendas-de-ropa': {
    slug: 'tiendas-de-ropa',
    title: 'Web y catálogo para tiendas de ropa y calzado',
    headline: 'Tu tienda de ropa con tallas, colores y pedidos directos por WhatsApp.',
    subtitle: 'Deja de mandar 20 fotos por chat. Muestra cada prenda organizada, con precio claro y carrito listo.',
    templateSlug: 'tienda-ropa',
    planCode: 'avanzada',
    bullets: [
      'Catálogo filtrable por categorías, ofertas y novedades.',
      'Fichas con tallas, colores y botón directo a tu WhatsApp.',
      'Carga ligera pensada para datos móviles en cualquier teléfono.',
    ],
    faqs: [
      { q: '¿Puedo cambiar precios y productos cuando quiera?', a: 'Sí. Tu web puede incluir edición rápida o catálogo actualizable sin depender de nadie.' },
      { q: '¿Cómo recibo los pedidos?', a: 'Cada cliente arma su carrito en tu web y el resumen llega ordenado directo a tu WhatsApp.' },
    ],
  },
  'restaurantes-y-reposteria': {
    slug: 'restaurantes-y-reposteria',
    title: 'Carta digital y pedidos para restaurantes, cafeterías y repostería',
    headline: 'Menú digital visual que recibe pedidos sin comisiones por plato.',
    subtitle: 'Muestra combos, porciones, horarios y zonas de entrega con atención rápida por WhatsApp.',
    templateSlug: 'restaurante',
    planCode: 'avanzada',
    bullets: [
      'Fotos limpias, precios claros y etiquetas para platos nuevos o promociones.',
      'Horario visible por día de la semana para evitar pedidos fuera de hora.',
      'Código QR listo para imprimir y colocar en mesas, envases o mostrador.',
    ],
    faqs: [
      { q: '¿Cobran comisión por pedido recibido?', a: 'No. Pagas una sola vez por tu web y el 100% de tus ventas va directo a tu negocio.' },
      { q: '¿Sirve también para repostería y dulces?', a: 'Sí, tenemos plantillas preparadas para pasteles, cajas de dulces y combos por encargo.' },
    ],
  },
  'servicios-y-reservas': {
    slug: 'servicios-y-reservas',
    title: 'Páginas web para barberías, salones, clínicas y servicios',
    headline: 'Agenda clara, lista de servicios y atención automática 24/7.',
    subtitle: 'Responde dudas frecuentes, muestra tu trabajo y cierra citas por WhatsApp aunque estés atendiendo.',
    templateSlug: 'barberia',
    planCode: 'bots',
    bullets: [
      'Lista clara de servicios con duración y precios actualizados.',
      'Asistente con IA opcional para responder horarios y precios al instante.',
      'Reseñas verificadas y ubicación clara para generar confianza antes de ir.',
    ],
    faqs: [
      { q: '¿Puedo empezar con web y sumar el bot después?', a: 'Sí. Empiezas con Plan Básica o Avanzada y escalas pagando solo la diferencia cuando lo necesites.' },
      { q: '¿Funciona en teléfonos de gama media o conexión lenta?', a: 'Sí, todo está optimizado con imágenes WebP y código ligero.' },
    ],
  },
  'ferreteria-y-hogar': {
    slug: 'ferreteria-y-hogar',
    title: 'Catálogo web para ferreterías, electrodomésticos y hogar',
    headline: 'Ordena cientos de artículos con buscador rápido y precios actualizados.',
    subtitle: 'Tus clientes encuentran herramientas, equipos o repuestos en segundos y consultan disponibilidad al momento.',
    templateSlug: 'ferreteria',
    planCode: 'avanzada',
    bullets: [
      'Buscador instantáneo por producto y categoría.',
      'Comparativa visual de precios anteriores y ofertas activas.',
      'Acceso rápido a tu WhatsApp con el nombre exacto del equipo elegido.',
    ],
    faqs: [
      { q: '¿Cuánto tarda estar en línea?', a: 'Entre 5 y 10 días hábiles según el tamaño del catálogo y las entregas de contenido.' },
      { q: '¿La web queda a mi nombre?', a: 'Al completar el pago final, tu tienda operando, tu marca y todos tus datos quedan 100 % a tu nombre (sin entrega de código fuente).' },
    ],
  },
  'inventarios-pwa': {
    slug: 'inventarios-pwa',
    title: 'Sistemas de inventario, ventas y gestión web (PWA)',
    headline: 'Controla inventario, cierres de turno y ventas desde cualquier equipo.',
    subtitle: 'Instalable en Android, Windows o navegador, con base de datos en la nube y respaldo automático.',
    templateSlug: 'electrodomesticos',
    planCode: 'sistema',
    bullets: [
      'Panel privado multiusuario con roles (dueño y vendedores).',
      'Registro real de stock, ventas por turno y métricas en tiempo real.',
      'Funciona como aplicación instalable (PWA) y mantiene trabajo offline básico.',
    ],
    faqs: [
      { q: '¿Incluye capacitación para el equipo?', a: 'Sí, en la fase de revisión probamos todo contigo y capacitamos a quienes lo van a usar.' },
      { q: '¿Cómo es el esquema de pago?', a: 'Puedes elegir pago único a medida desde 68.500 CUP (sin cuotas mensuales) o iniciar con Tienda Única + cuotas desde 22.800 CUP.' },
    ],
  },
};

export function SectorLandingPage() {
  const { rubro = 'tiendas-de-ropa' } = useParams();
  const sector = SECTORS[rubro] ?? SECTORS['tiendas-de-ropa'];
  const tpl = TEMPLATES.find((t) => t.slug === sector.templateSlug) ?? TEMPLATES[0];
  const plan = FALLBACK_PLANS.find((p) => p.code === sector.planCode) ?? FALLBACK_PLANS[1];

  useEffect(() => {
    setRobots('index, follow');
    document.title = `${sector.title} | Studio Lexair`;
  }, [sector.title]);

  return (
    <main>
      <section className="page-hero">
        <div className="container sector-hero">
          <div>
            <span className="eyebrow-pill">{tpl.category}</span>
            <h1>{sector.headline}</h1>
            <p className="lead">{sector.subtitle}</p>
            <div className="hero__ctas">
              <a href={`/catalogo/plantilla/${tpl.slug}`} className="btn btn--primary">
                Probar demo interactiva <Icon name="arrow" size={16} />
              </a>
              <a href={planLink(plan)} target="_blank" rel="noopener noreferrer" className="btn btn--ghost">
                Solicitar desde {formatCup(effectivePlanPriceCup(plan).finalCup)}
              </a>
            </div>
          </div>
          <div className="sector-hero__img">
            <img src={`/plantillas/${tpl.image}.jpg`} alt={tpl.name} width={520} height={380} />
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container sector-grid">
          <div className="card sector-card">
            <h2>Qué resuelve en tu negocio</h2>
            <ul className="plan__list plan__list--full">
              {sector.bullets.map((b) => (
                <li key={b}>
                  <Icon name="check" size={16} />
                  <span>{b}</span>
                </li>
              ))}
            </ul>
            <div className="btn-row">
              <Link to="/planes" className="btn btn--ghost btn--small">Comparar los 4 planes</Link>
              <a href={`/editor?plantilla=${tpl.slug}`} className="btn btn--primary btn--small">Editar este ejemplo</a>
            </div>
          </div>

          <div className="card sector-card">
            <h2>Preguntas frecuentes del sector</h2>
            <dl className="sector-faq">
              {sector.faqs.map((f) => (
                <div key={f.q}>
                  <dt>{f.q}</dt>
                  <dd>{f.a}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </section>

      <section className="section section--alt section--tight">
        <div className="container sector-others">
          <strong>Explora otros rubros:</strong>
          <div className="sector-links">
            {Object.values(SECTORS).map((s) => (
              <Link key={s.slug} to={`/webs-para/${s.slug}`} className={s.slug === sector.slug ? 'is-on' : ''}>
                {s.title.split(' para ')[1] || s.slug}
              </Link>
            ))}
          </div>
        </div>
      </section>
    </main>
  );
}
