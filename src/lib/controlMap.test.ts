import { beforeEach, describe, expect, it } from 'vitest';
import {
  CONTROL_STORAGE_KEY,
  eventToCombo,
  isValidControlCombo,
  loadControlOverrides,
  normalizeCombo,
  resetControlBinding,
  resolveBindings,
  setControlBinding,
} from './controlMap';

describe('controlMap sistema de mapeo funcional', () => {
  beforeEach(() => {
    window.localStorage.removeItem(CONTROL_STORAGE_KEY);
  });

  it('normaliza combinaciones y bloquea teclas peligrosas o sin modificador', () => {
    expect(normalizeCombo('alt + 1')).toBe('Alt+1');
    expect(normalizeCombo('ctrl+shift+k')).toBe('Ctrl+Shift+K');
    expect(isValidControlCombo('Alt+1')).toBe(true);
    expect(isValidControlCombo('F4')).toBe(true);
    expect(isValidControlCombo('a')).toBe(false);
    expect(isValidControlCombo('F12')).toBe(false);
    expect(isValidControlCombo('Ctrl+C')).toBe(false);
    expect(isValidControlCombo('Ctrl+U')).toBe(false);
  });

  it('lee códigos físicos en teclados con teclas Alt modificadas', () => {
    expect(
      eventToCombo({ ctrlKey: false, metaKey: false, altKey: true, shiftKey: false, key: '¡', code: 'Digit1' }),
    ).toBe('Alt+1');
    expect(
      eventToCombo({ ctrlKey: false, metaKey: false, altKey: true, shiftKey: false, key: 'µ', code: 'KeyM' }),
    ).toBe('Alt+M');
  });

  it('permite personalizar controles sin colisiones y restablecer valores por defecto', () => {
    const specs = [
      { id: 'a1', scope: 'admin' as const, group: 'Panel', label: 'Uno', description: 'Uno', defaultKey: 'Alt+1', onRun: () => {} },
      { id: 'a2', scope: 'admin' as const, group: 'Panel', label: 'Dos', description: 'Dos', defaultKey: 'Alt+2', onRun: () => {} },
    ];
    expect(setControlBinding('a1', 'Alt+9', ['a1', 'a2'])).toBe(true);
    const resolved = resolveBindings(specs, loadControlOverrides());
    expect(resolved.find((r) => r.id === 'a1')?.keyCombo).toBe('Alt+9');
    expect(resolved.find((r) => r.id === 'a1')?.isCustom).toBe(true);
    expect(resolved.find((r) => r.id === 'a2')?.keyCombo).toBe('Alt+2');

    // Al asignar la misma tecla a otra acción, resuelve la colisión limpiamente
    expect(setControlBinding('a2', 'Alt+9', ['a1', 'a2'])).toBe(true);
    const afterSwap = resolveBindings(specs, loadControlOverrides());
    expect(afterSwap.find((r) => r.id === 'a2')?.keyCombo).toBe('Alt+9');
    expect(afterSwap.find((r) => r.id === 'a1')?.keyCombo).toBe('Alt+1');

    resetControlBinding();
    expect(loadControlOverrides()).toEqual({});
  });
});
