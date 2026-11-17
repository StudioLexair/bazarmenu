import { useEffect, useRef, useState } from 'react';

export type ControlScope = 'global' | 'herramientas' | 'admin' | 'colaborador' | 'embajador' | 'stockdesk';

export interface ControlSpec {
  id: string;
  scope: ControlScope;
  group: string;
  label: string;
  description: string;
  defaultKey: string;
}

export interface BoundControl extends ControlSpec {
  keyCombo: string;
  isCustom: boolean;
  onRun: () => void;
}

export const CONTROL_STORAGE_KEY = 'studiolexair_control_map_v1';
const CHANGE_EVENT = 'lexair:controls-changed';

const FORBIDDEN_COMBOS = new Set([
  'F12',
  'Ctrl+C',
  'Ctrl+V',
  'Ctrl+X',
  'Ctrl+A',
  'Ctrl+S',
  'Ctrl+U',
  'Ctrl+R',
  'Ctrl+W',
  'Ctrl+T',
  'Ctrl+N',
  'Ctrl+P',
  'Ctrl+Shift+I',
  'Ctrl+Shift+J',
  'Ctrl+Shift+C',
]);

function cleanMainKey(rawKey: string, code = ''): string {
  const k = rawKey.trim();
  if (/^Digit[0-9]$/.test(code)) return code.slice(5);
  if (/^Key[A-Z]$/.test(code)) return code.slice(3);
  if (/^[a-zA-Z0-9]$/.test(k)) return k.toUpperCase();
  if (/^F([1-9]|1[0-2])$/i.test(k)) return k.toUpperCase();
  return '';
}

export function normalizeCombo(combo: string): string {
  const parts = combo
    .split('+')
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length === 0) return '';
  let ctrl = false;
  let alt = false;
  let shift = false;
  let main = '';
  for (const part of parts) {
    const low = part.toLowerCase();
    if (low === 'ctrl' || low === 'control' || low === 'cmd' || low === 'meta') ctrl = true;
    else if (low === 'alt' || low === 'option') alt = true;
    else if (low === 'shift') shift = true;
    else main = cleanMainKey(part);
  }
  if (!main) return '';
  const mods: string[] = [];
  if (ctrl) mods.push('Ctrl');
  if (alt) mods.push('Alt');
  if (shift) mods.push('Shift');
  return [...mods, main].join('+');
}

export function isValidControlCombo(combo: string): boolean {
  const norm = normalizeCombo(combo);
  if (!norm) return false;
  if (FORBIDDEN_COMBOS.has(norm)) return false;
  // Requiere modificador (Alt o Ctrl) o tecla de función F2..F10 para no interferir al escribir.
  const hasMod = norm.startsWith('Ctrl+') || norm.startsWith('Alt+');
  const isFn = /^F([2-9]|10)$/.test(norm);
  return hasMod || isFn;
}

export function eventToCombo(e: Pick<KeyboardEvent, 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey' | 'key' | 'code'>): string {
  const main = cleanMainKey(e.key || '', e.code || '');
  if (!main) return '';
  const mods: string[] = [];
  if (e.ctrlKey || e.metaKey) mods.push('Ctrl');
  if (e.altKey) mods.push('Alt');
  if (e.shiftKey) mods.push('Shift');
  const combo = [...mods, main].join('+');
  return isValidControlCombo(combo) ? combo : '';
}

export function loadControlOverrides(): Record<string, string> {
  try {
    const raw = window.localStorage.getItem(CONTROL_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: Record<string, string> = {};
    for (const [id, val] of Object.entries(parsed)) {
      if (typeof val === 'string' && isValidControlCombo(val)) {
        out[id] = normalizeCombo(val);
      }
    }
    return out;
  } catch {
    return {};
  }
}

function writeOverrides(next: Record<string, string>) {
  try {
    window.localStorage.setItem(CONTROL_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Modo privado o almacenamiento bloqueado: sigue funcionando en memoria durante la sesión.
  }
  window.dispatchEvent(new CustomEvent(CHANGE_EVENT));
}

export function setControlBinding(actionId: string, combo: string, peerActionIds: string[] = []): boolean {
  if (!isValidControlCombo(combo)) return false;
  const norm = normalizeCombo(combo);
  const current = loadControlOverrides();
  // Evitar duplicados en el mismo contexto limpiando otra acción que tuviera esa misma tecla.
  for (const peerId of peerActionIds) {
    if (peerId !== actionId && current[peerId] === norm) {
      delete current[peerId];
    }
  }
  current[actionId] = norm;
  writeOverrides(current);
  return true;
}

export function resetControlBinding(actionId?: string) {
  if (!actionId) {
    try {
      window.localStorage.removeItem(CONTROL_STORAGE_KEY);
    } catch {
      // ignore
    }
    window.dispatchEvent(new CustomEvent(CHANGE_EVENT));
    return;
  }
  const current = loadControlOverrides();
  delete current[actionId];
  writeOverrides(current);
}

export function resolveBindings(
  specs: Array<ControlSpec & { onRun: () => void }>,
  overrides: Record<string, string> = loadControlOverrides(),
): BoundControl[] {
  const used = new Set<string>();
  // Prioridad: primero asignaciones personalizadas válidas para no chocar con valores por defecto.
  const assigned = new Map<string, string>();
  for (const s of specs) {
    const custom = overrides[s.id];
    if (custom && isValidControlCombo(custom) && !used.has(custom)) {
      assigned.set(s.id, custom);
      used.add(custom);
    }
  }
  return specs.map((s) => {
    const customCombo = assigned.get(s.id);
    if (customCombo) {
      return { ...s, keyCombo: customCombo, isCustom: customCombo !== normalizeCombo(s.defaultKey) };
    }
    const def = normalizeCombo(s.defaultKey);
    const keyCombo = def && !used.has(def) ? def : '';
    if (keyCombo) used.add(keyCombo);
    return { ...s, keyCombo, isCustom: false };
  });
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (!target || !(target instanceof Element)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if ((target as HTMLElement).isContentEditable) return true;
  return target.closest('[contenteditable="true"]') !== null;
}

export function useControlOverrides(): Record<string, string> {
  const [overrides, setOverrides] = useState<Record<string, string>>(() => loadControlOverrides());
  useEffect(() => {
    const sync = () => setOverrides(loadControlOverrides());
    window.addEventListener(CHANGE_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(CHANGE_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);
  return overrides;
}

export function useControlBindings(
  specs: Array<ControlSpec & { onRun: () => void }>,
  { enabled = true, paused = false }: { enabled?: boolean; paused?: boolean } = {},
): BoundControl[] {
  const overrides = useControlOverrides();
  const resolved = resolveBindings(specs, overrides);
  const resolvedRef = useRef(resolved);
  resolvedRef.current = resolved;

  useEffect(() => {
    if (!enabled || paused) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || isTypingTarget(e.target)) return;
      if (document.querySelector('.ctrlmap-backdrop, .cmdk-backdrop')) return;
      const combo = eventToCombo(e);
      if (!combo) return;
      const match = resolvedRef.current.find((b) => b.keyCombo === combo);
      if (!match) return;
      e.preventDefault();
      match.onRun();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [enabled, paused]);

  return resolved;
}
