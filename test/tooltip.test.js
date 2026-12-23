import { expect, test, vi } from 'vitest';
import { tooltip } from '../src/components/tooltip';

test('un passage furtif ne masque rien, puis les éléments voisins se comparent sans deuxième attente', () => {
  vi.useFakeTimers();
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  const [first, second] = [document.createElement('span'), document.createElement('span')];
  const actions = [tooltip(first, 'Connecté'), tooltip(second, 'Reconnecte ce compte')];
  const tip = () => document.querySelector('[role=tooltip]');
  try {
    first.dispatchEvent(new PointerEvent('pointerenter'));
    vi.advanceTimersByTime(300);
    expect(tip()).toBeNull();
    first.dispatchEvent(new PointerEvent('pointerleave'));
    vi.advanceTimersByTime(500);
    expect(tip()).toBeNull();
    first.dispatchEvent(new PointerEvent('pointerenter'));
    vi.advanceTimersByTime(450);
    expect(tip()?.textContent).toContain('Connecté');
    first.dispatchEvent(new PointerEvent('pointerleave'));
    vi.advanceTimersByTime(100);
    second.dispatchEvent(new PointerEvent('pointerenter'));
    expect(tip()?.textContent).toContain('Reconnecte ce compte');
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(tip()).toBeNull();
  } finally {
    for (const action of actions) action.destroy();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  }
});
