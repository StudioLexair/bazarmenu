// Lógica pura de las herramientas de ventas (diagnóstico y simulador). Sin red ni base de datos.
import type { PlanCode } from '../data/repo';
import type { PayMode } from '../data/pricing';

// ---------- Diagnóstico en 3 toques ----------

export type Negocio = 'gastronomia' | 'tienda' | 'servicios' | 'empresa';
export type Dolor = 'presencia' | 'mensajes' | 'bot' | 'control';
export type Inversion = 'unico' | 'cuotas';

export const NEGOCIO_OPCIONES: ReadonlyArray<{ id: Negocio; label: string }> = [
  { id: 'gastronomia', label: 'Gastronomía' },
  { id: 'tienda', label: 'Tienda y catálogo' },
  { id: 'servicios', label: 'Servicios y reservas' },
  { id: 'empresa', label: 'Empresa y gestión interna' },
];

// Cada dolor corresponde a un plan y a un nivel de digitalización de 1 a 4.
export const DOLOR_OPCIONES: ReadonlyArray<{ id: Dolor; label: string; plan: PlanCode; nivel: number }> = [
  { id: 'presencia', label: 'No tengo presencia profesional', plan: 'basica', nivel: 1 },
  { id: 'mensajes', label: 'Paso el día mandando fotos y precios por WhatsApp', plan: 'avanzada', nivel: 2 },
  { id: 'bot', label: 'Necesito que un bot atienda y venda 24/7', plan: 'bots', nivel: 3 },
  { id: 'control', label: 'Necesito controlar precios, stock y base de datos yo mismo', plan: 'sistema', nivel: 4 },
];

export const INVERSION_OPCIONES: ReadonlyArray<{ id: Inversion; label: string; mode: PayMode }> = [
  { id: 'unico', label: 'Pago único total (36.000 a 68.000 CUP)', mode: 'unico' },
  { id: 'cuotas', label: 'Pago inicial accesible (12.000 a 32.000 CUP) más cuotas', mode: 'cuotas' },
];

export interface DiagnosticoResultado {
  plan: PlanCode;
  mode: PayMode;
  /** Puntaje de digitalización de 0 a 100, según el dolor principal (25 puntos por nivel). */
  puntaje: number;
  nivel: number;
  negocio: Negocio;
}

/** Cálculo fijo y explicable: el puntaje depende solo de la segunda pregunta. */
export function diagnostico(negocio: Negocio, dolor: Dolor, inversion: Inversion): DiagnosticoResultado {
  const d = DOLOR_OPCIONES.find((o) => o.id === dolor) ?? DOLOR_OPCIONES[0];
  const i = INVERSION_OPCIONES.find((o) => o.id === inversion) ?? INVERSION_OPCIONES[0];
  return { plan: d.plan, mode: i.mode, puntaje: d.nivel * 25, nivel: d.nivel, negocio };
}

// ---------- Simulador «doble espejo» (demostración) ----------

export interface Producto {
  id: string;
  nombre: string;
  precio: number;
  disponible: boolean;
  oferta: boolean;
}

export type AccionDueno = 'subir' | 'bajar' | 'alternar-stock' | 'alternar-oferta';

export const PASO_PRECIO = 50;
export const DESCUENTO_OFERTA = 0.1;

export const DEMO_PRODUCTOS: ReadonlyArray<Producto> = [
  { id: 'pizza', nombre: 'Pizza mediana', precio: 650, disponible: true, oferta: false },
  { id: 'refresco', nombre: 'Refresco natural', precio: 150, disponible: true, oferta: false },
  { id: 'hamburguesa', nombre: 'Hamburguesa con papas', precio: 450, disponible: false, oferta: false },
];

export function aplicarAccion(p: Producto, accion: AccionDueno): Producto {
  switch (accion) {
    case 'subir':
      return { ...p, precio: p.precio + PASO_PRECIO };
    case 'bajar':
      return { ...p, precio: Math.max(PASO_PRECIO, p.precio - PASO_PRECIO) };
    case 'alternar-stock':
      return { ...p, disponible: !p.disponible };
    case 'alternar-oferta':
      return { ...p, oferta: !p.oferta };
  }
}

/** Precio que ve el cliente: con oferta activa, descuento del 10 % redondeado a 50 CUP. */
export function precioVisible(p: Producto): number {
  if (!p.oferta) return p.precio;
  return Math.round((p.precio * (1 - DESCUENTO_OFERTA)) / PASO_PRECIO) * PASO_PRECIO;
}

// ---------- Calculadora de retorno (estimación con supuestos visibles) ----------

export interface SupuestosCalculadora {
  consultasDia: number;
  ticketCUP: number;
  minutosPorConsulta: number;
  porcentajeNocturno: number;
  tasaCierre: number;
}

export const SUPUESTOS_POR_DEFECTO: Omit<SupuestosCalculadora, 'consultasDia' | 'ticketCUP'> = {
  minutosPorConsulta: 3,
  porcentajeNocturno: 30,
  tasaCierre: 20,
};

const DIAS_MES = 30;

function positivo(n: number, max = 1_000_000): number {
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.min(n, max);
}

export interface ResultadoCalculadora {
  horasMes: number;
  consultasNocturnasMes: number;
  ventasNocturnasMes: number;
  ingresoNocturnoCUP: number;
}

/** Estimación simple: horas de atención ahorradas y ventas nocturnas con los supuestos indicados. No es una promesa. */
export function calcularRetorno(s: SupuestosCalculadora): ResultadoCalculadora {
  const consultas = positivo(s.consultasDia, 10_000);
  const minutos = positivo(s.minutosPorConsulta, 120);
  const pctNoct = Math.min(positivo(s.porcentajeNocturno, 100), 100) / 100;
  const cierre = Math.min(positivo(s.tasaCierre, 100), 100) / 100;
  const ticket = positivo(s.ticketCUP, 100_000_000);
  const horasMes = (consultas * minutos * DIAS_MES) / 60;
  const consultasNocturnasMes = consultas * DIAS_MES * pctNoct;
  const ventasNocturnasMes = consultasNocturnasMes * cierre;
  return {
    horasMes: Math.round(horasMes),
    consultasNocturnasMes: Math.round(consultasNocturnasMes),
    ventasNocturnasMes: Math.round(ventasNocturnasMes),
    ingresoNocturnoCUP: Math.round(ventasNocturnasMes * ticket),
  };
}
