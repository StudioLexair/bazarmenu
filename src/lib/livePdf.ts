// Generador de documentos comerciales en vivo (modelo estructurado + PDF 1.4 binario en el navegador).
// Fuente única en tiempo real: consume los planes (web_plans), proyectos (web_projects) y tasas (web_site_settings)
// que llegan de Supabase, junto con las condiciones oficiales de content.ts y pricing.ts.
// Así la vista previa interactiva y el PDF descargable reflejan al instante cualquier cambio en la base de datos.
import {
  BRAND,
  CANCELLATION,
  CHANGE_TYPES,
  CLIENT_MATERIAL,
  EXTRA_COSTS,
  INCLUDED_ALWAYS,
  NEVER_INCLUDED,
  OWNERSHIP,
  PAYMENT_SPLIT,
  PROCESS_STEPS,
  SCOPE_NOTE,
  UPGRADE_NOTE,
  WARRANTY,
} from '../content';
import { CYCLES, PLAN_PRICING } from '../data/pricing';
import {
  FALLBACK_PLANS,
  FALLBACK_PROJECTS,
  PLAN_FEATURES,
  effectiveInstallmentCup,
  effectivePlanPriceCup,
  formatCup,
  type RepoPlan,
  type RepoProject,
} from '../data/repo';
import { formatReference, type Rates } from './currency';

export type DocId = 'comparacion' | 'fases' | 'alcance-condiciones';
export type DocTheme = 'claro' | 'oscuro';

export type DocBlock =
  | { kind: 'h2'; text: string }
  | { kind: 'p'; text: string; muted?: boolean }
  | { kind: 'bullets'; items: string[] }
  | {
      kind: 'table';
      headers: string[];
      rows: string[][];
      colWeights: number[];
    }
  | { kind: 'callout'; title: string; text: string };

export interface DocMeta {
  id: DocId;
  code: string;
  title: string;
  desc: string;
  lead: string;
}

export interface LiveDocData {
  plans?: RepoPlan[];
  projects?: RepoProject[];
  rates?: Rates;
  generatedAt?: Date;
}

export interface BuiltDocument {
  meta: DocMeta;
  blocks: DocBlock[];
  footerNote: string;
  dateLabel: string;
  liveSummary: string;
}

export const DOC_INFOS: readonly DocMeta[] = [
  {
    id: 'comparacion',
    code: 'DOCUMENTO 03',
    title: 'Comparación de planes',
    desc: 'Planes vigentes en CUP, cuotas de renovación y desarrollo a medida.',
    lead: 'Tarifas actualizadas en CUP y desarrollo a medida. Lo que incluye cada plan, línea por línea.',
  },
  {
    id: 'fases',
    code: 'DOCUMENTO 04',
    title: 'Fases del proyecto',
    desc: 'Entregas por etapas, hitos de pago y aprobaciones del cliente.',
    lead: 'Cada fase termina con una aprobación tuya. Ninguna etapa avanza sin tu visto bueno.',
  },
  {
    id: 'alcance-condiciones',
    code: 'DOCUMENTO 05',
    title: 'Alcance y condiciones',
    desc: 'Pagos, garantía, propiedad intelectual, cambios y cancelación.',
    lead: 'Lo que se incluye, lo que no, cómo se solicitan cambios y qué ocurre ante una cancelación.',
  },
] as const;

const STATE_LABEL = {
  si: 'Incluido',
  extra: 'Se puede sumar',
  no: 'No incluido',
} as const;

function roundCupStep(n: number): number {
  return Math.max(50, Math.round(n / 50) * 50);
}

/**
 * Calcula inicial y cuotas vigentes para un plan:
 * si el precio en vivo coincide con el catálogo base usa el cuadro oficial exacto;
 * si se editó en Supabase (web_plans), ajusta proporcionalmente manteniendo coherencia.
 */
export function liveInstallmentsFor(plan: RepoPlan): {
  inicial: number;
  cuota: Record<(typeof CYCLES)[number]['id'], number>;
} | null {
  const base = PLAN_PRICING[plan.code];
  if (!base) return null;
  if (plan.price_cup === base.unico || base.unico <= 0) {
    return { inicial: base.inicial, cuota: { ...base.cuota } };
  }
  const ratio = plan.price_cup / base.unico;
  return {
    inicial: roundCupStep(base.inicial * ratio),
    cuota: {
      mensual: roundCupStep(base.cuota.mensual * ratio),
      trimestral: roundCupStep(base.cuota.trimestral * ratio),
      semestral: roundCupStep(base.cuota.semestral * ratio),
      anual: roundCupStep(base.cuota.anual * ratio),
    },
  };
}

