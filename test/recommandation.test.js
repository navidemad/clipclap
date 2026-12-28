// @vitest-environment node
import { expect, test } from 'vitest';
import { tons as proposes } from '../src/lib/adaptation';
import { characterStyle } from '../src/lib/characterStyles';
import { conseiller, garderConseils, suivreConseil, tempsDeParole } from '../src/lib/recommandation';

const tons = (c) => c.tons.map((t) => t.id);

test('le conseil cite les mots de l’histoire qui l’ont fait naître, pour que le créateur puisse le juger', () => {
  const c = conseiller({
    dialogues: 'Ma fraise, tu m’as trahi avec cette banane ! Cette trahison, je la vengerai. Les fraises n’oublient pas.',
  });
  expect(c.personnage.styleId).toBe('fruits-humanoides');
  expect(c.personnage.pourquoi).toContain('fraise');
  expect(tons(c)).toContain('drama');
  expect(c.tons[0].pourquoi).toContain('trahi');
});

// Un conseil inventé ferait passer un hasard pour un avis : mieux vaut montrer les styles populaires.
test('sans indice net, aucun conseil n’est donné', () => {
  expect(conseiller({})).toEqual({ tons: [], duree: undefined });
  const isole = conseiller({ idee: 'Une patineuse cherche ses patins et trouve une pomme.' });
  expect(isole.personnage).toBeUndefined();
  expect(isole.tons).toEqual([]);
  // Deux sujets à égalité n’en désignent aucun.
  expect(conseiller({ idee: 'Le chien et le chat gardent le robot. Le robot aime le chien.' }).personnage).toBeUndefined();
});

test('un drame entre proches oriente vers des portraits expressifs, mais jamais avant le sujet de l’histoire', () => {
  expect(conseiller({ idee: 'Ma sœur a menti à mon mari. Quelle trahison !' }).personnage.styleId).toBe('drama-classique');
  expect(conseiller({ idee: 'Ma sœur a menti à mon mari à propos du robot. Le robot a volé, quelle trahison !' }).personnage.styleId).toBe(
    'robots',
  );
});

// Les insultes peuvent faire retirer la vidéo de TikTok : ce ton reste une décision du créateur.
test('le ton trash n’est jamais conseillé', () => {
  expect(tons(conseiller({ dialogues: 'Espèce de sale menteur ! Voleur ! Pourri ! Traître ! Je te déteste !' }))).not.toContain('trash');
});

test('la durée conseillée suit la vidéo, sinon le temps de lecture des dialogues', () => {
  const format = (duree, dialogues) => conseiller({ duree, dialogues }).duree?.format;
  expect([65, 76, 85, 95, 240].map((d) => format(d))).toEqual([65, 'auto', 85, 'longue', 'longue']);
  // Une source d’une minute ou moins ne se conseille jamais telle quelle : TikTok ne la rémunérerait pas.
  expect([15, 45, 60].map((d) => format(d))).toEqual(['auto', 'auto', 'auto']);
  expect(conseiller({ duree: 45 }).duree.pourquoi).toMatch(/45 s.*minute/);
  expect(format(0, 'mot '.repeat(160))).toBe(64);
  expect(tempsDeParole('mot '.repeat(150))).toBe(60);
  // Quelques répliques accompagnent aussi bien un film court qu’un film presque muet.
  expect(format(0, 'mot '.repeat(20))).toBeUndefined();
});

// Le metaprompt prévoit déjà un retournement : le conseiller en plus en empilerait deux.
test('un secret dans l’histoire ne fait plus conseiller un retournement', () => {
  expect(tons(conseiller({ idee: 'Il cache un secret. Elle découvre la vérité dans une lettre secrète.' }))).toEqual([]);
});

test('chaque conseil mène à un style et à un ton qui existent', () => {
  for (const mots of [
    'fraise banane',
    'café tasse',
    'chocolat gâteau',
    'téléphone écran',
    'chien lapin',
    'robot moteur',
    'sœur mari trahison',
  ])
    expect(characterStyle(conseiller({ idee: mots }).personnage?.styleId), mots).toBeTruthy();
  const c = conseiller({ idee: 'secret caché, menti trahi, blague drôle, partie 2' });
  // Un ton conseillé que l’écran ne montre pas se garderait en un clic sans que le créateur le voie.
  for (const id of tons(c)) expect(proposes.some((d) => d.id === id)).toBe(true);
  expect(tons(c)).toHaveLength(2);
});

// « Garder le conseil » est l’action principale de l’écran : elle ne doit jamais défaire un choix du créateur.
test('suivre le conseil ajoute ce qui manque et n’écrase aucun choix déjà fait', () => {
  const conseil = { tons: [{ id: 'drama' }, { id: 'humour' }], duree: { format: 'longue' } };
  expect(suivreConseil('duree', conseil, { options: ['drama'] })).toEqual({ options: ['drama', 'longue'] });
  expect(suivreConseil('duree', { tons: [], duree: { format: 65 } }, { options: [] })).toEqual({ options: [], cible: 65 });
  expect(suivreConseil('ton', conseil, { options: ['longue'], cible: undefined }).options).toEqual(['longue', 'drama', 'humour']);
  // Une durée ou un ton déjà choisis, un conseil déjà en place, un autre écran : rien à proposer.
  for (const reglages of [{ options: [], cible: 45 }, { options: ['courte'] }, { options: ['longue'] }])
    expect(suivreConseil('duree', conseil, reglages)).toBeUndefined();
  // Le ton d’un ancien brouillon compte aussi comme une réponse.
  for (const option of ['humour', 'twist']) expect(suivreConseil('ton', conseil, { options: [option] })).toBeUndefined();
  expect(suivreConseil('duree', { tons: [], duree: { format: 'auto' } }, { options: [] })).toBeUndefined();
  expect(suivreConseil('ambiance', conseil, { options: [] })).toBeUndefined();
});

// Le raccourci saute des écrans que le créateur n’a pas vus : il ne doit rien y défaire, ni revenir sur un refus.
test('garder tous les conseils remplit ce qui n’est pas réglé et laisse chaque réponse déjà donnée', () => {
  const conseil = { tons: [{ id: 'humour' }], duree: { format: 'longue' }, personnage: { styleId: 'robots' } };
  const vide = { options: [], ctype: '' };
  expect(garderConseils(conseil, vide)).toMatchObject({ options: ['longue', 'humour'], styleId: 'robots' });
  expect(garderConseils({ tons: [], duree: { format: 65 } }, vide)).toEqual({ options: [], cible: 65 });
  const regle = garderConseils(conseil, { options: ['drama'], cible: 72, ctype: '', styleId: 'verre' });
  expect(regle).toEqual({ options: ['drama'], cible: 72 });
  for (const perso of [{ ctype: 'parfum' }, { ctype: '', styleDetail: 'cheveux longs' }, { ctype: '', bible: {} }])
    expect(garderConseils(conseil, { options: [], ...perso }).styleId).toBeUndefined();
  // « Automatique » choisi exprès ne laisse aucune trace dans les réglages : seule la liste des écrans tranchés le dit.
  expect(garderConseils(conseil, { ...vide, regles: ['personnages', 'duree', 'ton'] })).toEqual({ options: [], cible: undefined });
});
