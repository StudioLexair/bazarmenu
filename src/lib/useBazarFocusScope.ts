import { useEffect, useRef, type RefObject } from 'react';

/** Keyboard containment, scroll locking and focus restoration for merchant overlays. */
export function useBazarFocusScope(active: boolean, container: RefObject<HTMLElement | null>, dismiss: () => void, initialSelector?: string) {
  const dismissRef = useRef(dismiss);
  dismissRef.current = dismiss;
  useEffect(() => {
    if (!active || !container.current) return;
    const root = container.current;
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const focusable = () => Array.from(root.querySelectorAll<HTMLElement>('button:not(:disabled),a[href],input:not(:disabled),select:not(:disabled),textarea:not(:disabled),[tabindex="0"]'))
      .filter(el => !el.hidden && !el.closest('[hidden],[inert]') && getComputedStyle(el).display !== 'none' && getComputedStyle(el).visibility !== 'hidden');
    (initialSelector ? root.querySelector<HTMLElement>(initialSelector) : null)?.focus();
    if (!root.contains(document.activeElement)) (focusable()[0] ?? root).focus();
    const keydown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); dismissRef.current(); }
      if (event.key !== 'Tab') return;
      const list = focusable();
      if (!list.length) { event.preventDefault(); root.focus(); return; }
      const first = list[0], last = list[list.length - 1];
      if (event.shiftKey && (document.activeElement === first || !root.contains(document.activeElement))) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && (document.activeElement === last || !root.contains(document.activeElement))) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', keydown);
    return () => {
      document.removeEventListener('keydown', keydown);
      document.body.style.overflow = overflow;
      if (previous?.isConnected && previous !== document.body && previous !== document.documentElement) previous.focus();
      else document.querySelector<HTMLElement>('[data-bazar-focus-fallback]')?.focus();
    };
  }, [active, container, initialSelector]);
}
