import { expect, test } from 'vitest';
import { dependants, suites } from '../src/lib/suites';

const image = (n, refs) => ({ group: 'scene', kind: 'image', n, out: `scene:${n}`, refs });
const video = (n, charRefs = []) => ({ group: 'scene', kind: 'video', n, out: `video:${n}`, refs: [`scene:${n}`], charRefs });
const jobs = [
  { group: 'char', kind: 'image', out: 'char:INES', refs: [] },
  image(1, ['char:INES']),
  video(1, ['char:INES']),
  // La scène 2 reprend le décor de la scène 1 : elle en dépend sans citer la planche.
  image(2, ['scene:1']),
  video(2),
  image(3, []),
  video(3),
  { group: 'mini', kind: 'image', out: 'mini', refs: ['char:INES'] },
];
const tout = Object.fromEntries(jobs.map((j) => [j.out, true]));
const cles = (out) => dependants(out, jobs).map((j) => j.out);

test('une planche refaite atteint aussi les scènes qui ne la citent que par leur décor, jamais une scène indépendante', () => {
  expect(cles('char:INES')).toEqual(['scene:1', 'video:1', 'scene:2', 'video:2', 'mini']);
  expect(cles('scene:2')).toEqual(['video:2']);
  expect(cles('video:1')).toEqual([]);
});

test('deux scènes qui se citent l’une l’autre ne bouclent pas', () => {
  expect(dependants('scene:1', [image(1, ['scene:2']), image(2, ['scene:1'])]).map((j) => j.out)).toEqual(['scene:2']);
});

test('l’avertissement nomme tout ce que le film perd et compte les générations à prévoir', () => {
  const { retire, ensuite } = suites('char:INES', jobs, tout);
  expect(retire).toContain('les images des scènes 1 et 2, les vidéos des scènes 1 et 2 et la miniature');
  expect(ensuite).toContain('5 générations de plus');
  expect(ensuite).toContain('recréer le MP4');
  // Sous l’image, une ligne suffit : la phrase longue attend la confirmation.
  expect(suites('scene:1', jobs, tout).resume).toBe('L’image de la scène 2 et les vidéos des scènes 1 et 2 en dépendent.');
  expect(suites('scene:3', jobs, tout).resume).toBe('La vidéo de la scène 3 en dépend.');
});

test('seul ce qui existe déjà est annoncé, et rien ne s’affiche quand rien ne dépend de l’image', () => {
  expect(suites('scene:3', jobs, { 'scene:3': true })).toBeUndefined();
  const seule = suites('scene:3', jobs, tout);
  expect(seule.retire).toContain('la vidéo de la scène 3, faite à partir');
  expect(seule.ensuite).toContain('1 génération de plus');
  // Sans vidéo touchée, le MP4 reste valable : ne pas demander de le recréer.
  expect(suites('char:INES', jobs, { mini: true }).ensuite).not.toContain('MP4');
});

// « 1 génération de plus » fait croire à un abonnement : avec Happy Wan, refaire la vidéo perdue se paie en dollars.
test('une vidéo payée à la seconde annonce son prix, une image seule n’en a pas', () => {
  const prix = (secondes) => (secondes ? `environ ${secondes} $` : '');
  const avecDurees = jobs.map((j) => (j.kind === 'video' ? { ...j, duration: 6 } : j));
  expect(suites('scene:3', avecDurees, tout, prix).ensuite).toContain('1 génération de plus, dont environ 6 $ de vidéo.');
  expect(suites('scene:1', avecDurees, tout, prix).ensuite).toContain('dont environ 12 $ de vidéo');
  expect(suites('char:INES', avecDurees, { mini: true }, prix).ensuite).not.toContain('$');
});
