import { describe, expect, test } from 'vitest';
import { analyses, pistes, verdict } from '../src/lib/analyseTikTok.ts';

const JOUR = 24 * 3600 * 1000;
const le = Date.UTC(2026, 11, 28, 12);
const video = (id, age, vues, autres = {}) => ({
  id,
  titre: id,
  creee: le - age * JOUR,
  duree: 70,
  vues,
  likes: null,
  commentaires: null,
  partages: null,
  ...autres,
});
const releve = (videos) => ({ le, nom: 'Tino', abonnes: 100, videos });
const point = (age, vues) => ({ le: le - age * JOUR, abonnes: 100, vues });
/** Un compte qui fait 1 000 vues et 50 j'aime par vidéo, suivi chaque jour depuis dix jours. */
const habitude = ['a', 'b', 'c', 'd'].map((id, i) => video(id, 10 + i, 1000, { likes: 50, commentaires: 20, partages: 20 }));
const suivi = (ids, vuesParJour) =>
  Array.from({ length: 13 }, (_, i) => point(13 - i, {})).map((p) => ({
    ...p,
    vues: Object.fromEntries(
      habitude
        .filter((v) => ids.includes(v.id) && v.creee <= p.le)
        .map((v) => [v.id, Math.min(1000, ((p.le - v.creee) / JOUR) * vuesParJour)]),
    ),
  }));
const tous = suivi(['a', 'b', 'c', 'd'], 200);

describe('comparer une vidéo aux autres', () => {
  test('les vues se comparent au même âge : une vidéo jeune n’est pas en retard sur ses aînées', () => {
    // 600 vues en 2 jours contre 1 000 en dix jours : à 2 jours, les autres n'en avaient que 400.
    const { neuve } = analyses(releve([video('neuve', 2, 600), ...habitude]), tous);
    expect(neuve.mesures.vues).toMatchObject({ valeur: 600, habitude: 400, ecart: 'normal' });
    expect(neuve.jours).toBe(2);
    expect(analyses(releve([video('neuve', 2, 800), ...habitude]), tous).neuve.mesures.vues.ecart).toBe('haut');
    expect(analyses(releve([video('neuve', 2, 200), ...habitude]), tous).neuve.mesures.vues.ecart).toBe('bas');
  });
  test('sans relevé à cet âge, les vues ne se comparent pas plutôt que de s’inventer', () => {
    // Le créateur a connecté son compte hier : personne ne sait combien de vues ses films avaient à deux jours.
    const { neuve } = analyses(releve([video('neuve', 2, 900, { likes: 45 }), ...habitude]), [point(1, { neuve: 450, a: 1000 })]);
    expect(neuve.mesures.vues).toBeUndefined();
  });
  test('un écart qui tient à quelques réactions n’est pas un résultat', () => {
    // Attendu : 15 j'aime sur 300 vues. En recevoir 9 arrive par hasard ; 60 attendus et 20 reçus, non.
    const petit = analyses(releve([video('neuve', 2, 300, { likes: 9 }), ...habitude]), tous).neuve;
    expect(petit.mesures.likes.ecart).toBe('normal');
    const net = analyses(releve([video('neuve', 2, 1200, { likes: 20 }), ...habitude]), tous).neuve;
    expect(net.mesures.likes).toMatchObject({ habitude: 50, ecart: 'bas' });
  });
  test('une vidéo hors norme ne déplace pas l’habitude', () => {
    const virale = video('virale', 9, 900_000, { likes: 400_000 });
    const { neuve } = analyses(releve([video('neuve', 2, 1200, { likes: 60 }), virale, ...habitude]), tous);
    expect(neuve.mesures.likes.habitude).toBe(50);
  });
  test('la vidéo du jour attend, et ne fait pas baisser l’habitude des autres', () => {
    const r = analyses(releve([video('dujour', 0.5, 0, { likes: 0 }), video('neuve', 2, 1200, { likes: 60 }), ...habitude]), tous);
    expect(r.dujour.attente).toBe('age');
    expect(verdict(r.dujour)).toBeUndefined();
    expect(r.neuve.comparees).toBe(4);
  });
  test('trois autres vidéos au moins, sinon la page dit ce qui manque', () => {
    const r = analyses(releve([video('neuve', 2, 1200, { likes: 60 }), ...habitude.slice(0, 2)]), tous);
    expect(r.neuve).toMatchObject({ attente: 'videos', comparees: 2, mesures: {} });
  });
  test('un compteur absent ne compte ni comme zéro ni comme un mauvais résultat', () => {
    const { neuve } = analyses(releve([video('neuve', 2, 1200, { likes: 60, partages: null }), ...habitude]), tous);
    expect(neuve.mesures.partages).toBeUndefined();
    expect(analyses(releve([video('neuve', 2, null), ...habitude]), tous).neuve.attente).toBe('vues');
  });
});

describe('pistes', () => {
  const mesure = (ecart) => ({ valeur: 1, habitude: 1, ecart });
  const lire = (mesures) => pistes({ jours: 7, comparees: 5, mesures });
  test('peu vue mais très aimée : l’histoire se garde, l’ouverture change', () => {
    // Conseiller de changer l'histoire ferait perdre ce qui plaît : ce sont les premières secondes qui n'ont pas retenu.
    const { garder, essayer } = lire({ vues: mesure('bas'), likes: mesure('haut') });
    expect(garder.join()).toMatch(/personnages/);
    expect(essayer[0]).toMatch(/L’histoire plaît/);
    expect(essayer.join()).toMatch(/première image/);
  });
  test('chaque écart donne une piste, un résultat habituel n’en donne aucune', () => {
    expect(lire({ partages: mesure('bas') })).toMatchObject({ garder: [], essayer: [expect.stringMatching(/envoyer/)] });
    expect(lire({ vues: mesure('normal') })).toEqual({ garder: [], essayer: [] });
  });
  test('un résultat bon et mauvais à la fois ne se résume pas à l’un des deux', () => {
    const de = (...ecarts) => verdict({ jours: 7, comparees: 5, mesures: { vues: mesure(ecarts[0]), likes: mesure(ecarts[1]) } });
    expect([de('haut', 'bas'), de('haut', 'normal'), de('bas', 'normal'), de('normal', 'normal')]).toEqual([
      'mitige',
      'haut',
      'bas',
      'normal',
    ]);
  });
});
