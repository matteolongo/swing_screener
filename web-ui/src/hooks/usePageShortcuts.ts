import { useEffect, useRef } from 'react';

export interface PageShortcuts {
  onSearch?: () => void;
  onEscape?: () => void;
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);
}

/**
 * Page-level DESIGN.md shortcuts: / focuses search, Esc closes the detail panel.
 * (j/k are handled by each list for its focused rows.) Ignored while typing, so Esc
 * keeps clearing a search box, with modifier keys, and while a modal dialog (which
 * handles its own Esc) is open.
 */
export function usePageShortcuts(shortcuts: PageShortcuts): void {
  const latest = useRef(shortcuts);
  latest.current = shortcuts;

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      if (isTypingTarget(event.target)) return;
      const handler = { Escape: latest.current.onEscape, '/': latest.current.onSearch }[event.key];
      if (handler) {
        handler();
        event.preventDefault();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, []);
}
