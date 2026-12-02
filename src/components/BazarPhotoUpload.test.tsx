import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BazarPhotoUpload } from './BazarPhotoUpload';
import { optimizeBazarImage } from '../lib/bazarImages';
vi.mock('../lib/bazarImages', async original => ({ ...await original<typeof import('../lib/bazarImages')>(), optimizeBazarImage: vi.fn() }));
const ready = vi.fn(), busy = vi.fn();
const result = { url: 'data:image/webp;base64,YWJj', originalBytes: 1000000, bytes: 100000, width: 1400, height: 1000, type: 'image/webp', savedPercent: 90, unchanged: false };
const inputFile = new File(['abc'], 'camera.jpg', { type: 'image/jpeg' });
function view() { return render(<BazarPhotoUpload label="Foto del producto" maxSide={1400} maxChars={260000} onReady={ready} onBusy={busy}/>); }
function select() { fireEvent.change(screen.getByLabelText('Foto del producto'), { target: { files: [inputFile] } }); }
beforeEach(() => { vi.mocked(optimizeBazarImage).mockReset(); ready.mockReset(); busy.mockReset(); });
describe('Photo preparation UI', () => {
 it('shows real processing stages, publishes only to the preview and reports actual savings', async () => {
  let finish!: (r: typeof result) => void;
  vi.mocked(optimizeBazarImage).mockImplementation((_file, options) => { options?.onStage?.('Optimizando formato'); return new Promise(resolve => { finish = resolve; }); });
  view(); select(); expect(screen.getByRole('status')).toHaveTextContent('Optimizando formato'); expect(busy).toHaveBeenCalledWith(true); expect(ready).not.toHaveBeenCalled();
  await act(async () => finish(result)); expect(ready).toHaveBeenCalledWith(result.url); expect(screen.getByRole('status')).toHaveTextContent('−90%'); expect(busy).toHaveBeenLastCalledWith(false);
 });
 it('keeps errors inline and retries the same file without reopening the picker', async () => {
  vi.mocked(optimizeBazarImage).mockRejectedValueOnce(new Error('No pudimos abrir la imagen.')).mockResolvedValueOnce(result);
  view(); select(); expect(await screen.findByRole('alert')).toHaveTextContent('No pudimos abrir'); expect(ready).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Reintentar foto' })); await waitFor(() => expect(ready).toHaveBeenCalledWith(result.url)); expect(vi.mocked(optimizeBazarImage).mock.calls[1][0]).toBe(inputFile);
 });
 it('cancels and ignores completion from a superseded operation', async () => {
  let finish!: (r: typeof result) => void; vi.mocked(optimizeBazarImage).mockImplementation(() => new Promise(resolve => { finish = resolve; }));
  view(); select(); fireEvent.click(screen.getByRole('button', { name: 'Cancelar proceso' })); await act(async () => finish(result)); expect(ready).not.toHaveBeenCalled(); expect(screen.getByRole('alert')).toHaveTextContent('anterior no se ha cambiado');
 });
 it('aborts processing when closed to avoid writing into another product or business', async () => {
  let signal: AbortSignal | undefined; let finish!: (r: typeof result) => void;
  vi.mocked(optimizeBazarImage).mockImplementation((_f, options) => { signal = options?.signal; return new Promise(resolve => { finish = resolve; }); });
  const mounted = view(); select(); mounted.unmount(); expect(signal?.aborted).toBe(true); await act(async () => finish(result)); expect(ready).not.toHaveBeenCalled(); expect(busy).toHaveBeenLastCalledWith(false);
 });
 it('ignores an older file finishing after a newer selection', async () => {
  let first!: (r: typeof result) => void;
  vi.mocked(optimizeBazarImage).mockImplementationOnce(() => new Promise(resolve => { first = resolve; })).mockResolvedValueOnce({ ...result, url: 'new-photo' });
  view(); select(); select(); await waitFor(() => expect(ready).toHaveBeenCalledWith('new-photo')); await act(async () => first(result)); expect(ready).toHaveBeenCalledTimes(1);
 });
});
