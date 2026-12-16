// @vitest-environment node
// Fermer l'app pendant une génération l'arrête et peut perdre une image ou une vidéo déjà comptée dans le quota :
// la coquille demande d'abord, et laisse toujours la page enregistrer son journal.
import { describe, expect, test, vi } from 'vitest';
import { attendreLibre, enCours, peutFermer, Veille } from '../desktop/src/fermeture.ts';

const libre = { liaisons: 0, transferts: 0 };

describe('fermeture', () => {
  test('rien en cours : fermer sans rien demander, après avoir laissé la page enregistrer', async () => {
    const confirmer = vi.fn();
    const vider = vi.fn(async () => {});
    expect(await peutFermer({ occupation: () => libre, confirmer, vider })).toBe(true);
    expect(confirmer).not.toHaveBeenCalled();
    expect(vider).toHaveBeenCalledOnce();
  });

  test('une génération en cours : « Attendre la fin » garde l’app ouverte et ne touche à rien', async () => {
    const vider = vi.fn(async () => {});
    const confirmer = vi.fn(async () => false);
    expect(await peutFermer({ occupation: () => ({ liaisons: 1, transferts: 0 }), confirmer, vider })).toBe(false);
    expect(confirmer).toHaveBeenCalledWith('Une génération est en cours.');
    expect(vider).not.toHaveBeenCalled();
  });

  test('« Quitter quand même » ferme après l’enregistrement de la page', async () => {
    const ordre = [];
    const ok = await peutFermer({
      occupation: () => ({ liaisons: 0, transferts: 2 }),
      confirmer: async (raison) => {
        ordre.push(raison);
        return true;
      },
      vider: async () => void ordre.push('vidée'),
    });
    expect(ok).toBe(true);
    expect(ordre).toEqual(['Un fichier est en cours d’enregistrement.', 'vidée']);
  });

  test('une page qui ne répond plus n’empêche jamais de quitter', async () => {
    const ok = await peutFermer({ occupation: () => libre, confirmer: vi.fn(), vider: () => new Promise(() => {}), delaiVidage: 20 });
    expect(ok).toBe(true);
  });

  test('le redémarrage pour une mise à jour attend la fin de la génération', async () => {
    let liaisons = 1;
    let fini = false;
    const attente = attendreLibre(() => ({ liaisons, transferts: 0 }), 10).then(() => {
      fini = true;
    });
    await new Promise((r) => setTimeout(r, 40));
    expect(fini).toBe(false);
    liaisons = 0;
    await attente;
    expect(fini).toBe(true);
    expect(enCours(libre)).toBeNull();
  });
});

test('le dernier travail libère la veille même après une suspension ou une erreur', () => {
  const ids = new Set();
  const service = {
    start: vi.fn(() => {
      ids.add(0);
      return 0;
    }),
    isStarted: (id) => ids.has(id),
    stop: vi.fn((id) => ids.delete(id)),
  };
  const veille = new Veille(service);
  veille.suivre({ ...libre, montage: true });
  veille.suivre({ ...libre, montage: true, liaisons: 1 });
  veille.suivre({ ...libre, liaisons: 1 });
  expect(service.start).toHaveBeenCalledExactlyOnceWith('prevent-app-suspension');
  expect(ids.size).toBe(1);
  ids.clear();
  veille.suivre({ ...libre, liaisons: 1 });
  expect(ids.size).toBe(1);
  veille.suivre(libre);
  veille.liberer();
  expect(service.stop).toHaveBeenCalledExactlyOnceWith(0);
  expect(ids.size).toBe(0);
});

test('une mise à jour attend aussi la transcription quand la fenêtre a disparu', () => {
  expect(enCours({ ...libre, transcription: true })).toMatch(/transcription/);
});
