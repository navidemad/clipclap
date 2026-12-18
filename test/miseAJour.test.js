// Textes de la mise à jour : le bandeau ne s'affiche que lorsqu'il y a quelque chose à faire,
// pour ne pas habituer l'utilisateur à l'ignorer.
import { describe, expect, test } from 'vitest';
import { annonceMiseAJour, detailMiseAJour } from '../src/lib/miseAJour.svelte.ts';

const base = { actuelle: '0.6.2' };

describe('textes de la mise à jour', () => {
  test('le bandeau annonce une version disponible, prête ou bloquée, et rien sinon', () => {
    expect(annonceMiseAJour({ ...base, etat: 'prete', version: '0.7.0' })).toBe('ClipClap 0.7.0 est disponible.');
    expect(annonceMiseAJour({ ...base, etat: 'bloquee', version: '0.7.0', message: 'x' })).toBe('ClipClap 0.7.0 est disponible.');
    for (const etat of [
      undefined,
      { ...base, etat: 'inactive' },
      { ...base, etat: 'attente' },
      { ...base, etat: 'recherche' },
      { ...base, etat: 'a-jour', verifiee: 0 },
      { ...base, etat: 'erreur', verifiee: 0 },
      { ...base, etat: 'redemarrage', version: '0.7.0', raison: null },
    ])
      expect(annonceMiseAJour(etat)).toBeNull();
  });

  test('un redémarrage retardé dit ce qu’il attend, partout dans l’app', () => {
    const etat = { ...base, etat: 'redemarrage', version: '0.7.0', raison: 'Une génération est en cours.' };
    expect(annonceMiseAJour(etat)).toBe('Une génération est en cours. ClipClap redémarrera dès qu’elle sera finie.');
    expect(detailMiseAJour(etat)).toBe(annonceMiseAJour(etat));
  });

  test('Réglages dit quand la dernière vérification a eu lieu et quoi faire après un échec', () => {
    const at = new Date(2026, 11, 18, 14, 5).getTime();
    expect(detailMiseAJour({ ...base, etat: 'a-jour', verifiee: at })).toBe('Tu as la dernière version. Vérifié à 14:05.');
    expect(detailMiseAJour({ ...base, etat: 'erreur', verifiee: at })).toMatch(/^Vérification impossible à 14:05\. Vérifie ta connexion/);
    expect(detailMiseAJour({ ...base, etat: 'prete', version: '0.7.0' })).toMatch(/s’installe quand tu fermes le Studio/);
  });
});
