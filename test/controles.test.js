import { expect, test } from 'vitest';
import { bilanControles, controleDialogues, controleSousTitres, controleVideos } from '../src/lib/controles';

const clip = (n, reste = {}) => ({ n, title: '', expected: 6, line: 'Reviens !', url: `/media/${n}`, report: { warnings: [] }, ...reste });

test('un dialogue jamais écouté compte comme un geste attendu : il était écrit en petit, sous un bilan tout vert', () => {
  const dialogues = controleDialogues([clip(1)]);
  expect(dialogues).toEqual({ ton: 'attention', texte: '1 dialogue à écouter' });
  expect(bilanControles([dialogues, controleVideos([clip(1)])]).texte).toBe('1 point à voir');
});

test('un écart entendu passe avant les dialogues restants, et les deux nombres restent lisibles', () => {
  const ecart = { heard: 'Viens !', warning: 'Dialogue différent.' };
  expect(controleDialogues([clip(1, { dialogue: ecart }), clip(2), clip(3)]).texte).toBe('1 dialogue à réécouter · 2 à écouter');
  expect(controleDialogues([clip(1, { dialogue: { heard: 'Reviens !' } })]).ton).toBe('ok');
});

test('une vidéo sans piste sonore n’a rien à écouter : elle se signale dans le contrôle des vidéos', () => {
  const muette = clip(1, { report: { noAudioTrack: true, warnings: ['Aucune piste sonore malgré le dialogue prévu.'] } });
  expect(controleDialogues([muette])).toBeUndefined();
  expect(controleVideos([muette])).toEqual({ ton: 'attention', texte: '1 vidéo à vérifier' });
});

test('« Rien à vérifier » attend la fin des analyses, et un geste attendu passe avant une analyse en cours', () => {
  const cours = controleVideos([clip(1, { report: undefined })]);
  const calage = controleSousTitres([{ n: 1, calage: 'cale' }]);
  expect(bilanControles([calage, cours]).ton).toBe('cours');
  expect(bilanControles([controleSousTitres([{ n: 2, calage: 'estime' }]), cours]).ton).toBe('attention');
  expect(bilanControles([calage, controleVideos([clip(1)])]).texte).toBe('Rien à vérifier');
});

test('douze scènes muettes ne s’énumèrent pas : la liste ne sert qu’à trouver les scènes en défaut', () => {
  const muettes = [1, 2, 3].map((n) => ({ n, calage: 'estime' }));
  expect(controleSousTitres(muettes).texte).toBe('Sous-titres à vérifier · aucune voix repérée');
  expect(controleSousTitres([...muettes, { n: 4, calage: 'cale' }]).texte).toMatch(/les scènes 1, 2, 3$/);
});
