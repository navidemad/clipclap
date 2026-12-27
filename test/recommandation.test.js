// @vitest-environment node
import { expect, test } from 'vitest';
import { directions } from '../src/lib/adaptation';
import { characterStyle } from '../src/lib/characterStyles';
import { conseiller, tempsDeParole } from '../src/lib/recommandation';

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
  expect([15, 45, 76, 95, 240].map((d) => format(d))).toEqual(['courte', 45, 'auto', 'longue', 'longue']);
  expect(format(0, 'mot '.repeat(150))).toBe(60);
  expect(tempsDeParole('mot '.repeat(150))).toBe(60);
  // Quelques répliques accompagnent aussi bien un film court qu’un film presque muet.
  expect(format(0, 'mot '.repeat(20))).toBeUndefined();
});

test('une source en plusieurs parties propose une fin ouverte', () => {
  expect(tons(conseiller({ legende: 'La revanche, partie 3 #drama' }))).toContain('suite');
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
  for (const id of tons(c)) expect(directions.some((d) => d.id === id)).toBe(true);
  expect(tons(c)).toHaveLength(4);
});
