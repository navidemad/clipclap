import { mount, tick, unmount } from 'svelte';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import TroubleshootingLog from '../src/components/TroubleshootingLog.svelte';
import { put } from '../src/lib/db';
import { activity, clearActivity, log } from '../src/lib/feedback.svelte';
import { filterLogs, formatLogs } from '../src/lib/logs/filterLogs';

vi.mock('../src/lib/db', () => ({ put: vi.fn() }));

const at = new Date(2026, 11, 14, 9, 3).getTime();
const entries = [
  { at, text: 'Image reçue' },
  { at, text: 'Vidéo refusée', error: true, filmId: 'film' },
  { at: at - 60000, text: 'Bot absent', error: true },
];
let app: ReturnType<typeof mount>;
beforeEach(() => {
  vi.useFakeTimers();
  vi.mocked(put).mockResolvedValue(undefined);
  activity.entries = [...entries];
  const target = document.createElement('div');
  document.body.append(target);
  app = mount(TroubleshootingLog, {
    target,
    props: {
      get entries() {
        return activity.entries;
      },
      onclear: clearActivity,
    },
  });
});
afterEach(async () => {
  await unmount(app);
  document.body.replaceChildren();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.clearAllMocks();
  vi.useRealTimers();
});

async function click(label: string) {
  const button = Array.from(document.querySelectorAll('button')).find((b) => b.textContent?.trim().startsWith(label));
  if (!button) throw new Error(label);
  button.click();
  await tick();
  await tick();
}

test('un journal vierge explique son rôle et ne propose pas de copier du vide', async () => {
  activity.entries = [];
  await tick();
  expect(document.body.textContent).toContain('Les actions de ClipClap');
  expect(document.querySelector<HTMLButtonElement>('button[title="Aucune action enregistrée."]')?.disabled).toBe(true);
  await click('Erreurs');
  expect(document.body.textContent).toContain('Aucune erreur enregistrée.');
  expect(document.body.textContent).not.toContain('Choisis « Tous »');
});

test('la copie conserve l’ordre et distingue les évènements de la même minute', () => {
  expect(filterLogs(entries, 'all')).toEqual(entries);
  expect(filterLogs(entries, 'errors')).toEqual(entries.slice(1));
  expect(formatLogs(entries)).toBe('[09:03] [INFO] Image reçue\n[09:03] [ERROR] Vidéo refusée\n[09:02] [ERROR] Bot absent');
});

test('la copie des erreurs exclut les autres messages même si leurs heures coïncident', async () => {
  const copy = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue(undefined);
  expect(document.body.textContent).toContain('Erreurs (2)');
  await click('Erreurs');
  const rows = document.querySelectorAll('li');
  expect(rows).toHaveLength(2);
  expect(rows[0].querySelector('svg')).toBeTruthy();
  expect(rows[0].textContent).toContain('Échec');
  expect(document.body.textContent).not.toContain('Image reçue');
  await click('Copier');
  expect(copy).toHaveBeenCalledWith('[09:03] [ERROR] Vidéo refusée\n[09:02] [ERROR] Bot absent');
  expect(document.body.textContent).toContain('Copié');
  await click('Tous');
  expect(document.body.textContent).toContain('Image reçue');
});

test('si le presse-papiers est refusé, proposer la copie manuelle sans annoncer de succès', async () => {
  vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new Error('refus'));
  await click('Copier');
  expect(document.querySelector('[role=alert]')?.textContent).toMatch(/sélectionne/i);
  expect(document.body.textContent).not.toContain('Copié');
});

test('annuler ne supprime rien et confirmer sur Erreurs préserve les succès des films', async () => {
  vi.stubGlobal('confirm', vi.fn().mockReturnValueOnce(false).mockReturnValueOnce(true));
  await click('Erreurs');
  await click('Effacer');
  expect(put).not.toHaveBeenCalled();
  await click('Effacer');
  expect(put).toHaveBeenCalledWith('state', '__activity', [entries[0]]);
  expect(activity.entries).toEqual([entries[0]]);
  expect(document.body.textContent).toContain('Aucune erreur enregistrée.');
});

test('une écriture refusée garde le journal et indique comment réessayer', async () => {
  vi.stubGlobal('confirm', vi.fn().mockReturnValue(true));
  vi.mocked(put).mockRejectedValueOnce(new Error('quota'));
  await click('Effacer');
  expect(activity.entries).toEqual(entries);
  expect(document.querySelector('[role=alert]')?.textContent).toMatch(/réessaie/i);
});

test('un événement arrivé pendant l’effacement reste enregistré sans rétablir les erreurs', async () => {
  let finish: () => void = () => {};
  vi.mocked(put).mockReturnValueOnce(
    new Promise<void>((resolve) => {
      finish = resolve;
    }),
  );
  const pending = clearActivity(activity.entries.slice(1));
  log('Nouvelle erreur', true);
  await vi.advanceTimersByTimeAsync(600);
  finish();
  await pending;
  await vi.advanceTimersByTimeAsync(600);
  expect(activity.entries.map((e) => e.text)).toEqual(['Nouvelle erreur', 'Image reçue']);
  expect(put).toHaveBeenLastCalledWith('state', '__activity', [expect.objectContaining({ text: 'Nouvelle erreur' }), entries[0]]);
});
