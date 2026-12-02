import { useEffect, useRef, useState } from 'react';
import { BAZAR_IMAGE_ACCEPT, optimizeBazarImage, type ImageStage, type OptimizedImage } from '../lib/bazarImages';

type Props = { label: string; maxSide: number; maxChars: number; onReady: (url: string) => void; onBusy: (busy: boolean) => void; disabled?: boolean };
const size = (bytes: number) => bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
/** Preparing a photo locally is not a network upload; publishing remains an explicit form action. */
export function BazarPhotoUpload({ label, maxSide, maxChars, onReady, onBusy, disabled }: Props) {
  const [stage, setStage] = useState<ImageStage | null>(null);
  const [error, setError] = useState('');
  const [result, setResult] = useState<OptimizedImage | null>(null);
  const file = useRef<File | null>(null);
  const controller = useRef<AbortController | null>(null);
  const callbacks = useRef({ onReady, onBusy }); callbacks.current = { onReady, onBusy };
  useEffect(() => () => { controller.current?.abort(); callbacks.current.onBusy(false); }, []);
  async function run(selected: File) {
    controller.current?.abort(); const operation = new AbortController(); controller.current = operation;
    file.current = selected; setError(''); setResult(null); setStage('Leyendo imagen'); callbacks.current.onBusy(true);
    try {
      const optimized = await optimizeBazarImage(selected, { maxSide, maxChars, signal: operation.signal, onStage: setStage });
      if (operation.signal.aborted) return;
      callbacks.current.onReady(optimized.url); setResult(optimized); file.current = null;
    } catch (e) {
      if (!operation.signal.aborted) setError(e instanceof Error ? e.message : 'No pudimos preparar la foto. Vuelve a intentarlo.');
    } finally {
      if (controller.current === operation && !operation.signal.aborted) { setStage(null); callbacks.current.onBusy(false); }
    }
  }
  const cancel = () => { controller.current?.abort(); controller.current = null; setStage(null); setError('Proceso cancelado. Tu foto anterior no se ha cambiado.'); callbacks.current.onBusy(false); };
  return <div className="bazar-photo-upload" aria-busy={!!stage}>
    <label className="btn btn--ghost btn--small">
      {stage ? 'Elegir otra foto' : label}
      <input className="bazar-visually-hidden" type="file" accept={BAZAR_IMAGE_ACCEPT} aria-label={label} disabled={disabled} onChange={e => { const selected = e.target.files?.[0]; e.target.value = ''; if (selected) void run(selected); }} />
    </label>
    {stage && <div className="bazar-photo-progress" role="status"><span className="bazar-photo-spinner" aria-hidden="true"/>{stage}… <button type="button" className="btn btn--ghost btn--small" onClick={cancel}>Cancelar proceso</button></div>}
    {error && <div className="bazar-photo-error" role="alert"><span>{error}</span>{file.current && <button type="button" className="btn btn--ghost btn--small" onClick={() => file.current && void run(file.current)} disabled={disabled}>Reintentar foto</button>}</div>}
    {result && <p className="bazar-photo-result" role="status">{result.unchanged ? 'Ya estaba optimizada' : `Lista · ${result.type.replace('image/', '').toUpperCase()}`} · {size(result.originalBytes)} → {size(result.bytes)}{result.savedPercent > 0 ? ` · −${result.savedPercent}%` : ''} · {result.width} × {result.height}<br/>Pulsa Guardar para publicarla.</p>}
    {!stage && !error && !result && <small>JPG, PNG, WebP o AVIF · hasta 25 MB. Optimización automática.</small>}
  </div>;
}
