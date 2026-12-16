import { afterEach, describe, expect, test, vi } from 'vitest';
import { liaison as creerLiaison } from '../desktop/src/demande';
import { acp } from '../src/lib/acp';
import { BLOC, enregistrer } from '../src/lib/platform/fichiers';

function fauxPont({ echec, ouverture } = {}) {
  const appels = [];
  const recus = [];
  const liaison = { rappel: undefined, postes: [], fermes: [] };
  const pont = {
    pont: 3,
    liaison: {
      ouvrir: async (rappel) => {
        liaison.rappel = rappel;
        await ouverture;
        return 'port-1';
      },
      poster: async (id, message) => void liaison.postes.push([id, message]),
      fermer: async (id) => void liaison.fermes.push(id),
    },
    outils: { etat: async () => ({ etat: 'prets' }), ecouter: () => () => {} },
    comptes: { connecter: async () => {} },
    stockage: {
      lire: async (cles) => {
        appels.push(['lire', cles]);
        return { settings: { folder: 'Films' } };
      },
      ecrire: async (objet) => void appels.push(['ecrire', objet]),
      retirer: async (cles) => void appels.push(['retirer', cles]),
    },
    telechargements: {
      ouvrir: async (demande) => {
        appels.push(['ouvrir', demande]);
        return 'transfert';
      },
      bloc: async (_id, donnees) => {
        if (echec && recus.length === 1) throw new Error(`Error invoking remote method 'studio:telechargements:bloc': Error: ${echec}`);
        recus.push(donnees);
      },
      terminer: async (id) => {
        appels.push(['terminer', id]);
        return { id: 7, nom: 'sauvegarde.studio-local', taille: recus.reduce((n, b) => n + b.byteLength, 0) };
      },
      annuler: async (id) => void appels.push(['annuler', id]),
      chercher: async (id) => (id === 7 ? { id, filename: '/T/a', fileSize: 3, exists: true, state: 'complete' } : null),
      montrer: async (id) => void appels.push(['montrer', id]),
    },
    notifier: async (titre, message) => void appels.push(['notifier', titre, message]),
  };
  return { pont, appels, recus, liaison };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('téléchargements', () => {
  // Une sauvegarde de plusieurs Go ne peut pas traverser la coquille en un seul message.
  test('un gros fichier part par blocs bornés, dans l’ordre, puis l’identifiant final est rendu', async () => {
    const { pont, appels, recus } = fauxPont();
    const taille = 2 * BLOC + 123;
    const octets = new Uint8Array(taille);
    for (let i = 0; i < taille; i += 4096) octets[i] = (i / 4096) % 251;
    const { id } = await enregistrer(new Blob([octets]), 'Studio/Film/sauvegarde.studio-local', 'uniquify', undefined, pont);
    expect(id).toBe(7);
    expect(appels[0]).toEqual(['ouvrir', { chemin: 'Studio/Film/sauvegarde.studio-local', conflit: 'uniquify', taille }]);
    expect(recus.map((b) => b.byteLength)).toEqual([BLOC, BLOC, 123]);
    const recolle = new Uint8Array(taille);
    let pos = 0;
    for (const b of recus) {
      recolle.set(b, pos);
      pos += b.byteLength;
    }
    // Comparaison octet à octet sans le diff de toEqual, trop lent sur 16 Mo pour un runner de CI.
    expect(Buffer.compare(recolle, octets)).toBe(0);
    expect(appels.at(-1)).toEqual(['terminer', 'transfert']);
  });

  // Le studio affiche l'erreur telle quelle : elle doit dire quoi faire, sans le jargon d'Electron.
  test('un disque plein annule le transfert et le dit simplement', async () => {
    const { pont, appels } = fauxPont({ echec: 'ENOSPC: no space left on device, write' });
    await expect(enregistrer(new Blob([new Uint8Array(BLOC + 1)]), 'a.mp4', 'overwrite', undefined, pont)).rejects.toThrow(
      'Espace disque insuffisant. Libère de la place puis réessaie.',
    );
    expect(appels.at(-1)).toEqual(['annuler', 'transfert']);
  });
});

describe('liaison locale', () => {
  // acp.ts poste sa demande immédiatement : rien ne doit se perdre pendant le lancement de l'hôte.
  test('une demande postée avant l’ouverture part une fois l’hôte lancé, et la réponse arrive à acp.ts', async () => {
    let ouvrir;
    const { pont, liaison } = fauxPont({ ouverture: new Promise((r) => (ouvrir = r)) });
    vi.spyOn(window.studio.liaison, 'demander').mockImplementation(creerLiaison(pont.liaison).demander);
    const reponse = acp('codex-text', { text: 'Bonjour', images: [] });
    await Promise.resolve();
    expect(liaison.postes).toEqual([]);
    ouvrir();
    await vi.waitFor(() => expect(liaison.postes).toEqual([['port-1', { agent: 'codex-text', text: 'Bonjour', images: [] }]]));
    liaison.rappel({ message: { started: true, stream: true } });
    liaison.rappel({ message: { part: 'Salut' } });
    liaison.rappel({ message: { done: true } });
    expect(await reponse).toEqual({ data: 'Salut', cut: false });
    // acp.ts ferme son port après la fin : l'hôte reçoit la fin de son entrée.
    expect(liaison.fermes).toEqual(['port-1']);
  });

  test('une rupture est signalée une seule fois et empêche un résultat tardif', async () => {
    const { pont, liaison } = fauxPont();
    const vus = [];
    creerLiaison(pont.liaison).demander({ agent: 'codex', check: true }, (e) => vus.push(e));
    await vi.waitFor(() => expect(liaison.postes.length).toBe(1));
    liaison.rappel({ fin: true, erreur: 'Native host has exited.' });
    liaison.rappel({ message: { done: true } });
    expect(vus).toEqual([{ fin: true, erreur: 'Native host has exited.' }]);
    expect(liaison.fermes).toEqual(['port-1']);
  });

  test('des outils encore en téléchargement donnent un message d’attente, pas « liaison indisponible »', async () => {
    const { pont } = fauxPont();
    pont.liaison.ouvrir = async () => {
      throw new Error("Error invoking remote method 'studio:liaison:ouvrir': Error: Outils en cours d’installation");
    };
    vi.spyOn(window.studio.liaison, 'demander').mockImplementation(creerLiaison(pont.liaison).demander);
    await expect(acp('codex', { check: true })).rejects.toThrow(/installe ses outils IA.*Réessaie dans quelques minutes/);
  });

  test('un port fermé avant la fin du lancement ferme aussi l’hôte, sans lui envoyer la demande', async () => {
    let ouvrir;
    const { pont, liaison } = fauxPont({ ouverture: new Promise((r) => (ouvrir = r)) });
    const annuler = creerLiaison(pont.liaison).demander({ agent: 'codex', check: true }, vi.fn());
    annuler();
    ouvrir();
    await vi.waitFor(() => expect(liaison.fermes).toEqual(['port-1']));
    expect(liaison.postes).toEqual([]);
  });
});

test('arrêter pendant le dernier bloc annule le fichier temporaire au lieu de publier une sauvegarde', async () => {
  const { pont, appels } = fauxPont();
  const controller = new AbortController();
  const finalize = vi.fn();
  pont.telechargements.bloc = async () => controller.abort();
  await expect(
    enregistrer(new Blob(['film']), 'copie.clipclap', 'uniquify', undefined, pont, {
      signal: controller.signal,
      finalize,
    }),
  ).rejects.toMatchObject({ name: 'AbortError' });
  expect(appels.at(-1)).toEqual(['annuler', 'transfert']);
  expect(finalize).not.toHaveBeenCalled();
});
