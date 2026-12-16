import { mount, tick, unmount } from 'svelte';
import { expect, test, vi } from 'vitest';
import ProjectStatus from '../src/components/ProjectStatus.svelte';
import { activity, reportIssue, toast, toastState } from '../src/lib/feedback.svelte';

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

test('un échec reste lisible après une confirmation et se retrouve dans le journal après fermeture', async () => {
  vi.useFakeTimers();
  const target = document.createElement('div');
  const app = mount(ProjectStatus, { target, props: { ready: true, failure: '', restored: '' } });
  try {
    const text = 'Dossier refusé. Vérifie les droits.';
    reportIssue(text, 'film');
    toast('Projet enregistré');
    await vi.advanceTimersByTimeAsync(5000);
    expect(target.querySelector('[role=alert]').textContent).toContain(text);
    target.querySelector('button').click();
    await tick();
    expect(target.querySelector('[role=alert]')).toBeNull();
    expect(activity.entries[0]).toMatchObject({ text, error: true, filmId: 'film' });
  } finally {
    await unmount(app);
    vi.useRealTimers();
  }
});