function formatDateLabel(d: Date): string {
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  return `${day}/${month}/${year}`;
}

export function buildDocumentModel(docId: DocId, input: LiveDocData = {}): BuiltDocument {
  const meta = DOC_INFOS.find((d) => d.id === docId) ?? DOC_INFOS[0];
  const plans = input.plans && input.plans.length > 0 ? input.plans : FALLBACK_PLANS;
  const projects = input.projects && input.projects.length > 0 ? input.projects : FALLBACK_PROJECTS;
  const rates: Rates = input.rates ?? { usd: 781, mlc: null };
  const dateLabel = formatDateLabel(input.generatedAt ?? new Date());
  const siteHost = BRAND.siteUrl.replace(/^https?:\/\//, '');

  const rateText = rates.mlc
    ? `Referencia cambiaria vigente: 1 USD = ${rates.usd} CUP · 1 MLC = ${rates.mlc} CUP`
    : `Referencia cambiaria vigente: 1 USD = ${rates.usd} CUP`;

  const blocks: DocBlock[] = [];

  if (docId === 'comparacion') {
    const anyDisc = plans.some((pl) => effectivePlanPriceCup(pl).hasDiscount);
    blocks.push({ kind: 'h2', text: anyDisc ? 'Los cuatro planes vigentes (20 % DTO hasta el 1 de enero)' : 'Los cuatro planes vigentes' });
    blocks.push({
      kind: 'table',
      headers: ['Plan', 'Pago único', 'Ref. USD', 'Para qué sirve'],
      colWeights: [0.27, 0.17, 0.14, 0.42],
      rows: plans.map((pl) => {
        const eff = effectivePlanPriceCup(pl);
        return [
          pl.badge ? `${pl.name} (${pl.badge})` : pl.name,
          eff.hasDiscount ? `${formatCup(eff.finalCup)} (-${eff.discountPct}%)` : formatCup(eff.baseCup),
          formatReference(eff.finalCup, 'USD', rates.usd),
          pl.subtitle,
        ];
      }),
    });

    blocks.push({ kind: 'h2', text: 'Pago inicial + cuotas de renovación' });
    blocks.push({
      kind: 'p',
      text: 'Alternativa al pago único: abonas un inicial para comenzar y una cuota periódica para renovar hosting y dominio. Cada cuota se paga completa en su periodo.',
    });
    const installmentRows: string[][] = [];
    for (const pl of plans) {
      const inst = liveInstallmentsFor(pl);
      if (!inst) continue;
      installmentRows.push([
        pl.name,
        formatCup(effectiveInstallmentCup(pl, inst.inicial)),
        ...CYCLES.map((cy) => formatCup(inst.cuota[cy.id])),
      ]);
    }
    if (installmentRows.length > 0) {
      blocks.push({
        kind: 'table',
        headers: ['Plan', 'Inicial', 'Mensual', 'Cada 3 meses', 'Cada 6 meses', 'Anual'],
        colWeights: [0.26, 0.14, 0.14, 0.15, 0.16, 0.15],
        rows: installmentRows,
      });
    }

    blocks.push({ kind: 'h2', text: 'Qué incluye cada plan' });
    blocks.push({
      kind: 'table',
      headers: ['Función', ...plans.map((pl) => pl.name)],
      colWeights: [0.34, ...plans.map(() => 0.66 / plans.length)],
      rows: PLAN_FEATURES.map((row) => [
        row.label,
        ...plans.map((pl) => STATE_LABEL[row.states[pl.code]] ?? 'Incluido'),
      ]),
    });

    blocks.push({ kind: 'h2', text: 'Mantenimiento mensual (opcional) y desarrollo a medida' });
    blocks.push({
      kind: 'bullets',
      items: [
        'Mantenimiento mensual opcional: no es obligatorio para usar tu web; si lo necesitas se confirma por escrito.',
        'Desarrollo a medida: para catálogos, bots o sistemas complejos se cotiza por escrito según módulos.',
        `Pago único: ${PAYMENT_SPLIT[0].share} % ${PAYMENT_SPLIT[0].moment.toLowerCase()} y ${PAYMENT_SPLIT[1].share} % ${PAYMENT_SPLIT[1].moment.toLowerCase()}, siempre con recibo.`,
        `${projects.length} proyectos en línea disponibles para probar en ${siteHost}/portafolio.`,
        UPGRADE_NOTE,
      ],
    });
    blocks.push({
      kind: 'callout',
      title: 'Cómo elegir rápido',
      text: plans.map((pl) => `${pl.name} (${formatCup(effectivePlanPriceCup(pl).finalCup)}): ${pl.points[0] ?? pl.subtitle}`).join(' · '),
    });
  } else if (docId === 'fases') {
    PROCESS_STEPS.forEach((step, idx) => {
      blocks.push({ kind: 'h2', text: `Fase ${idx + 1} · ${step.title}` });
      blocks.push({
        kind: 'callout',
        title: `${step.payment} · ${step.headline}`,
        text: `Avanza cuando: ${step.advancesWhen}`,
      });
      blocks.push({ kind: 'bullets', items: [...step.details] });
    });

    blocks.push({ kind: 'h2', text: 'Resumen de hitos y precios vigentes' });
    blocks.push({
      kind: 'table',
      headers: ['Plan', 'Pago único vigente', 'Al confirmar (50 %)', 'En la entrega (50 %)'],
      colWeights: [0.36, 0.22, 0.21, 0.21],
      rows: plans.map((pl) => {
        const finalCup = effectivePlanPriceCup(pl).finalCup;
        return [
          pl.name,
          formatCup(finalCup),
          formatCup(Math.round(finalCup / 2)),
          formatCup(finalCup - Math.round(finalCup / 2)),
        ];
      }),
    });
    blocks.push({
      kind: 'p',
      text: 'Plazo de entrega: la fecha exacta se fija por escrito en la Fase 1 según el alcance aprobado.',
      muted: true,
    });
  } else {
    blocks.push({ kind: 'callout', title: 'Regla general de alcance', text: SCOPE_NOTE });

    blocks.push({ kind: 'h2', text: 'Qué está siempre incluido' });
    blocks.push({ kind: 'bullets', items: [...INCLUDED_ALWAYS] });

    blocks.push({ kind: 'h2', text: 'Qué no está incluido sin cotización aparte' });
    blocks.push({ kind: 'bullets', items: [...NEVER_INCLUDED] });

    blocks.push({ kind: 'h2', text: 'Cambios durante el proyecto' });
    blocks.push({
      kind: 'table',
      headers: ['Tipo', 'Costo', 'Ejemplos'],
      colWeights: [0.22, 0.24, 0.54],
      rows: CHANGE_TYPES.map((r) => [r.type, r.cost, r.examples]),
    });

    blocks.push({ kind: 'h2', text: 'Pagos, garantía y propiedad' });
    blocks.push({
      kind: 'bullets',
      items: [
        `Pagos del pago único: ${PAYMENT_SPLIT[0].share} % ${PAYMENT_SPLIT[0].moment.toLowerCase()} y ${PAYMENT_SPLIT[1].share} % ${PAYMENT_SPLIT[1].moment.toLowerCase()}, con recibo.`,
        `Garantía cubre: ${WARRANTY.covers}`,
        `Garantía no cubre: ${WARRANTY.excludes}`,
        ...OWNERSHIP.map((o) => `${o.title}: ${o.text}`),
      ],
    });

    blocks.push({ kind: 'h2', text: 'Cancelación y costos adicionales' });
    blocks.push({
      kind: 'table',
      headers: ['Quién cancela', 'Resultado'],
      colWeights: [0.32, 0.68],
      rows: CANCELLATION.map((c) => [c.who, c.result]),
    });
    blocks.push({
      kind: 'table',
      headers: ['Concepto adicional', 'Costo'],
      colWeights: [0.62, 0.38],
      rows: EXTRA_COSTS.map((c) => [c.item, c.cost]),
    });

    blocks.push({ kind: 'h2', text: 'Material que entregas para empezar' });
    blocks.push({ kind: 'bullets', items: [...CLIENT_MATERIAL] });
  }

  return {
    meta,
    blocks,
    dateLabel,
    liveSummary: `${plans.length} planes activos · ${projects.length} proyectos en línea · ${rateText}`,
    footerNote: `WhatsApp ${BRAND.whatsappDisplay} · ${siteHost} · ${rateText}`,
  };
}

// =====================================================================
// Motor puro de exportación PDF 1.4 (WinAnsi + paginación + tablas reales)
// =====================================================================

interface Palette {
  bg: [number, number, number];
  text: [number, number, number];
  muted: [number, number, number];
  accent: [number, number, number];
  card: [number, number, number];
  line: [number, number, number];
  head: [number, number, number];
}

function hexRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

const PDF_PALETTES: Record<DocTheme, Palette> = {
  claro: {
    bg: hexRgb('#ffffff'),
    text: hexRgb('#0b1120'),
    muted: hexRgb('#475569'),
    accent: hexRgb('#0868d7'),
    card: hexRgb('#f2f7fc'),
    line: hexRgb('#c9d9ea'),
    head: hexRgb('#dbe9f8'),
  },
  oscuro: {
    bg: hexRgb('#061629'),
    text: hexRgb('#e8f1fb'),
    muted: hexRgb('#9fb3c9'),
    accent: hexRgb('#12bdf4'),
    card: hexRgb('#0b1f3a'),
    line: hexRgb('#1b3a5c'),
    head: hexRgb('#0c2a55'),
  },
};

function rgbOp(c: [number, number, number], fill = true): string {
  const fmt = `${c[0].toFixed(3)} ${c[1].toFixed(3)} ${c[2].toFixed(3)}`;
  return fill ? `${fmt} rg` : `${fmt} RG`;
}

// Tabla de mapeo Unicode -> WinAnsi (Windows-1252) para tipografías Type1 Helvetica.
const WIN_ANSI_EXTRA: Record<number, number> = {
  0x20ac: 0x80, // €
  0x2026: 0x85, // …
  0x2018: 0x91, // ‘
  0x2019: 0x92, // ’
  0x201c: 0x93, // “
  0x201d: 0x94, // ”
  0x2022: 0x95, // •
  0x2013: 0x96, // –
  0x2014: 0x97, // —
  0x2122: 0x99, // ™
  0x2248: 0x7e, // ≈ -> ~
};

function unicodeToWinAnsiByte(code: number): number {
  if (code >= 0x20 && code <= 0x7e) return code;
  if (code >= 0xa0 && code <= 0xff) return code;
  return WIN_ANSI_EXTRA[code] ?? 0x3f;
}

/** Convierte una cadena a literal PDF (...) manteniendo ASCII legible y escapes octales WinAnsi. */
function pdfStr(text: string): string {
  let out = '(';
  for (let i = 0; i < text.length; i++) {
    const b = unicodeToWinAnsiByte(text.charCodeAt(i));
    if (b === 0x28) out += '\\(';
    else if (b === 0x29) out += '\\)';
    else if (b === 0x5c) out += '\\\\';
    else if (b >= 0x20 && b <= 0x7e) out += String.fromCharCode(b);
    else out += `\\${b.toString(8).padStart(3, '0')}`;
  }
  return `${out})`;
}

/** Ancho aproximado de un carácter en Helvetica respecto a fontSize. */
function charWidthFactor(ch: string, bold: boolean): number {
  const c = ch.charCodeAt(0);
  let base = 0.52;
  if (ch === ' ') base = 0.28;
  else if ("ilIjtf.,:;!'|".includes(ch)) base = 0.28;
  else if ('r()-[]/"'.includes(ch)) base = 0.36;
  else if ('mwMW@%&'.includes(ch)) base = 0.82;
  else if (c >= 65 && c <= 90) base = 0.68;
  else if (c >= 48 && c <= 57) base = 0.56;
  return bold ? base * 1.07 : base;
}

function measureText(text: string, fontSize: number, bold: boolean): number {
  let sum = 0;
  for (let i = 0; i < text.length; i++) sum += charWidthFactor(text[i], bold);
  return sum * fontSize;
}

function wrapLines(text: string, maxWidth: number, fontSize: number, bold = false): string[] {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return [''];
  const words = clean.split(' ');
  const lines: string[] = [];
  let line = '';

  const pushLongWord = (word: string) => {
    let chunk = '';
    for (const ch of word) {
      if (measureText(chunk + ch, fontSize, bold) > maxWidth && chunk) {
        lines.push(chunk);
        chunk = ch;
      } else {
        chunk += ch;
      }
    }
    if (chunk) line = chunk;
  };

  for (const w of words) {
    const candidate = line ? `${line} ${w}` : w;
    if (measureText(candidate, fontSize, bold) <= maxWidth) {
      line = candidate;
    } else {
      if (line) {
        lines.push(line);
        line = '';
      }
      if (measureText(w, fontSize, bold) <= maxWidth) line = w;
      else pushLongWord(w);
    }
  }
  if (line) lines.push(line);
  return lines;
}

const PAGE_W = 595.28;
const PAGE_H = 841.89;
const MARGIN = 46;
const CONTENT_W = PAGE_W - MARGIN * 2;
const TOP_Y = PAGE_H - MARGIN;
const BOTTOM_Y = MARGIN + 22;

class PdfPageBuilder {
  pages: string[][] = [];
  y = TOP_Y;
  pal: Palette;

  constructor(theme: DocTheme) {
    this.pal = PDF_PALETTES[theme];
    this.newPage();
  }

  newPage() {
    const ops: string[] = [
      rgbOp(this.pal.bg, true),
      `0 0 ${PAGE_W.toFixed(2)} ${PAGE_H.toFixed(2)} re f`,
      rgbOp(this.pal.accent, true),
      `${MARGIN.toFixed(2)} ${(PAGE_H - MARGIN + 10).toFixed(2)} 48.00 2.50 re f`,
    ];
    this.pages.push(ops);
    this.y = TOP_Y;
  }

  private cur(): string[] {
    return this.pages[this.pages.length - 1];
  }

  ensureSpace(height: number) {
    if (this.y - height < BOTTOM_Y) this.newPage();
  }

  drawText(x: number, y: number, text: string, fontSize: number, bold: boolean, color: [number, number, number]) {
    const font = bold ? '/F2' : '/F1';
    this.cur().push(`BT ${font} ${fontSize.toFixed(1)} Tf ${rgbOp(color, true)} ${x.toFixed(2)} ${y.toFixed(2)} Td ${pdfStr(text)} Tj ET`);
  }

  drawRect(x: number, y: number, w: number, h: number, color: [number, number, number]) {
    this.cur().push(`${rgbOp(color, true)} ${x.toFixed(2)} ${y.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re f`);
  }

  drawHLine(x1: number, x2: number, y: number, width: number, color: [number, number, number]) {
    this.cur().push(`${width.toFixed(2)} w ${rgbOp(color, false)} ${x1.toFixed(2)} ${y.toFixed(2)} m ${x2.toFixed(2)} ${y.toFixed(2)} l S`);
  }

  addCover(doc: BuiltDocument) {
    this.drawText(MARGIN, this.y, `${BRAND.name.toUpperCase()} · ${doc.meta.code} · ${doc.dateLabel}`, 8.5, true, this.pal.accent);
    this.y -= 24;
    const titleLines = wrapLines(doc.meta.title, CONTENT_W, 20, true);
    for (const ln of titleLines) {
      this.drawText(MARGIN, this.y, ln, 20, true, this.pal.text);
      this.y -= 24;
    }
    const leadLines = wrapLines(doc.meta.lead, CONTENT_W, 10, false);
    for (const ln of leadLines) {
      this.drawText(MARGIN, this.y, ln, 10, false, this.pal.muted);
      this.y -= 14;
    }
    this.y -= 4;
    this.drawRect(MARGIN, this.y - 18, CONTENT_W, 20, this.pal.card);
    this.drawText(MARGIN + 8, this.y - 12, doc.liveSummary, 8.2, true, this.pal.accent);
    this.y -= 28;
  }

  addH2(text: string) {
    const lines = wrapLines(text, CONTENT_W, 12.5, true);
    this.ensureSpace(lines.length * 16 + 18);
    this.y -= 8;
    for (const ln of lines) {
      this.drawText(MARGIN, this.y, ln, 12.5, true, this.pal.accent);
      this.y -= 16;
    }
    this.y -= 2;
  }

  addParagraph(text: string, muted = false) {
    const lines = wrapLines(text, CONTENT_W, 9.5, false);
    this.ensureSpace(lines.length * 13.5 + 4);
    for (const ln of lines) {
      this.drawText(MARGIN, this.y, ln, 9.5, false, muted ? this.pal.muted : this.pal.text);
      this.y -= 13.5;
    }
    this.y -= 4;
  }

  addBullets(items: string[]) {
    for (const item of items) {
      const lines = wrapLines(item, CONTENT_W - 14, 9.3, false);
      this.ensureSpace(lines.length * 13.2 + 3);
      this.drawRect(MARGIN + 2, this.y + 1.8, 3.6, 3.6, this.pal.accent);
      for (const ln of lines) {
        this.drawText(MARGIN + 12, this.y, ln, 9.3, false, this.pal.text);
        this.y -= 13.2;
      }
      this.y -= 2;
    }
    this.y -= 2;
  }

  addCallout(title: string, text: string) {
    const titleLines = wrapLines(title, CONTENT_W - 18, 9.5, true);
    const bodyLines = wrapLines(text, CONTENT_W - 18, 8.8, false);
    const boxH = titleLines.length * 13 + bodyLines.length * 12 + 16;
    this.ensureSpace(boxH + 6);
    const boxBottom = this.y - boxH + 6;
    this.drawRect(MARGIN, boxBottom, CONTENT_W, boxH, this.pal.card);
    this.drawRect(MARGIN, boxBottom, 3, boxH, this.pal.accent);
    let cy = this.y - 8;
    for (const ln of titleLines) {
      this.drawText(MARGIN + 10, cy, ln, 9.5, true, this.pal.text);
      cy -= 13;
    }
    for (const ln of bodyLines) {
      this.drawText(MARGIN + 10, cy, ln, 8.8, false, this.pal.muted);
      cy -= 12;
    }
    this.y = boxBottom - 8;
  }

  addTable(headers: string[], rows: string[][], colWeights: number[]) {
    const widths = colWeights.map((w) => w * CONTENT_W);
    const padX = 5;
    const lineH = 11.2;
    const padY = 5;

    const layoutRow = (cells: string[], bold: boolean) => {
      const wrapped = cells.map((cell, ci) => wrapLines(cell, Math.max(24, widths[ci] - padX * 2), 8.2, bold));
      const maxLines = Math.max(...wrapped.map((w) => w.length));
      return { wrapped, height: maxLines * lineH + padY * 2 };
    };

    const drawRow = (cells: string[], bold: boolean, isHeader: boolean) => {
      const { wrapped, height } = layoutRow(cells, bold);
      const top = this.y;
      const bottom = top - height;
      if (isHeader) {
        this.drawRect(MARGIN, bottom, CONTENT_W, height, this.pal.head);
      }
      this.drawHLine(MARGIN, MARGIN + CONTENT_W, bottom, 0.5, this.pal.line);
      let x = MARGIN;
      for (let ci = 0; ci < wrapped.length; ci++) {
        let cy = top - padY - 7.8;
        for (const ln of wrapped[ci]) {
          this.drawText(x + padX, cy, ln, 8.2, bold, this.pal.text);
          cy -= lineH;
        }
        x += widths[ci];
      }
      this.y = bottom;
      return height;
    };

    const headerLayout = layoutRow(headers, true);
    const firstRowH = rows[0] ? layoutRow(rows[0], false).height : 0;
    this.ensureSpace(headerLayout.height + firstRowH + 6);
    drawRow(headers, true, true);

    for (const row of rows) {
      const rowH = layoutRow(row, false).height;
      if (this.y - rowH < BOTTOM_Y) {
        this.newPage();
        drawRow(headers, true, true);
      }
      drawRow(row, false, false);
    }
    this.y -= 8;
  }

  finalize(doc: BuiltDocument, theme: DocTheme): Uint8Array {
    const total = this.pages.length;
    for (let i = 0; i < total; i++) {
      const ops = this.pages[i];
      const footerY = MARGIN - 6;
      ops.push(`0.5 w ${rgbOp(this.pal.line, false)} ${MARGIN.toFixed(2)} ${(footerY + 12).toFixed(2)} m ${(PAGE_W - MARGIN).toFixed(2)} ${(footerY + 12).toFixed(2)} l S`);
      const leftText = `${BRAND.name} · ${doc.meta.title} · ${theme === 'claro' ? 'Versión clara' : 'Versión oscura'}`;
      const rightText = `Página ${i + 1} de ${total}`;
      const rightW = measureText(rightText, 7.8, false);
      ops.push(`BT /F1 7.8 Tf ${rgbOp(this.pal.muted, true)} ${MARGIN.toFixed(2)} ${footerY.toFixed(2)} Td ${pdfStr(leftText)} Tj ET`);
      ops.push(`BT /F1 7.8 Tf ${rgbOp(this.pal.muted, true)} ${(PAGE_W - MARGIN - rightW).toFixed(2)} ${footerY.toFixed(2)} Td ${pdfStr(rightText)} Tj ET`);
      if (i === total - 1) {
        ops.push(`BT /F1 7.6 Tf ${rgbOp(this.pal.muted, true)} ${MARGIN.toFixed(2)} ${(footerY + 18).toFixed(2)} Td ${pdfStr(doc.footerNote)} Tj ET`);
      }
    }
    return assemblePdfBytes(this.pages, `${BRAND.name} · ${doc.meta.title}`);
  }
}

function asciiBytes(s: string): Uint8Array {
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i) & 0xff;
  return out;
}

