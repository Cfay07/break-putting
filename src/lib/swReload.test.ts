import { describe, expect, it, vi } from 'vitest';
import { reloadWhenHidden } from './swReload';

function fakeDoc(state: DocumentVisibilityState) {
  const listeners: (() => void)[] = [];
  const doc = {
    visibilityState: state,
    addEventListener: (_: string, fn: () => void) => listeners.push(fn),
  };
  const set = (s: DocumentVisibilityState) => {
    doc.visibilityState = s;
    listeners.forEach((fn) => fn());
  };
  return { doc: doc as unknown as Document, set };
}

describe('a new build taking over', () => {
  it('does not reload a page you are looking at', () => {
    const { doc } = fakeDoc('visible');
    const reload = vi.fn();
    reloadWhenHidden(doc, reload)();
    expect(reload).not.toHaveBeenCalled();
  });

  it('reloads once you leave the app, and only once', () => {
    const { doc, set } = fakeDoc('visible');
    const reload = vi.fn();
    reloadWhenHidden(doc, reload)();
    set('hidden');
    set('visible');
    set('hidden');
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('reloads straight away when the app is already out of sight', () => {
    const { doc } = fakeDoc('hidden');
    const reload = vi.fn();
    reloadWhenHidden(doc, reload)();
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('leaves the page alone when no new build came', () => {
    const { doc, set } = fakeDoc('visible');
    const reload = vi.fn();
    reloadWhenHidden(doc, reload);
    set('hidden');
    expect(reload).not.toHaveBeenCalled();
  });
});
