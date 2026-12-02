import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { optimizeBazarImage, compressBazarImage } from './bazarImages';
const close = vi.fn();
const draw = vi.fn();
const context = { drawImage: draw, imageSmoothingEnabled: false, imageSmoothingQuality: 'low' };
const file = (size = 300000, type = 'image/jpeg') => new File([new Uint8Array(size)], 'photo.jpg', { type });
beforeEach(() => {
  vi.stubGlobal('createImageBitmap', vi.fn().mockResolvedValue({ width: 4000, height: 3000, close }));
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context as unknown as CanvasRenderingContext2D);
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(callback => callback(new Blob([new Uint8Array(45000)], { type: 'image/webp' })));
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); close.mockClear(); draw.mockClear(); });
describe('Bazar bounded image optimizer', () => {
  it('converts HD to WebP with preserved proportions, real bytes and released resources', async () => {
    const onStage = vi.fn(); const result = await optimizeBazarImage(file(), { maxSide: 1400, onStage });
    expect(result).toMatchObject({ width: 1400, height: 1050, bytes: 45000, type: 'image/webp', savedPercent: 85, unchanged: false });
    expect(result.url).toMatch(/^data:image\/webp;base64,/); expect(result.url.length).toBeLessThan(260000);
    expect(onStage).toHaveBeenCalledWith('Optimizando formato'); expect(close).toHaveBeenCalledOnce();
    expect(createImageBitmap).toHaveBeenCalledWith(expect.any(File), { imageOrientation: 'from-image' });
  });
  it('keeps small optimized images byte-identical without re-encoding or upscaling', async () => {
    vi.mocked(createImageBitmap).mockResolvedValue({ width: 300, height: 200, close } as unknown as ImageBitmap);
    const source = file(1000, 'image/png'); const result = await optimizeBazarImage(source);
    expect(result).toMatchObject({ unchanged: true, width: 300, height: 200, bytes: 1000, savedPercent: 0, type: 'image/png' });
    expect(HTMLCanvasElement.prototype.toBlob).not.toHaveBeenCalled(); expect(close).toHaveBeenCalledOnce();
  });
  it('tries high quality before reducing dimensions and maintains minimum quality .82', async () => {
    const encoder = vi.mocked(HTMLCanvasElement.prototype.toBlob);
    encoder.mockImplementation((callback, _type, quality) => callback(new Blob([new Uint8Array(quality === .82 ? 100000 : 300000)], { type: 'image/webp' })));
    const result = await optimizeBazarImage(file()); expect(result.width).toBe(1400); expect(encoder).toHaveBeenCalledTimes(3);
    expect(encoder.mock.calls.map(x => x[2])).toEqual([.94, .88, .82]);
  });
  it('preserves PNG/alpha when the browser cannot encode WebP', async () => {
    vi.mocked(HTMLCanvasElement.prototype.toBlob).mockImplementation(cb => cb(new Blob([new Uint8Array(40000)], { type: 'image/png' })));
    const result = await optimizeBazarImage(file()); expect(result.type).toBe('image/png'); expect(result.url).toMatch(/^data:image\/png/);
    expect(HTMLCanvasElement.prototype.toBlob).not.toHaveBeenCalledWith(expect.anything(), 'image/jpeg', expect.anything());
  });
  it('fails with a useful error instead of reducing quality indefinitely', async () => {
    vi.mocked(HTMLCanvasElement.prototype.toBlob).mockImplementation(cb => cb(new Blob([new Uint8Array(300000)], { type: 'image/webp' })));
    await expect(optimizeBazarImage(file())).rejects.toThrow('calidad adecuada'); expect(close).toHaveBeenCalledOnce();
  });
  it.each(['image/svg+xml', 'image/heic', 'text/plain', 'image/gif'])('rejects unsupported or animated input %s before decoding', async type => {
    await expect(optimizeBazarImage(file(1000, type))).rejects.toThrow(); expect(createImageBitmap).not.toHaveBeenCalled();
  });
  it('rejects empty and oversized files before decoding', async () => {
    await expect(optimizeBazarImage(file(0))).rejects.toThrow('vacío'); await expect(optimizeBazarImage(file(26 * 1024 * 1024))).rejects.toThrow('25 MB'); expect(createImageBitmap).not.toHaveBeenCalled();
  });
  it('rejects huge decoded dimensions and releases the bitmap', async () => {
    vi.mocked(createImageBitmap).mockResolvedValue({ width: 20000, height: 10000, close } as unknown as ImageBitmap);
    await expect(optimizeBazarImage(file())).rejects.toThrow('60 megapíxeles'); expect(close).toHaveBeenCalledOnce();
  });
  it('cancels safely before encoding and releases resources', async () => {
    const abort = new AbortController();
    await expect(optimizeBazarImage(file(), { signal: abort.signal, onStage: s => { if (s === 'Ajustando resolución') abort.abort(); } })).rejects.toMatchObject({ name: 'AbortError' });
    expect(close).toHaveBeenCalledOnce(); expect(HTMLCanvasElement.prototype.toBlob).not.toHaveBeenCalled();
  });
  it('handles an encoder returning null with local error and cleanup', async () => {
    vi.mocked(HTMLCanvasElement.prototype.toBlob).mockImplementation(cb => cb(null)); await expect(optimizeBazarImage(file())).rejects.toThrow('convertir'); expect(close).toHaveBeenCalledOnce();
  });
  it('retains the backwards-compatible wrapper and exact character budget', async () => {
    const output = await compressBazarImage(file(), 512, 180000); expect(output.length).toBeLessThanOrEqual(180000);
  });
  it('does not enlarge a highly compressed original even if a resized encoding is heavier', async () => {
    const result = await optimizeBazarImage(file(20000)); expect(result.unchanged).toBe(true); expect(result.bytes).toBe(20000);
  });
  it('rejects animated WebP before flattening it', async () => {
    const bytes = new Uint8Array(100); const text = new TextEncoder(); bytes.set(text.encode('RIFF'),0); bytes.set(text.encode('WEBPVP8X'),8); bytes[20] = 2;
    await expect(optimizeBazarImage(new File([bytes], 'animated.webp', {type:'image/webp'}))).rejects.toThrow('animada'); expect(createImageBitmap).not.toHaveBeenCalled();
  });

});
