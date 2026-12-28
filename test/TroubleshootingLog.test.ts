import { mount, tick, unmount } from 'svelte';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import HelpView from '../src/components/HelpView.svelte';
import TroubleshootingLog from '../src/components/TroubleshootingLog.svelte';
import { put } from '../src/lib/db';
import { activity, clearActivity, log } from '../src/lib/feedback.svelte';
import { filterLogs } from '../src/lib/logs/filterLogs';
import { rapport } from '../src/lib/logs/rapport';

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

test('un journal vierge explique son rôle et ne propose pas d’effacer du vide', async () => {
  activity.entries = [];
  await tick();
  expect(document.body.textContent).toContain('Les actions de ClipClap');
  expect(document.querySelector<HTMLButtonElement>('button[title="Aucune action enregistrée."]')?.disabled).toBe(true);
  await click('Erreurs');
  expect(document.body.textContent).toContain('Aucune erreur enregistrée.');
  expect(document.body.textContent).not.toContain('Choisis « Tous »');
});

test('le rapport garde tout le journal, daté et dans l’ordre', () => {
  expect(filterLogs(entries, 'all')).toEqual(entries);
  expect(filterLogs(entries, 'errors')).toEqual(entries.slice(1));
  // Plusieurs jours tiennent dans le journal : une heure seule ne situerait pas la panne.
  const texte = rapport({ Version: '0.12.0' }, entries, at);
  expect(texte).toContain('Version : 0.12.0');
  expect(texte).toContain('3 lignes, dont 2 en erreur');
  expect(texte.split('\n').slice(-3)).toEqual([
    '[14/12/2026 09:03:00] [INFO] Image reçue',
    '[14/12/2026 09:03:00] [ERREUR] Vidéo refusée',
    '[14/12/2026 09:02:00] [ERREUR] Bot absent',
  ]);
});

// Le rapport quitte l'ordinateur : il part dans un message, parfois sur un canal public.
test.each([
  ['un jeton', 'Refus : Authorization: Bearer abcDEF123456.ghi', 'abcDEF123456'],
  ['une clé Higgsfield', 'Key 7f3c1c1e-5f2b-4c55-9f0b-2f6a1b7f9e10:9d3fae0c71b24e6fa1c2b3d4e5f60718 refusée', '9d3fae0c71b2'],
  ['une clé d’API', 'Clé sk-ant-api03-abcdefghijkl refusée', 'abcdefghijkl'],
  ['un lien signé', 'Échec de https://api.apify.com/v2/x?token=court12&a=1', 'court12'],
  ['une adresse', 'Connecté avec tino.garage@example.com', 'tino.garage'],
  ['un dossier de session sur Mac', 'ENOENT /Users/tinogarage/Movies/film.mp4', 'tinogarage'],
  ['un dossier de session sous Windows', 'ENOENT C:\\Users\\Tino Garage\\Videos\\film.mp4', 'Tino Garage'],
  ['un compte TikTok', 'Vidéo de @tino.garage introuvable', 'tino.garage'],
])('le rapport ne laisse pas sortir %s', (_, text, secret) => {
  const texte = rapport({}, [{ at, text, error: true }]);
  expect(texte).toContain('masqué');
  expect(texte).not.toContain(secret);
});

test('le rapport joint les échanges avec Dreamina, masqués eux aussi, et se copie même s’ils manquent', async () => {
  const ligne = '[2026-12-28 21:00:00.000] [info]  Dreamina · node run · sortie 13 · tino@example.com';
  const texte = rapport({ Version: '0.12.0' }, entries, at, [ligne]);
  expect(texte).toContain('Dreamina · 1 dernières commandes');
  expect(texte).toContain('node run · sortie 13 · [adresse masquée]');
  expect(texte.indexOf('node run')).toBeLessThan(texte.indexOf('Journal ·'));
  expect(rapport({}, entries, at)).not.toContain('Dreamina');

  await unmount(app);
  const journal = vi.fn().mockResolvedValueOnce([ligne]).mockRejectedValueOnce(new Error('illisible'));
  vi.stubGlobal('studio', { dreamina: { journal } });
  const copie = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue(undefined);
  app = mount(HelpView, { target: document.body, props: {} });
  await click('Copier le rapport');
  await vi.waitFor(() => expect(copie.mock.lastCall?.[0]).toContain('node run · sortie 13'));
  await click('Copier le rapport');
  await vi.waitFor(() => expect(copie).toHaveBeenCalledTimes(2));
  expect(copie.mock.lastCall?.[0]).toContain('Image reçue');
});

test('le filtre des erreurs exclut les autres messages même si leurs heures coïncident', async () => {
  expect(document.body.textContent).toContain('Erreurs (2)');
  await click('Erreurs');
  const rows = document.querySelectorAll('li');
  expect(rows).toHaveLength(2);
  expect(rows[0].querySelector('svg')).toBeTruthy();
  expect(rows[0].textContent).toContain('Échec');
  expect(document.body.textContent).not.toContain('Image reçue');
  await click('Tous');
  expect(document.body.textContent).toContain('Image reçue');
});

test('si le presse-papiers est refusé, proposer la copie manuelle sans annoncer de succès', async () => {
  await unmount(app);
  const copie = vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValueOnce(new Error('refus')).mockResolvedValueOnce(undefined);
  app = mount(HelpView, { target: document.body, props: {} });
  await click('Copier le rapport');
  await vi.waitFor(() => expect(document.querySelector('[role=alert]')?.textContent).toMatch(/sélectionne/i));
  expect(document.body.textContent).not.toContain('Rapport copié');
  await click('Copier le rapport');
  await vi.waitFor(() => expect(document.body.textContent).toContain('Rapport copié'));
  // Filtrer le journal à l’écran ne retire rien du rapport.
  expect(copie.mock.lastCall?.[0]).toContain('Image reçue');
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
