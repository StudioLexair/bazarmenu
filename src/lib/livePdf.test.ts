import { describe, expect, it } from 'vitest';
import { FALLBACK_PLANS, FALLBACK_PROJECTS } from '../data/repo';
import { buildDocumentModel, buildLivePdfBytes, generateLivePdfBlob, liveInstallmentsFor } from './livePdf';

function latin1Decode(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i++) out += String.fromCharCode(bytes[i]);
  return out;
}

describe('generador de documentos y PDF en vivo', () => {
  it('refleja al instante precios editados de web_plans y tasas en el modelo y en el PDF binario', () => {
    const editedPlans = FALLBACK_PLANS.map((p) =>
      p.code === 'basica'
        ? { ...p, name: 'Web Turbo', price_cup: 99000, discount_percent: 0, discount_ends_at: null }
        : p,
    );
    const editedProjects = FALLBACK_PROJECTS.slice(0, 3);
    const model = buildDocumentModel('comparacion', {
      plans: editedPlans,
      projects: editedProjects,
      rates: { usd: 850, mlc: null },
      generatedAt: new Date('2026-11-16T12:00:00Z'),
    });

    expect(model.liveSummary).toContain('3 proyectos en línea');
    expect(model.liveSummary).toContain('1 USD = 850 CUP');
    const serialized = JSON.stringify(model);
    expect(serialized).toContain('Web Turbo');
    expect(serialized).toContain('99.000 CUP');
    expect(serialized).toContain('36.000 CUP (-20%)');

    const bytes = buildLivePdfBytes('comparacion', 'claro', {
      plans: editedPlans,
      projects: editedProjects,
      rates: { usd: 850, mlc: null },
      generatedAt: new Date('2026-11-16T12:00:00Z'),
    });
    const text = latin1Decode(bytes);
    expect(text.startsWith('%PDF-1.4\n')).toBe(true);
    expect(text).toContain('xref\n');
    expect(text).toContain('startxref\n');
    expect(text.trimEnd().endsWith('%%EOF')).toBe(true);
    expect(text).toContain('Web Turbo');
    expect(text).toContain('99.000 CUP');
    expect(text).toContain('36.000 CUP \\(-20%\\)');
    expect(text).toContain('1 USD = 850 CUP');
  });

  it('mantiene las cuotas exactas para precios base y escala proporcionalmente si cambian en la BD', () => {
    const exact = liveInstallmentsFor(FALLBACK_PLANS[0]);
    expect(exact?.inicial).toBe(12000);
    expect(exact?.cuota.mensual).toBe(1250);

    const doubled = liveInstallmentsFor({ ...FALLBACK_PLANS[0], price_cup: 72000 });
    expect(doubled?.inicial).toBe(24000);
    expect(doubled?.cuota.mensual).toBe(2500);
  });

  it('genera los tres documentos en versiones clara y oscura como Blob PDF válido', () => {
    for (const docId of ['comparacion', 'fases', 'alcance-condiciones'] as const) {
      const claro = latin1Decode(buildLivePdfBytes(docId, 'claro'));
      const oscuro = latin1Decode(buildLivePdfBytes(docId, 'oscuro'));
      expect(claro).toContain('1.000 1.000 1.000 rg');
      expect(oscuro).toContain('0.024 0.086 0.161 rg');
      expect(oscuro).toContain('WinAnsiEncoding');
      const blob = generateLivePdfBlob(docId, 'oscuro');
      expect(blob.type).toBe('application/pdf');
      expect(blob.size).toBeGreaterThan(1500);
    }
  });
});
