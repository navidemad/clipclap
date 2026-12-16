import { expect, test, vi } from 'vitest';
import { toast, toastState } from '../src/lib/feedback.svelte';

test('le créateur qui consulte un autre onglet garde le temps de lire la dernière confirmation', () => {
  vi.useFakeTimers();
  const hidden = vi.spyOn(document, 'hidden', 'get');
  function switchTab(away) {
    hidden.mockReturnValue(away);
    document.dispatchEvent(new Event('visibilitychange'));
  }
  try {
    switchTab(true);
    toast('Image reçue');
    vi.advanceTimersByTime(60000);
    expect(toastState.on).toBe(true);
    switchTab(false);
    vi.advanceTimersByTime(2500);
    switchTab(true);
    vi.advanceTimersByTime(60000);
    switchTab(false);
    vi.advanceTimersByTime(999);
    expect(toastState.on).toBe(true);
    vi.advanceTimersByTime(1);
    expect(toastState.on).toBe(false);

    toast('Premier message');
    vi.advanceTimersByTime(2500);
    switchTab(true);
    toast('Film prêt');
    switchTab(false);
    vi.advanceTimersByTime(3499);
    expect(toastState).toMatchObject({ on: true, text: 'Film prêt' });
    vi.advanceTimersByTime(1);
    expect(toastState.on).toBe(false);
  } finally {
    hidden.mockRestore();
    vi.useRealTimers();
  }
});
