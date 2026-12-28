import { expect, test } from 'vitest';
import {
  annonceVerification,
  bilanVerification,
  controleSousTitres,
  correctionVideo,
  ecartCalage,
  parUrgence,
  propositionCalage,
  propositionImage,
  propositionsVideos,
  resumeVerification,
} from '../src/lib/controles';
import { corrigerPrompt } from '../src/lib/correction';

const clip = (n, reste = {}) => ({ n, title: '', expected: 6, line: 'Reviens !', url: `/media/${n}`, report: { warnings: [] }, ...reste });

test('« Rien à vérifier » attend que tout ait été regardé : un contrôle jamais lancé ne vaut pas un feu vert', () => {
  const vide = { videos: 0, images: 0, dialogues: 0 };
  expect(bilanVerification(0, false, { ...vide, videos: 2 })).toBeUndefined();
  expect(bilanVerification(0, true, vide).ton).toBe('cours');
  expect(bilanVerification(0, false, vide).texte).toBe('Rien à vérifier');
  expect(bilanVerification(2, false, vide)).toEqual({ ton: 'attention', texte: '2 points à voir' });
  // Sans avis visuel, la vidéo n’a pas été regardée : elle ne figure pas dans ce qui va bien.
  expect(resumeVerification([clip(1)], 0)).toBe('');
  expect(resumeVerification([clip(1, { findings: [], dialogue: { heard: 'Reviens !' } })], 2)).toBe(
    'Rien à signaler sur 1 vidéo, 1 dialogue et 2 images.',
  );
});

test('la phrase dit ce qui part et chez qui, sans chiffres, et ne parle pas d’abonnement pour une écoute locale', () => {
  expect(annonceVerification({ videos: 3, images: 5, dialogues: 2 }, 'Claude')).toBe(
    'L’IA envoie des vues des vidéos à ChatGPT et les images à Claude, avec ton abonnement. Les voix s’écoutent sur ton ordinateur.',
  );
  expect(annonceVerification({ videos: 3, images: 5, dialogues: 0 }, 'ChatGPT')).toBe(
    'L’IA envoie des vues des vidéos et les images à ChatGPT, avec ton abonnement.',
  );
  // Ce qui est local ne doit pas laisser croire à une dépense.
  expect(annonceVerification({ videos: 0, images: 0, dialogues: 1 }, 'Claude')).toBe('Les voix s’écoutent sur ton ordinateur.');
});

test('une vidéo signalée donne une seule proposition, avec la correction qui partira', () => {
  const alerte = { t: 2, detail: 'Deux badges sur la veste.', correction: 'Un seul badge sur la veste.' };
  const [p, ...autres] = propositionsVideos([
    clip(1, { findings: [alerte], report: { warnings: ['Vers 2,0 s · Deux badges sur la veste.'], refaire: true } }),
    clip(2),
  ]);
  expect(autres).toEqual([]);
  expect(p).toMatchObject({ cle: 'video:1', correction: 'Un seul badge sur la veste.', sure: true });
  // Décrit tel quel dans la consigne, le défaut serait demandé une seconde fois.
  const [brute] = propositionsVideos([clip(1, { findings: [{ ...alerte, correction: undefined }], report: { warnings: ['x'] } })]);
  expect(brute.correction).toBe('Éviter ce défaut de la prise précédente : Deux badges sur la veste.');
  // Une alerte écartée par une ancienne version ne repart pas dans la consigne.
  const [ecartee] = propositionsVideos([clip(1, { findings: [{ ...alerte, avis: 'ecartee' }], report: { warnings: ['Durée courte'] } })]);
  expect(ecartee.correction).not.toContain('badge');
});

test('refaire ne part jamais avec la même consigne, même sans avis de l’IA', () => {
  // « Si je la refais, elle sera pareille ? » Une mesure locale, une voix différente ou un contrôle en échec doivent changer le texte.
  const corrections = ['Image éclairée.', 'Voix audibles.'];
  expect(correctionVideo(clip(1, { report: { warnings: ['Écran noir', 'Son absent'], corrections } }))).toBe(
    'Image éclairée. Voix audibles.',
  );
  const dialogue = { heard: 'Viens', warning: 'Dialogue différent.' };
  expect(correctionVideo(clip(1, { dialogue }))).toContain('mot pour mot');
  for (const seul of [clip(1), clip(1, { dialogue: { warning: 'Écoute impossible.' } })])
    expect(corrigerPrompt('Consigne.', correctionVideo(seul))).toContain('Correction ciblée');
  // Trop de défauts pour la place disponible : les premiers passent, jamais un texte refusé.
  const longs = Array.from({ length: 4 }, (_, i) => ({ t: i, detail: 'x', correction: `${i} ${'mot '.repeat(60)}fin.` }));
  const tout = correctionVideo(clip(1, { findings: longs, report: { warnings: ['x'], corrections } }));
  expect(tout).toMatch(/^0 .*1 /);
  expect(corrigerPrompt('', tout)).toBeTruthy();
});

test('ce qui est réparable passe avant ce qui demande un regard', () => {
  const [p] = propositionsVideos([
    clip(1, { dialogue: { heard: 'Viens', warning: 'Dialogue différent.' }, report: { warnings: ['Dialogue différent.'] } }),
  ]);
  expect(p.sure).toBe(false);
  const avis = { verdict: 'refaire', raison: 'Main en trop.' };
  const image = propositionImage({ out: 'scene:2', label: 'Image 2', n: 2 }, { ...avis, correction: 'Deux mains.' });
  expect(parUrgence([p, image]).map((x) => x.cle)).toEqual(['scene:2', 'video:1']);
  expect(propositionImage({ out: 'scene:2', label: 'Image 2' }, avis).correction).toContain('Main en trop.');
  expect(propositionImage({ out: 'scene:2', label: 'Image 2' }, { verdict: 'garder', raison: 'Bien.' })).toBeUndefined();
});

test('un calage ne se propose que s’il se voit : sous un tiers de seconde, le créateur serait dérangé pour rien', () => {
  const actuels = [
    { start: 0, end: 1 },
    { start: 2, end: 3 },
  ];
  expect(ecartCalage(actuels, [actuels[0], { start: 2.8, end: 3.5 }])).toBeCloseTo(0.8);
  // Découpage différent : seuls le début et la fin de la scène se comparent.
  expect(ecartCalage(actuels, [{ start: 0.1, end: 3.5 }])).toBeCloseTo(0.5);
  expect(propositionCalage([{ n: 1, ecart: 0.2 }])).toBeUndefined();
  const p = propositionCalage([
    { n: 1, ecart: 0.2 },
    { n: 3, ecart: 0.84 },
  ]);
  expect(p.constats[0]).toContain('la scène 3, jusqu’à 0,8 s');
});

test('douze scènes muettes ne s’énumèrent pas : la liste ne sert qu’à trouver les scènes en défaut', () => {
  const muettes = [1, 2, 3].map((n) => ({ n, calage: 'estime' }));
  expect(controleSousTitres(muettes).texte).toBe('Sous-titres à vérifier · aucune voix repérée');
  expect(controleSousTitres([...muettes, { n: 4, calage: 'cale' }]).texte).toMatch(/les scènes 1, 2, 3$/);
});
