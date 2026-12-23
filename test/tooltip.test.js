import { mount, tick, unmount } from 'svelte';
import { expect, test, vi } from 'vitest';
import Accounts from '../src/components/Accounts.svelte';

test('un passage furtif ne masque rien, puis les comptes voisins se comparent sans deuxième attente', async () => {
  vi.useFakeTimers();
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  const target = document.createElement('div');
  const app = mount(Accounts, { target, props: { conn: { gpt: 'ok', grok: 'bad', claude: 'unknown' }, oncheck: vi.fn() } });
  const [first, second] = target.querySelectorAll('[data-tip-right]');
  const tip = () => document.querySelector('[role=tooltip]');
  try {
    await tick();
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
    await unmount(app);
    vi.unstubAllGlobals();
    vi.useRealTimers();
  }
});
