import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { whatsappLink } from './content';
import { formatCup } from './data/repo';
import { repoProjectFromSummary, useProposal } from './data/useCollab';
import { usePlans } from './data/useRepoData';
import { openProposal, recordProjectEvent } from './lib/collab';
import { setRobots } from './lib/pageMeta';
import { RepoViewer } from './components/RepoViewer';
import { PlanCard } from './components/Plans';
import type { RepoPlan } from './data/repo';
import { Icon } from './components/Icon';
import type { ProposalData } from './lib/collab';

/** Propuesta personalizada /para/:slug. Pensada para compartir por WhatsApp; sin indexar. */
export function ProposalPage() {
  const { slug = '' } = useParams();
  const { data, status } = useProposal(slug, openProposal);
  const [viewerOpen, setViewerOpen] = useState(false);

  useEffect(() => {
    setRobots('noindex, nofollow');
    document.title = data ? `Propuesta para ${data.business_name} · Studio Lexair` : 'Propuesta · Studio Lexair';
  }, [data]);

  if (status === 'loading' && !data) {
    return <main className="section"><div className="container"><p className="portal-muted">Cargando tu propuesta…</p></div></main>;
  }
  if (!data) {
    return (
      <main className="section">
        <div className="container proposal-missing">
          <h1>Esta propuesta no está disponible</h1>
          <p className="portal-muted">Puede que el enlace haya cambiado. Escríbenos y te enviamos una nueva.</p>
          <a className="btn btn--primary" href={whatsappLink('Hola Yolexis, me llegó un enlace de propuesta y no abre.')} target="_blank" rel="noopener noreferrer">Escribir por WhatsApp</a>
          <p><Link to="/planes">Ver planes</Link></p>
        </div>
      </main>
    );
  }
  return <ProposalView data={data} onOpenDemo={() => { setViewerOpen(true); void recordProjectEvent(data.demo?.slug ?? '', 'viewer_open'); }} viewerOpen={viewerOpen} onClose={() => setViewerOpen(false)} />;
}

function ProposalView({ data, onOpenDemo, viewerOpen, onClose }: { data: ProposalData; onOpenDemo: () => void; viewerOpen: boolean; onClose: () => void }) {
  const plan = data.recommended_plan;
  const plans = usePlans();
  const full = plan ? plans.find((p) => p.code === plan.code) : undefined;
  const planForCard: RepoPlan | null = plan
    ? {
        code: plan.code as RepoPlan['code'],
        position: full?.position ?? planPosition(plan.code),
        name: full?.name ?? plan.name,
        subtitle: full?.subtitle ?? '',
        price_cup: plan.price_cup,
        badge: 'Recomendado para ti',
        points: full?.points ?? [],
        active: true,
      }
    : null;
  const message = `Hola Yolexis, soy ${data.business_name}. Me interesa la propuesta que recibí${plan ? ` (${plan.name}, ${formatCup(plan.price_cup)} CUP)` : ''}.`;

  return (
    <main className="proposal">
      <section className="page-hero">
        <div className="container">
          <p className="eyebrow">Propuesta para {data.business_category || 'tu negocio'}</p>
          <h1>Hola, <span className="accent">{data.business_name}</span></h1>
          {data.custom_message && <p className="lead">{data.custom_message}</p>}
          {data.discount_badge && <p className="pbadge pbadge--offer">{data.discount_badge}</p>}
        </div>
      </section>

      {data.demo && (
        <section className="section">
          <div className="container proposal-demo">
            <div>
              <h2>Así podría verse tu negocio</h2>
              <p className="portal-muted">Un ejemplo real que ya está en línea. Lo puedes ver en celular, tableta y PC sin salir de esta página.</p>
              <button className="btn btn--primary" type="button" onClick={onOpenDemo}>Ver demo</button>
            </div>
            <div className="proposal-demo__art" aria-hidden="true"><Icon name="chart" size={72} /></div>
          </div>
        </section>
      )}

      {planForCard && (
        <section className="section">
          <div className="container">
            <h2>Tu plan recomendado</h2>
            <div className="proposal-plan">
              <PlanCard plan={planForCard} />
            </div>
            <div className="btn-row center">
              <a className="btn btn--primary" href={whatsappLink(message)} target="_blank" rel="noopener noreferrer">Quiero empezar por WhatsApp</a>
            </div>
          </div>
        </section>
      )}

      {!planForCard && (
        <section className="section">
          <div className="container btn-row center">
            <a className="btn btn--primary" href={whatsappLink(message)} target="_blank" rel="noopener noreferrer">Hablar por WhatsApp</a>
          </div>
        </section>
      )}

      {data.demo && viewerOpen && (
        <RepoViewer project={repoProjectFromSummary({ ...data.demo, category: data.business_category, tags: [], note: null })} onClose={onClose} />
      )}
    </main>
  );
}

function planPosition(code: string): number {
  return ({ basica: 1, avanzada: 2, bots: 3, sistema: 4 } as Record<string, number>)[code] ?? 1;
}

