import { afterEach, expect, test, vi } from 'vitest';
import { compareDialogue, Dialogues, differences } from '../src/lib/dialogues.svelte';
import * as speech from '../src/lib/speech';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

test('la ponctuation de Whisper peut varier mais une menace écourtée ou une quantité différente doit rester visible', () => {
  expect(compareDialogue("J'ai déjà dix secondes !", 'j’ai deja dix secondes.').warning).toBeUndefined();
  expect(compareDialogue('Dix secondes', 'Deux secondes')).toMatchObject({
    heard: 'Deux secondes',
    warning: expect.stringMatching(/différent/),
  });
  expect(compareDialogue('Arrête maintenant', 'Arrête').warning).toBeTruthy();
  expect(compareDialogue('Arrête', '…').warning).toContain('Aucune parole');
});
test('l’orthographe de Whisper sur une vraie prise juste ne propose pas de la refaire, un vrai changement si', () => {
  // Entendu par Whisper Base dans test/fixtures/garage-de-tino/videos/scene-1.mp4, où la voix dit bien le texte.
  const prevu = "T'es viré, Tino ! Tu répares trop bien, mes clients ne reviennent plus !";
  const verdict = (dit) => !!compareDialogue(prevu, dit).warning;
  expect(verdict("T'éviraient, Tino! Tu répères trop bien, mais client ne revienne plus!")).toBe(false);
  // Un bout de réplique oublié ou un mot changé reste à écouter.
  expect(verdict('Tino ! Tu répares trop bien, mes clients ne reviennent plus !')).toBe(true);
  expect(verdict('T’es viré, Tino ! Tu répares trop mal, mes clients ne reviennent plus !')).toBe(true);
  expect(verdict('Bonjour à tous les meilleurs étudiants.')).toBe(true);
  // Une quantité fausse change l’histoire, même dans une longue réplique.
  expect(
    compareDialogue(
      'Trois jours, zéro client. Le premier qui s’arrête, je le garde.',
      'Trois jours, dix clients. Le premier qui s’arrête, je le garde.',
    ).warning,
  ).toBeTruthy();
});
// La transcription écrit souvent « 4 » pour « quatre ». L’alerte propose alors de refaire une vidéo payante déjà juste.
test.each([
  // Trois répliques du film « Le garage de Tino », bien dites par la vidéo.
  ['Quatre ans chez Brando, et il me jette. Demain, j’ouvre mon garage !', '4 ans chez Brando et il me jette. Demain, j’ouvre mon garage.'],
  ['Trois jours, zéro client. Le premier qui s’arrête, je le lâche plus.', '3 jours, zéro client, le premier qui s’arrête, le lâche plus.'],
  [
    'Trente barques, Tino ? Ton loyer double. Demain, ou tu rends les clés !',
    '30 barques, Tino. Ton loyer double. Demain, où tu rends les clés.',
  ],
  // Une réplique courte se compare mot pour mot : le nombre entier doit donc s’écrire comme on le dit.
  ['Deux cents euros !', '200 euros.'],
  ['Vingt et un ans.', '21 ans.'],
  ['Vingt-et-une barques.', '21 barques.'],
  ['Une barque.', '1 barque.'],
  ['Soixante et onze clients.', '71 clients.'],
  ['Quatre-vingts clients.', '80 clients.'],
  ['Quatre-vingt-dix-sept clients.', '97 clients.'],
  ['Mille neuf cent quatre-vingt-un.', '1981.'],
  ['Dix mille euros.', '10 000 euros.'],
  ['Deux millions d’euros.', '2 000 000 d’euros.'],
  ['30 barques.', 'Trente barques.'],
])('un nombre juste, en chiffres ou en lettres, ne fait pas refaire la vidéo : %s', (prevu, dit) => {
  expect(compareDialogue(prevu, dit).warning).toBeUndefined();
});
// Une quantité fausse change l’histoire : reconnaître les chiffres ne doit pas la laisser passer dans une longue réplique.
test.each([
  ['Trente', '40'],
  ['Cent', '200'],
  ['Vingt et un', '20'],
  ['21', '20'],
  ['Cent', '101'],
  ['Un', '2'],
  ['Deux millions', '2 000 000 000'],
])('un nombre différent reste à écouter : %s et %s', (prevu, dit) => {
  const suite = ' barques, Tino ? Ton loyer double. Demain matin, ou tu me rends toutes les clés du garage !';
  expect(compareDialogue(prevu + suite, dit + suite).warning).toBeTruthy();
  expect(compareDialogue(prevu, dit).warning).toBeTruthy();
});
test('le mot souligné dans une réplique à réécouter est celui qui change, pas le nombre écrit en chiffres', () => {
  const soulignes = differences('Deux cents euros demain.', '200 euros hier.').filter((m) => m.changed);
  expect(soulignes.map((m) => m.part)).toEqual(['demain.']);
});
const clip = { n: 1, line: 'Arrête', url: 'blob:1' };
test('une piste illisible ne bloque pas la suite et les scènes sans répliques ne sollicitent jamais Whisper', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response('prise')),
  );
  const recognize = vi.spyOn(speech, 'recognize').mockRejectedValueOnce(new Error()).mockResolvedValueOnce({ text: 'Arrête !' });
  const check = new Dialogues();
  await check.check([clip, { ...clip, url: 'blob:muet', line: '' }, { ...clip, url: '' }, { ...clip, url: 'blob:2' }]);
  expect(recognize).toHaveBeenCalledTimes(2);
  expect(check.results['blob:1'].warning).toContain('impossible');
  expect(check.results['blob:2'].heard).toBe('Arrête !');
  check.watch([{ ...clip, url: 'blob:2' }]);
  expect(Object.keys(check.results)).toEqual(['blob:2']);
});
test('fermer pendant une écoute écarte la réponse tardive et ne lance pas la vidéo suivante', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response('prise')),
  );
  const deferred = Promise.withResolvers();
  const recognize = vi.spyOn(speech, 'recognize').mockReturnValue(deferred.promise);
  const check = new Dialogues();
  const listening = check.check([clip, { ...clip, url: 'blob:2' }]);
  await vi.waitFor(() => expect(recognize).toHaveBeenCalledOnce());
  check.stop();
  expect(recognize.mock.calls[0][2].signal.aborted).toBe(true);
  deferred.resolve({ text: 'Arrête' });
  await listening;
  expect(check.results).toEqual({});
  expect(check.progress).toBe('');
  expect(recognize).toHaveBeenCalledOnce();
});

