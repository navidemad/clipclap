// Textes de la mise à jour, au bas de la barre latérale.
import { describe, expect, test } from 'vitest';
import { detailMiseAJour } from '../src/lib/miseAJour.svelte.ts';

const base = { actuelle: '0.6.2' };

describe('textes de la mise à jour', () => {
  test('un redémarrage retardé dit ce qu’il attend', () => {
    const etat = { ...base, etat: 'redemarrage', version: '0.7.0', raison: 'Une génération est en cours.' };
    expect(detailMiseAJour(etat)).toBe('Une génération est en cours. ClipClap redémarrera dès qu’elle sera finie.');
  });

  test('la barre latérale dit quand la dernière vérification a eu lieu et quoi faire après un échec', () => {
    const at = new Date(2026, 11, 18, 14, 5).getTime();
    expect(detailMiseAJour({ ...base, etat: 'a-jour', verifiee: at })).toBe('Tu as la dernière version. Vérifié à 14:05.');
    expect(detailMiseAJour({ ...base, etat: 'erreur', verifiee: at })).toMatch(/^Vérification impossible à 14:05\. Vérifie ta connexion/);
    expect(detailMiseAJour({ ...base, etat: 'prete', version: '0.7.0' })).toMatch(/s’installe quand tu fermes ClipClap/);
  });
});
