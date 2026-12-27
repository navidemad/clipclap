import { expect, test } from 'vitest';
import { bilanFilm, coutFilm, coutsAChercher, delaiMinutes, dureeHabituelle, lireBilan } from '../src/lib/bilan';

const demandes = [
  { sortie: 'mini', ms: 4400, reprise: false },
  { sortie: 'video:1', ms: 15000, reprise: false },
  { sortie: 'video:1', ms: 20000, reprise: true },
];
test('les tarifs inconnus ne rendent pas gratuites les vidéos, un zéro explicite est admis', () => {
  const partiel = bilanFilm({ demandes, image: 0.1 });
  expect(partiel.cout).toBeUndefined();
  expect(partiel.services[0].cout).toBe(0.1);
  expect(bilanFilm({ demandes, image: 0.1, video: 0 }).cout).toBe(0.1);
});
test('les relances pèsent dans le coût et dans le temps, une interruption ne crée pas une nuit d’attente', () => {
  const b = bilanFilm({ demandes: [...demandes, { sortie: 'scene:2', reprise: false }], image: 0.1, video: 0.5 });
  expect(b).toMatchObject({ nombre: 4, reprises: 1, incompletes: 1, ms: 39400, cout: 1.2 });
  expect(b.details[0]).toMatchObject({ sortie: 'video:1', ms: 35000, cout: 1, reprises: 1 });
});

test('les dollars d’Higgsfield restent à part des tarifs en euros et survivent à une sauvegarde', () => {
  const b = lireBilan({
    video: 0.1,
    demandes: [
      { sortie: 'video:1', reprise: false, ms: 10 },
      { sortie: 'video:2', reprise: false, ms: 10, moteur: 'magi', usd: 0.48 },
      { sortie: 'video:2', reprise: true, ms: 10, moteur: 'magi', usd: 0 },
      { sortie: 'video:3', reprise: false, ms: 10, moteur: 'wan', usd: 0.6 },
    ],
  });
  const bilan = bilanFilm(b);
  // Additionner les deux monnaies ou compter Happy Wan au tarif Grok fausserait la dépense affichée.
  expect([bilan.cout, bilan.usd]).toEqual([0.1, 1.08]);
  expect(bilan.services.find((s) => s.nom === 'Vidéos Grok').nombre).toBe(1);
  expect(bilan.services.find((s) => s.nom === 'Vidéos Magi 2')).toMatchObject({ nombre: 2, cout: undefined, usd: 0.48 });
  expect(bilan.services.find((s) => s.nom === 'Vidéos Happy Wan')).toMatchObject({ nombre: 1, usd: 0.6 });
  expect(() => lireBilan({ demandes: [{ sortie: 'video:1', reprise: false, moteur: 'magi', usd: -1 }] })).toThrow(/invalide/);
});

test('l’attente annoncée suit les fichiers reçus dans ce film, pas les refus immédiats', () => {
  const demandes = [
    { sortie: 'video:1', reprise: false, ms: 2_000, moteur: 'wan', usd: 0 },
    { sortie: 'video:1', reprise: true, ms: 300_000, moteur: 'wan', usd: 0.3 },
    { sortie: 'video:2', reprise: false, ms: 900_000, moteur: 'wan', usd: 0.3 },
    { sortie: 'video:3', reprise: false, ms: 20_000 },
    { sortie: 'video:4', reprise: false, moteur: 'wan', usd: 0.3 },
  ];
  // La scène 2 a dépassé le délai sans rien rendre : l’inclure annoncerait une attente trop longue.
  const recu = (sortie) => sortie !== 'video:2';
  expect(dureeHabituelle({ demandes }, 'wan', recu)).toBe(300_000);
  expect(dureeHabituelle({ demandes }, 'grok', recu)).toBe(20_000);
  expect(dureeHabituelle(undefined, 'wan', recu)).toBe(240_000);
  // Aucune mesure réelle de Magi 2 : pas de durée inventée.
  expect(dureeHabituelle({ demandes }, 'magi', recu)).toBeUndefined();
});