test('un homophone de Whisper ne justifie pas une nouvelle vidéo, un mot manquant reste à écouter', () => {
  expect(compareDialogue('Regarde ma tache.', 'Regardes m’attache.').warning).toBeUndefined();
  expect(compareDialogue('J’en suis fière.', 'Je suis fier.').warning).toBeTruthy();
  const d = new Dialogues();
  d.results = { a: { heard: 'je suis fier', warning: 'écart' }, b: { warning: 'autre scène' } };
  d.accept('a');
  expect(d.results.a).toEqual({ heard: 'je suis fier', accepted: true });
  expect(d.results.b.warning).toBeTruthy();
});

test('une vidéo reçue pendant l’écoute ne l’arrête pas, une prise remplacée si', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response('prise')),
  );
  const recues = [clip, { ...clip, n: 2, url: 'blob:2' }];
  let attente = Promise.withResolvers();
  const recognize = vi.spyOn(speech, 'recognize').mockImplementation(() => attente.promise);
  const check = new Dialogues();
  check.watch(recues);
  const ecoute = check.check(recues);
  await vi.waitFor(() => expect(recognize).toHaveBeenCalledOnce());
  // Chaque fichier reçu rend une nouvelle liste : les scènes suivantes n’étaient jamais écoutées.
  check.watch([...recues.map((c) => ({ ...c })), { ...clip, n: 3, url: 'blob:3' }]);
  attente.resolve({ text: 'Arrête' });
  await ecoute;
  expect(Object.keys(check.results)).toEqual(['blob:1', 'blob:2']);

  attente = Promise.withResolvers();
  const reprise = check.check(recues);
  await vi.waitFor(() => expect(recognize).toHaveBeenCalledTimes(3));
  check.watch([{ ...clip, url: 'blob:1-bis' }, recues[1]]);
  expect(recognize.mock.calls[2][2].signal.aborted).toBe(true);
  attente.resolve({ text: 'Arrête' });
  await reprise;
  expect(check.results['blob:1']).toBeUndefined();
});

// « 14 Mo lus » ne dit ni quelle scène s’écoute ni combien il en reste.
test('l’avancement compte les scènes du film, jamais les mégaoctets du modèle', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response('prise')),
  );
  const vus = [];
  const check = new Dialogues();
  vi.spyOn(speech, 'recognize').mockImplementation(async (_, progress, options) => {
    progress('Chargement du modèle Whisper');
    expect(check.progress).not.toContain('Whisper');
    options.onModelLoad(14);
    vus.push(check.progress);
    return { text: 'Arrête !' };
  });
  await check.check([clip, { ...clip, n: 4, url: 'blob:2' }]);
  expect(vus).toEqual(['Scène 1 · 1 sur 2 · Préparation de l’écoute…', 'Scène 4 · 2 sur 2 · Préparation de l’écoute…']);
});