function assemblePdfBytes(pages: string[][], title: string): Uint8Array {
  // Objetos:
  // 1: Catalog, 2: Pages, 3: Helvetica, 4: Helvetica-Bold,
  // luego por cada página: Page obj (5 + 2*i) y Content stream (6 + 2*i)
  const objects: string[] = [];
  const pageObjIds: number[] = [];

  for (let i = 0; i < pages.length; i++) pageObjIds.push(5 + i * 2);

  objects.push('<< /Type /Catalog /Pages 2 0 R >>');
  objects.push(`<< /Type /Pages /Kids [${pageObjIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pages.length} >>`);
  objects.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  objects.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');

  for (let i = 0; i < pages.length; i++) {
    const pageId = 5 + i * 2;
    const streamId = pageId + 1;
    const streamBody = pages[i].join('\n');
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W.toFixed(2)} ${PAGE_H.toFixed(2)}] ` +
        `/Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${streamId} 0 R >>`,
    );
    objects.push(`<< /Length ${streamBody.length} >>\nstream\n${streamBody}\nendstream`);
  }

  const infoId = 5 + pages.length * 2;
  objects.push(`<< /Title ${pdfStr(title)} /Author (Studio Lexair) /Producer (Studio Lexair Live PDF) >>`);

  const chunks: Uint8Array[] = [];
  const offsets: number[] = [0];
  let cursor = 0;

  const push = (str: string) => {
    const b = asciiBytes(str);
    chunks.push(b);
    cursor += b.length;
  };

  push('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');

  for (let i = 0; i < objects.length; i++) {
    offsets.push(cursor);
    push(`${i + 1} 0 obj\n${objects[i]}\nendobj\n`);
  }

  const xrefStart = cursor;
  push(`xref\n0 ${objects.length + 1}\n`);
  push('0000000000 65535 f \n');
  for (let i = 1; i <= objects.length; i++) {
    push(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  }
  push(`trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info ${infoId} 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`);

  const totalLen = chunks.reduce((acc, c) => acc + c.length, 0);
  const out = new Uint8Array(totalLen);
  let pos = 0;
  for (const c of chunks) {
    out.set(c, pos);
    pos += c.length;
  }
  return out;
}

/** Construye los bytes PDF 1.4 listos para descargar o abrir, sincronizados con los datos en vivo. */
export function buildLivePdfBytes(docId: DocId, theme: DocTheme, data: LiveDocData = {}): Uint8Array {
  const doc = buildDocumentModel(docId, data);
  const pdf = new PdfPageBuilder(theme);
  pdf.addCover(doc);

  for (const b of doc.blocks) {
    if (b.kind === 'h2') pdf.addH2(b.text);
    else if (b.kind === 'p') pdf.addParagraph(b.text, b.muted);
    else if (b.kind === 'bullets') pdf.addBullets(b.items);
    else if (b.kind === 'callout') pdf.addCallout(b.title, b.text);
    else if (b.kind === 'table') pdf.addTable(b.headers, b.rows, b.colWeights);
  }

  return pdf.finalize(doc, theme);
}

export function generateLivePdfBlob(docId: DocId, theme: DocTheme, data: LiveDocData = {}): Blob {
  const bytes = buildLivePdfBytes(docId, theme, data);
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return new Blob([copy], { type: 'application/pdf' });
}

export function livePdfFilename(docId: DocId, theme: DocTheme): string {
  return `studio-lexair-${docId}-${theme}.pdf`;
}
