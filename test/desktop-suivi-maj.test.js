// @vitest-environment node
// Suivi de la mise à jour, montré dans Réglages : l'utilisateur voit où elle en est, peut la chercher tout de suite
// et redémarrer pour l'installer, sans jamais couper une génération qui coûte du quota.
import { describe, expect, test, vi } from 'vitest';
import { SuiviMiseAJour } from '../desktop/src/suivi-maj.ts';

const libre = () => ({ liaisons: 0, transferts: 0 });
function suivi(options = {}) {
  const installe = [];
  const etats = [];
  const d = {
    actuelle: '0.6.2',
    active: true,
    chercher: vi.fn(async () => null),
    installer: (prete, relancer) => installe.push({ version: prete.version, relancer }),
    occupation: libre,
    quitter: vi.fn(),
    maintenant: () => 1000,
    intervalleLibre: 5,
    ...options,
  };
  const s = new SuiviMiseAJour(d);
  s.ecouter((e) => etats.push(e.etat));
  return { s, d, installe, etats };
}
const pret = { version: '0.7.0', chemin: '/tmp/ClipClap.zip', nouvelle: '/Applications/.ClipClap 0.7.0.maj/ClipClap.app' };

describe('suivi de la mise à jour', () => {
  test('hors de l’app installée, rien n’est cherché ni installé : une copie de développement ne se remplace pas', async () => {
    const { s, d } = suivi({ active: false });
    await s.verifier();
    expect(d.chercher).not.toHaveBeenCalled();
    expect(s.etat).toEqual({ actuelle: '0.6.2', etat: 'inactive' });
    expect(() => s.installer()).toThrow('Aucune mise à jour prête');
  });

  test('un clic pendant la recherche périodique attend la même recherche, sans second téléchargement', async () => {
    let fin;
    const { s, d, etats } = suivi({ chercher: vi.fn(() => new Promise((ok) => (fin = ok))) });
    const a = s.verifier();
    const b = s.verifier();
    fin(null);
    await Promise.all([a, b]);
    expect(d.chercher).toHaveBeenCalledTimes(1);
    expect(etats).toEqual(['recherche', 'a-jour']);
    expect(s.etat).toEqual({ actuelle: '0.6.2', etat: 'a-jour', verifiee: 1000 });
  });

  test('une version prête s’installe à la fermeture sans rouvrir l’app, et n’est plus recherchée entre-temps', async () => {
    const { s, d, installe, etats } = suivi({ chercher: vi.fn(async () => pret) });
    await s.verifier();
    await s.verifier();
    expect(d.chercher).toHaveBeenCalledTimes(1);
    expect(etats).toEqual(['recherche', 'prete']);
    expect(s.etat).toMatchObject({ etat: 'prete', version: '0.7.0' });
    s.aLaFermeture();
    s.aLaFermeture();
    expect(installe).toEqual([{ version: '0.7.0', relancer: false }]);
  });

  test('redémarrer attend la fin de la génération en cours, puis quitte et rouvre l’app à jour', async () => {
    let occupe = { liaisons: 1, transferts: 0 };
    const { s, d, installe } = suivi({ chercher: async () => pret, occupation: () => occupe });
    await s.verifier();
    expect(s.installer()).toBe('Une génération est en cours.');
    expect(s.etat).toMatchObject({ etat: 'redemarrage', version: '0.7.0', raison: 'Une génération est en cours.' });
    // Un second clic ne lance pas une seconde attente.
    s.installer();
    await new Promise((r) => setTimeout(r, 20));
    expect(d.quitter).not.toHaveBeenCalled();
    occupe = libre();
    await vi.waitFor(() => expect(d.quitter).toHaveBeenCalledTimes(1));
    s.aLaFermeture();
    expect(installe).toEqual([{ version: '0.7.0', relancer: true }]);
  });

  test('une app qui ne peut pas être remplacée dit pourquoi et n’installe rien à la fermeture', async () => {
    const obstacle = 'ClipClap tourne depuis l’image disque. Glisse-le dans Applications, puis ouvre-le depuis là.';
    const { s, installe } = suivi({ chercher: async () => ({ version: '0.7.0', obstacle }) });
    await s.verifier();
    expect(s.etat).toEqual({ actuelle: '0.6.2', etat: 'bloquee', version: '0.7.0', message: obstacle });
    expect(() => s.installer()).toThrow('Aucune mise à jour prête');
    s.aLaFermeture();
    expect(installe).toEqual([]);
  });

  test('après un échec réseau, réessayer relance une vraie recherche', async () => {
    const chercher = vi.fn().mockRejectedValueOnce(new Error('HTTP 503')).mockResolvedValueOnce(pret);
    const { s, etats } = suivi({ chercher });
    await s.verifier();
    expect(s.etat).toEqual({ actuelle: '0.6.2', etat: 'erreur', verifiee: 1000 });
    await s.verifier();
    expect(etats).toEqual(['recherche', 'erreur', 'recherche', 'prete']);
  });
});
