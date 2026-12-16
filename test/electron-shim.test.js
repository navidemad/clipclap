// Dans l'application de bureau, le studio parle à la coquille par chrome.* : ces contrats doivent rester ceux de Chrome.
import { afterEach, describe, expect, test, vi } from 'vitest';
import { acp } from '../src/lib/acp';
import { BLOC, chromeDeBureau } from '../src/lib/platform/electron';

function fauxPont({ echec, ouverture } = {}) {
  const appels = [];
  const recus = [];
  const liaison = { rappel: undefined, postes: [], fermes: [] };
  const pont = {
    pont: 2,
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
        return 7;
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
  vi.unstubAllGlobals();
});

describe('téléchargements', () => {
  // Une sauvegarde de plusieurs Go ne peut pas traverser la coquille en un seul message.
  test('un gros fichier part par blocs bornés, dans l’ordre, puis l’identifiant final est rendu', async () => {
    const { pont, appels, recus } = fauxPont();
    const taille = 2 * BLOC + 123;
    const octets = new Uint8Array(taille);
    for (let i = 0; i < taille; i += 4096) octets[i] = (i / 4096) % 251;
    vi.stubGlobal('fetch', async () => new Response(new Blob([octets])));
    const chrome = chromeDeBureau(pont, 'studio://app');
    const id = await chrome.downloads.download({
      url: 'blob:studio://app/x',
      filename: 'Studio/Film/sauvegarde.studio-local',
      conflictAction: 'uniquify',
    });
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
    vi.stubGlobal('fetch', async () => new Response(new Blob([new Uint8Array(BLOC + 1)])));
    const chrome = chromeDeBureau(pont, 'studio://app');
    await expect(chrome.downloads.download({ url: 'blob:x', filename: 'a.mp4' })).rejects.toThrow(
      'Espace disque insuffisant. Libère de la place puis réessaie.',
    );
    expect(appels.at(-1)).toEqual(['annuler', 'transfert']);
  });

  test('une recherche sans résultat rend une liste vide, comme Chrome', async () => {
    const chrome = chromeDeBureau(fauxPont().pont, 'studio://app');
    expect(await chrome.downloads.search({ id: 8 })).toEqual([]);
    expect((await chrome.downloads.search({ id: 7 }))[0]).toMatchObject({ exists: true, fileSize: 3 });
  });
});

test('les fichiers du studio et les réglages passent par la coquille', async () => {
  const { pont, appels } = fauxPont();
  const chrome = chromeDeBureau(pont, 'studio://app');
  // Whisper et le metaprompt sont lus depuis l'origine de l'app.
  expect(chrome.runtime.getURL('/lib/')).toBe('studio://app/lib/');
  expect(await chrome.storage.local.get('settings')).toEqual({ settings: { folder: 'Films' } });
  await chrome.storage.local.set({ settings: { folder: 'B' } });
  await chrome.storage.local.remove(['metaprompt', 'cal_grok']);
  chrome.notifications.create({ type: 'basic', iconUrl: '', title: 'Studio local', message: 'Images prêtes' });
  chrome.notifications.create('id', { type: 'basic', iconUrl: '', title: 'Studio local', message: 'Vidéos prêtes' });
  await Promise.resolve();
  expect(appels.slice(1)).toEqual([
    ['ecrire', { settings: { folder: 'B' } }],
    ['retirer', ['metaprompt', 'cal_grok']],
    ['notifier', 'Studio local', 'Images prêtes'],
    ['notifier', 'Studio local', 'Vidéos prêtes'],
  ]);
});

describe('liaison locale', () => {
  // acp.ts poste sa demande juste après connectNative : rien ne doit se perdre pendant le lancement de l'hôte.
  test('une demande postée avant l’ouverture part une fois l’hôte lancé, et la réponse arrive à acp.ts', async () => {
    let ouvrir;
    const { pont, liaison } = fauxPont({ ouverture: new Promise((r) => (ouvrir = r)) });
    vi.stubGlobal('chrome', chromeDeBureau(pont, 'studio://app'));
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

  test('une rupture renseigne chrome.runtime.lastError le temps des écouteurs, puis l’efface', async () => {
    const { pont, liaison } = fauxPont();
    const chrome = chromeDeBureau(pont, 'studio://app');
    const port = chrome.runtime.connectNative('fr.studio.acp');
    const vus = [];
    port.onDisconnect.addListener(() => vus.push(chrome.runtime.lastError?.message));
    await vi.waitFor(() => expect(liaison.rappel).toBeTypeOf('function'));
    liaison.rappel({ fin: true, erreur: 'Native host has exited.' });
    expect(vus).toEqual(['Native host has exited.']);
    expect(chrome.runtime.lastError).toBeUndefined();
    expect(() => port.postMessage({})).toThrow('disconnected');
  });

  test('des outils encore en téléchargement donnent un message d’attente, pas « liaison indisponible »', async () => {
    const { pont } = fauxPont();
    pont.liaison.ouvrir = async () => {
      throw new Error("Error invoking remote method 'studio:liaison:ouvrir': Error: Outils en cours d’installation");
    };
    vi.stubGlobal('chrome', chromeDeBureau(pont, 'studio://app'));
    await expect(acp('codex', { check: true })).rejects.toThrow(/installe ses outils IA.*Réessaie dans quelques minutes/);
  });

  test('un port fermé avant la fin du lancement ferme aussi l’hôte, sans lui envoyer la demande', async () => {
    let ouvrir;
    const { pont, liaison } = fauxPont({ ouverture: new Promise((r) => (ouvrir = r)) });
    const port = chromeDeBureau(pont, 'studio://app').runtime.connectNative('fr.studio.acp');
    port.postMessage({ agent: 'codex', check: true });
    port.disconnect();
    ouvrir();
    await vi.waitFor(() => expect(liaison.fermes).toEqual(['port-1']));
    expect(liaison.postes).toEqual([]);
  });
});