// Un délai trop court ferait passer une vidéo payée pour perdue, et pousserait à la repayer.
test('le délai s’allonge avec les demandes lentes de ce service et ne descend jamais sous sa valeur de départ', () => {
  const min = 60_000;
  const video = (n, ms, moteur) => ({ sortie: `video:${n}`, reprise: false, ms, ...(moteur && { moteur, usd: 0.3 }) });
  const tout = () => true;
  expect([delaiMinutes(undefined, 'gpt', tout), delaiMinutes(undefined, 'wan', tout)]).toEqual([8, 15]);
  // Un service rapide aujourd’hui peut ralentir demain.
  expect(delaiMinutes({ demandes: [video(1, min)] }, 'grok', tout)).toBe(15);
  const demandes = [video(1, 2 * min, 'wan'), video(2, 9.5 * min, 'wan'), video(3, 3 * min, 'wan')];
  expect(delaiMinutes({ demandes }, 'wan', tout)).toBe(29);
  // Les vidéos d’un autre moteur et celles jamais reçues ne disent rien de cette attente.
  expect(delaiMinutes({ demandes }, 'grok', tout)).toBe(15);
  expect(delaiMinutes({ demandes }, 'wan', (sortie) => sortie !== 'video:2')).toBe(15);
  // Un ordinateur en veille pendant la demande ne bloque pas la file des heures.
  expect(delaiMinutes({ demandes: [video(1, 600 * min), { sortie: 'mini', reprise: false, ms: 600 * min }] }, 'grok', tout)).toBe(60);
  expect(delaiMinutes({ demandes: [{ sortie: 'mini', reprise: false, ms: 600 * min }] }, 'gpt', tout)).toBe(30);
});

test('le coût affiché ne fait jamais passer pour gratuit ce qui a consommé un abonnement', () => {
  const wan = { sortie: 'video:2', reprise: false, moteur: 'wan', usd: 0.6 };
  const lu = (b) => coutFilm(b).replace(/\s/g, ' ');
  // Un film sans demande suivie n'a pas coûté zéro : on n'en sait rien, donc on n'écrit rien.
  expect([lu(undefined), lu({ demandes: [] })]).toEqual(['', '']);
  expect(lu({ demandes })).toBe('Abonnements');
  expect(lu({ demandes: [...demandes, wan] })).toBe('0,60 $US au plus + abonnements');
  expect(lu({ demandes: [wan] })).toBe('0,60 $US au plus');
  // Le coût relevé chez Higgsfield n'est plus un maximum.
  expect(lu({ demandes: [{ ...wan, reel: 0.27 }] })).toBe('0,27 $US');
  expect(lu({ demandes: [...demandes, wan], image: 0.1, video: 0.5 })).toBe('1,10 € + 0,60 $US au plus');
});

test('le coût relevé remplace le prix accepté, survit à une sauvegarde et n’est plus redemandé', () => {
  const b = lireBilan({
    demandes: [
      { sortie: 'video:1', reprise: false, ms: 10, moteur: 'wan', usd: 0.6, reel: 0.27, id: 'secret' },
      { sortie: 'video:2', reprise: false, ms: 10, moteur: 'wan', usd: 1 },
      // Vidéo échouée, non facturée : il n'y a rien à chercher.
      { sortie: 'video:3', reprise: false, ms: 10, moteur: 'wan', usd: 0 },
      { sortie: 'video:4', reprise: false, ms: 10 },
    ],
  });
  expect(JSON.stringify(b)).not.toContain('secret');
  const { usd, remise, auPlus } = bilanFilm(b);
  expect([usd, remise, auPlus]).toEqual([1.27, expect.closeTo(0.33), true]);
  expect(coutsAChercher(b)).toEqual([{ place: 1, ligne: { sortie: 'video:2', moteur: 'wan', usd: 1 } }]);
  expect(() => lireBilan({ demandes: [{ sortie: 'video:1', reprise: false, moteur: 'wan', usd: 1, reel: -1 }] })).toThrow(/invalide/);
});
