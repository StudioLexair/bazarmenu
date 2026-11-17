// Página pública /contrato/:id. El cliente revisa el alcance, fases, plazos y garantía, firma en pantalla
// y descarga el comprobante. Todo el texto del contrato se muestra como texto plano.
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useParams } from 'react-router-dom';
import { setRobots } from '../lib/pageMeta';
import { groupThousands } from '../lib/currency';
import { CONTRACT_ERRORS, contractError, fetchContract, isContractId, isValidSignature, signContract, type ContractView } from '../lib/contracts';
import '../contracts.css';
import { SignaturePad } from './SignaturePad';
import { VerificationSeal } from './VerificationSeal';

type Signed = { contractNumber: string; signedAt: string; signatureHash: string; signer: string; signature: string };
type State =
  | { kind: 'loading' }
  | { kind: 'missing' }
  | { kind: 'error' }
  | { kind: 'ready'; view: ContractView }
  | { kind: 'signed'; view: ContractView; result: Signed };

const dateLabel = (iso: string) => new Date(iso).toLocaleString('es-ES', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Havana' });

export function SignContractPage() {
  const { id = '' } = useParams();
  const [state, setState] = useState<State>({ kind: 'loading' });

  useEffect(() => {
    setRobots('noindex, nofollow');
    document.title = 'Contrato · Studio Lexair';
    if (!isContractId(id)) {
      setState({ kind: 'missing' });
      return;
    }
    let alive = true;
    setState({ kind: 'loading' });
    fetchContract(id)
      .then((view) => {
        if (!alive) return;
        setState(view ? { kind: 'ready', view } : { kind: 'missing' });
        if (view) document.title = `Contrato ${view.contractNumber} · Studio Lexair`;
      })
      .catch(() => alive && setState({ kind: 'error' }));
    return () => { alive = false; };
  }, [id]);

  return (
    <section className="section contract-page" aria-labelledby="contract-title">
      <div className="container narrow">
        {state.kind === 'loading' && <p className="portal-muted" role="status">Cargando el contrato…</p>}
        {state.kind === 'missing' && (
          <div className="card contract-state" role="alert">
            <h1 id="contract-title" className="h3">{CONTRACT_ERRORS.contrato_no_encontrado}</h1>
            <p className="portal-muted">Pide a Studio Lexair un enlace nuevo por WhatsApp.</p>
          </div>
        )}
        {state.kind === 'error' && (
          <div className="card contract-state" role="alert">
            <h1 id="contract-title" className="h3">No pudimos cargar el contrato</h1>
            <p className="portal-muted">Revisa tu conexión y recarga la página.</p>
          </div>
        )}
        {state.kind === 'ready' && <ContractForm id={id} view={state.view} onSigned={(result) => setState({ kind: 'signed', view: state.view, result })} />}
        {state.kind === 'signed' && <SignedView view={state.view} result={state.result} />}
      </div>
    </section>
  );
}

function ContractDetail({ view }: { view: ContractView }) {
  return (
    <>
      <header className="contract-head">
        <p className="eyebrow">Acuerdo de servicio</p>
        <h1 id="contract-title" className="h2">Contrato {view.contractNumber}</h1>
        <p className="portal-muted">Para {view.clientName} · {view.planName}</p>
      </header>

      <div className="card contract-block">
        <h2 className="h3">Alcance</h2>
        <ul className="contract-list">
          {view.scope.map((item, i) => <li key={`${i}-${item}`}>{item}</li>)}
        </ul>
      </div>

      {view.phases.length > 0 && (
        <div className="card contract-block">
          <h2 className="h3">Fases</h2>
          <ol className="contract-list">
            {view.phases.map((p, i) => <li key={`${i}-${p.name}`}>{p.name}{p.days > 0 ? ` · ${p.days} días` : ''}</li>)}
          </ol>
        </div>
      )}

      <div className="card contract-block">
        <h2 className="h3">Plazos</h2>
        <p>{view.timeline}</p>
      </div>

      <div className="card contract-block">
        <h2 className="h3">Garantía</h2>
        <p>{view.warranty}</p>
      </div>

      <div className="card contract-block">
        <h2 className="h3">Pago</h2>
        <dl className="contract-money">
          <div><dt>Total</dt><dd>{groupThousands(view.totalCup)} CUP</dd></div>
          <div><dt>Anticipo antes de iniciar</dt><dd>{groupThousands(view.advanceCup)} CUP</dd></div>
          <div><dt>Saldo</dt><dd>{groupThousands(view.totalCup - view.advanceCup)} CUP</dd></div>
        </dl>
        <p className="portal-muted small">El anticipo se transfiere después de firmar. Las condiciones de pago son las publicadas en la web.</p>
      </div>
    </>
  );
}

function ContractForm({ id, view, onSigned }: { id: string; view: ContractView; onSigned: (r: Signed) => void }) {
  const [signer, setSigner] = useState(view.clientName);
  const [accepted, setAccepted] = useState(false);
  const [signature, setSignature] = useState<string | null>(null);
  const [padKey, setPadKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (signer.trim().length < 2) return setError(CONTRACT_ERRORS.nombre_invalido);
    if (!accepted) return setError('Marca la casilla para confirmar que leíste el alcance, los plazos y la garantía.');
    if (!signature || !isValidSignature(signature)) return setError('Dibuja tu firma en el recuadro antes de confirmar.');
    setBusy(true);
    try {
      const result = await signContract({ id, signer: signer.trim(), signature, contentHash: view.contentHash });
      onSigned({ ...result, signer: signer.trim(), signature });
    } catch (err) {
      setError(contractError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={onSubmit} noValidate aria-labelledby="contract-title">
      <ContractDetail view={view} />

      <div className="card contract-block contract-sign">
        <h2 className="h3">Firma</h2>
        <label className="contract-field">
          <span>Nombre completo</span>
          <input type="text" value={signer} maxLength={80} autoComplete="name" onChange={(e) => setSigner(e.target.value)} />
        </label>
        <label className="contract-check">
          <input type="checkbox" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} />
          <span>He leído el alcance, las fases, los plazos y la garantía de este contrato.</span>
        </label>
        <p className="contract-field-label" id="sign-label">Firma aquí con el dedo o con el ratón</p>
        <SignaturePad key={padKey} label="Recuadro para firmar" onChange={setSignature} />
        <div className="btn-row">
          <button type="button" className="btn btn--ghost btn--small" onClick={() => { setSignature(null); setPadKey((k) => k + 1); }}>Limpiar firma</button>
        </div>
        {error && <p className="portal-note portal-note--err" role="alert">{error}</p>}
        <button type="submit" className="btn btn--primary btn--lg contract-submit" disabled={busy}>
          {busy ? 'Firmando…' : 'Firmar y Confirmar Acuerdo'}
        </button>
      </div>
    </form>
  );
}

function SignedView({ view, result }: { view: ContractView; result: Signed }) {
  return (
    <>
      <div className="card contract-block contract-done" role="status">
        <VerificationSeal contractNumber={result.contractNumber} signedAt={result.signedAt} signatureHash={result.signatureHash} />
        <h1 id="contract-title" className="h2">Contrato firmado</h1>
        <p>Firmaste como <strong>{result.signer}</strong> el {dateLabel(result.signedAt)}.</p>
        <p className="portal-muted small">Huella del documento: {result.signatureHash.slice(0, 12).toUpperCase()}</p>
        <ComprobanteButton view={{ ...view, status: 'firmado', signerName: result.signer, signedAt: result.signedAt, signatureHash: result.signatureHash }} signature={result.signature} />
      </div>
      <ContractDetail view={view} />
    </>
  );
}

/** Descarga el comprobante PNG. Si la firma está en memoria, se incluye en la imagen. */
export function ComprobanteButton({ view, signature }: { view: ContractView; signature?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const download = async () => {
    const canvas = canvasRef.current;
    if (!canvas || !view.signedAt || !view.signatureHash || !view.signerName) return;
    setBusy(true);
    setError(null);
    try {
      const loadImg = async (src: string): Promise<HTMLImageElement | null> => {
        try {
          const img = new Image();
          img.src = src;
          await img.decode();
          return img;
        } catch {
          return null;
        }
      };
      const [image, brandLogoImage] = await Promise.all([
        signature ? loadImg(signature) : Promise.resolve(null),
        loadImg('/brand/logo-square-256.webp'),
      ]);
      const [{ drawComprobante }, { canvasBlob, saveBlob }] = await Promise.all([
        import('../lib/contractCanvas'),
        import('../lib/canvasCards'),
      ]);
      drawComprobante(canvas, view, {
        signatureImage: image,
        brandLogoImage,
        signedAtLabel: dateLabel(view.signedAt),
        signatureHash: view.signatureHash,
        signerName: view.signerName,
      });
      saveBlob(await canvasBlob(canvas, 'image/png'), `comprobante-${view.contractNumber}.png`);
    } catch {
      setError('No pudimos generar el comprobante. Prueba con otro navegador.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button type="button" className="btn btn--primary btn--small" onClick={() => void download()} disabled={busy}>
        {busy ? 'Generando…' : 'Descargar comprobante (PNG)'}
      </button>
      {error && <p className="portal-note portal-note--err" role="alert">{error}</p>}
      <canvas ref={canvasRef} hidden aria-hidden="true" />
    </>
  );
}
