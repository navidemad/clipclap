import { afterEach, expect, test, vi } from 'vitest';
import { draft } from '../src/lib/draft.svelte';
import { activity } from '../src/lib/feedback.svelte';
import * as speech from '../src/lib/speech';
import { whisperProgress } from '../src/lib/whisperProgress';

const read = vi.hoisted(() => vi.fn());
vi.mock('../src/lib/db', () => ({ get: read, put: vi.fn(), commit: vi.fn(), keys: vi.fn(async () => []) }));

afterEach(() => {
  vi.restoreAllMocks();
  read.mockReset();
  draft.reset();
});

test('les passages de Whisper se chevauchent sans annoncer de passage en trop à 30 ou 50 secondes', () => {
  for (const [seconds, count] of [
    [15, 1],
    [30, 1],
    [30.1, 2],
    [50, 2],
    [51, 3],
  ]) {
    const updates = [];
    const { streamer } = whisperProgress(seconds * 16000, (stage) => updates.push(stage));
    for (let i = 1; i <= count; i++) {
      streamer.put();
      streamer.put();
      expect(updates).toHaveLength(i);
      expect(updates.at(-1)).toContain(`Passage ${i} sur ${count}`);
      streamer.end();
    }
    expect(updates.at(-1)).toMatch(/texte/);
  }
});

test('arrêter pendant la lecture de la vidéo ne lance pas Whisper et préserve le texte collé', async () => {
  const pending = Promise.withResolvers();
  read.mockReturnValueOnce(pending.promise);
  const recognize = vi.spyOn(speech, 'recognize').mockResolvedValue({ text: 'Autre version' });
  Object.assign(draft.d, { id: 'tr', transcript: 'Texte collé' });
  const run = draft.transcribe();
  draft.abort();
  pending.resolve(new Blob());
  await run;
  expect(recognize).not.toHaveBeenCalled();
  expect(draft.d.transcript).toBe('Texte collé');
  expect(draft.asr).toBeNull();
  expect(draft.busy).toBe(false);
});

test('le suivi garde le même départ et ne publie ni les paroles ni chaque Mo dans le journal', async () => {
  read.mockResolvedValue(new Blob());
  const save = vi.spyOn(draft, 'save').mockResolvedValue();
  Object.assign(draft.d, { id: 'tr', lang: 'english' });
  const snapshots = [];
  vi.spyOn(speech, 'recognize').mockImplementation(async (_, progress, options) => {
    progress('Chargement du modèle Whisper');
    options.onModelLoad(10);
    options.onModelLoad(30);
    snapshots.push({ ...draft.asr });
    progress('Passage 2 sur 3');
    snapshots.push({ ...draft.asr });
    return { text: 'Mes paroles privées' };
  });
  const start = activity.entries.length;
  await draft.transcribe();
  expect(snapshots[0]).toMatchObject({ title: expect.stringMatching(/anglais/), loadedMB: 30, since: expect.any(Number) });
  expect(snapshots[1]).toMatchObject({ stage: 'Passage 2 sur 3', since: snapshots[0].since });
  expect(snapshots[1].loadedMB).toBeUndefined();
  expect(save).toHaveBeenCalledOnce();
  expect(draft.d.transcript).toBe('Mes paroles privées');
  expect(draft.asr).toBeNull();
  const messages = activity.entries.slice(0, activity.entries.length - start).map((e) => e.text);
  expect(messages.filter((m) => m.includes('Chargement du modèle'))).toHaveLength(1);
  expect(messages.join(' ')).not.toContain('Mes paroles privées');
  expect(messages[0]).toMatch(/terminée en/);
});

test('après le suivi de Whisper, seules les répliques datées permettent de revenir au bon moment de la vidéo', async () => {
  read.mockResolvedValue(new Blob());
  Object.assign(draft.d, { id: 'tr', sourceCues: [{ text: 'Ancien texte', start: 0, end: 1 }] });
  const save = vi.spyOn(draft, 'save').mockResolvedValue();
  const recognize = vi.spyOn(speech, 'recognize').mockResolvedValue({
    text: 'Bonjour. Au revoir.',
    chunks: [
      { text: ' Bonjour. ', timestamp: [1.5, 3] },
      { text: 'Au revoir.', timestamp: [4, null] },
    ],
  });
  await draft.transcribe();
  expect.soft(recognize.mock.calls[0][2].timestamps).toBe(true);
  expect(draft.d.sourceCues).toEqual([{ text: 'Bonjour.', start: 1.5, end: 3 }]);
  expect(draft.d.transcript).toBe('Bonjour. Au revoir.');
  expect(save).toHaveBeenCalledOnce();
});

test('une nouvelle tentative efface l’erreur et un résultat tardif après arrêt ne remplace jamais le texte', async () => {
  read.mockResolvedValue(new Blob());
  Object.assign(draft.d, { id: 'tr', transcript: 'Texte relu' });
  const result = Promise.withResolvers();
  const started = Promise.withResolvers();
  vi.spyOn(speech, 'recognize')
    .mockResolvedValueOnce({ text: ' ' })
    .mockImplementationOnce(async () => {
      started.resolve();
      return result.promise;
    });
  await draft.transcribe();
  expect(draft.asrError).toContain('Aucune voix reconnue');
  expect(draft.asr).toBeNull();
  const run = draft.transcribe();
  await started.promise;
  expect(draft.asrError).toBe('');
  draft.abort();
  result.resolve({ text: 'Réponse tardive' });
  await run;
  expect(draft.d.transcript).toBe('Texte relu');
  expect(draft.asrError).toBe('');
  expect(draft.asr).toBeNull();
});

test('si la sauvegarde échoue, le texte reste disponible à copier sans annonce de succès', async () => {
  read.mockResolvedValue(new Blob());
  draft.d.id = 'tr';
  vi.spyOn(speech, 'recognize').mockResolvedValue({ text: 'Texte à garder' });
  vi.spyOn(draft, 'save').mockRejectedValue(new Error('Disque plein'));
  await draft.transcribe();
  expect(draft.d.transcript).toBe('Texte à garder');
  expect(draft.asrError).toMatch(/non enregistré.*Copie/);
  expect(activity.entries[0].error).toBe(true);
  expect(draft.asr).toBeNull();
});
