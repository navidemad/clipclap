// @vitest-environment node
// Règles de la coquille Electron (desktop/src) qui protègent le disque de l'utilisateur et ses réglages.
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { open } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { adresseVite, CSP, cspVite, dans, estStudio, fichierServi, portVite, segments, typeMime } from '../desktop/src/chemins.ts';
import { Dossiers } from '../desktop/src/dossiers.ts';
import { appelValide } from '../desktop/src/pont.ts';
import { Stockage } from '../desktop/src/stockage.ts';
import { Telechargements } from '../desktop/src/telechargements.ts';

vi.mock('electron', () => ({ ipcMain: {}, Notification: {}, shell: {} }));

const dossiers = [];
function dossier() {
  // Chemin résolu : sous Mac, /var mène à /private/var et la coquille rend des chemins résolus.
  const d = realpathSync(mkdtempSync(join(tmpdir(), 'studio-desktop-')));
  dossiers.push(d);
  return d;
}
afterEach(() => {
  vi.restoreAllMocks();
  for (const d of dossiers.splice(0)) rmSync(d, { recursive: true, force: true });
});

describe('chemins venus de la page', () => {
  test('un chemin de film ordinaire, accents compris, est accepté', () => {
    expect(segments('Studio local/Mon film été/01 scène.png')).toEqual(['Studio local', 'Mon film été', '01 scène.png']);
  });

  // La page peut être compromise : elle ne doit jamais faire écrire hors du dossier ni viser un fichier spécial de Windows.
  test.each([
    ['remontée', '../secret.txt'],
    ['remontée au milieu', 'Studio/../../secret.txt'],
    ['chemin absolu', '/etc/passwd'],
    ['lecteur Windows', 'C:/Windows/win.ini'],
    ['antislash', 'Studio\\..\\secret.txt'],
    ['flux alternatif NTFS', 'Studio/film.mp4:caché'],
    ['nom réservé', 'Studio/CON'],
    ['nom réservé avec extension', 'Studio/nul.txt'],
    ['point final ignoré par Windows', 'Studio/film.'],
    ['segment vide', 'Studio//film.mp4'],
    ['caractère de contrôle', 'Studio/fi\u0000lm.mp4'],
    ['vide', ''],
  ])('refuse %s', (_cas, chemin) => {
    expect(() => segments(chemin)).toThrow();
  });

  test('le protocole ne sert que les fichiers du contenu, même avec des points encodés', () => {
    const racine = dossier();
    expect(fichierServi(racine, '/studio.html')).toBe(join(racine, 'studio.html'));
    expect(fichierServi(racine, '/%2e%2e/%2e%2e/etc/passwd')).toBeNull();
    expect(fichierServi(racine, '/lib%5c..%5c..%5csecret')).toBeNull();
    expect(fichierServi(racine, '/%E0%A4%A')).toBeNull();
    expect(fichierServi(racine, '/')).toBeNull();
    expect(dans(racine, join(racine, '..', 'autre'))).toBe(false);
  });

  // Le moteur de Whisper se compile en flux : sans ce type exact, la transcription échoue.
  test('le WebAssembly est servi avec son type', () => {
    expect(typeMime('ort-wasm-simd-threaded.jsep.wasm')).toBe('application/wasm');
    expect(typeMime('transformers.min.js')).toMatch(/^text\/javascript/);
  });

  test('seule la page du studio est reconnue comme telle', () => {
    expect(estStudio('studio://app/studio.html')).toBe(true);
    expect(estStudio('studio://autre/studio.html')).toBe(false);
    expect(estStudio('studio://pirate@app/studio.html')).toBe(false);
    expect(estStudio('https://app/studio.html')).toBe(false);
    expect(estStudio(undefined)).toBe(false);
  });
});

// Une page servie par Vite reçoit le même pont que la page livrée : ce mode ne doit exister ni chez un utilisateur, ni vers une autre machine.
describe('pages servies par Vite', () => {
  test('l’app empaquetée ignore le serveur de développement, même si la variable existe sur la machine', () => {
    expect(portVite(false, '5173')).toBe(5173);
    expect(portVite(true, '5173')).toBeUndefined();
    // Un second accès à la variable contournerait ce contrôle.
    const coquille = readFileSync('desktop/src/main.ts', 'utf8');
    expect(coquille.match(/STUDIO_VITE/g)).toHaveLength(1);
    expect(coquille).toContain('portVite(app.isPackaged, process.env.STUDIO_VITE)');
  });

  test.each([undefined, '', '0', '65536', '5173@exemple.fr', 'http://exemple.fr:5173', '127.0.0.1:5173', '5173/', ' 5173', '1e3'])(
    'seul un port est accepté, jamais une adresse : %s',
    (valeur) => {
      expect(portVite(false, valeur)).toBeUndefined();
    },
  );

  test.each(['//exemple.fr/a.js', '/@exemple.fr/a.js', '/..//exemple.fr', '\\\\exemple.fr', 'http://exemple.fr/a.js', ':80/a.js'])(
    'le chemin demandé par la page ne change pas de machine : %s',
    (chemin) => {
      expect(new URL(adresseVite(5173, chemin, '?t=1')).origin).toBe('http://127.0.0.1:5173');
    },
  );

  test('les adresses internes de Vite arrivent intactes', () => {
    expect(adresseVite(5173, '/@id/__x00__plugin', '?v=ab&lang.css')).toBe('http://127.0.0.1:5173/@id/__x00__plugin?v=ab&lang.css');
    expect(adresseVite(5173, '/src/a%20b.ts', '')).toBe('http://127.0.0.1:5173/src/a%20b.ts');
  });

  // Une production relancée par une retouche pourrait payer deux fois la même scène.
  test('une retouche atteint le studio et le Kit, jamais la production ni la transcription', () => {
    for (const page of ['/studio.html', '/kit.html'])
      expect(cspVite(5173, page)).toBe(CSP.replace("connect-src 'self'", "connect-src ws://127.0.0.1:5173 'self'"));
    for (const page of ['/atelier.html', '/transcription.html', '/autre.html']) expect(cspVite(5173, page)).toBe(CSP);
    expect(CSP).not.toMatch(/ws:|127\.0\.0\.1/);
  });
});

describe('appels du pont', () => {
  const page = { url: 'studio://app/studio.html' };
  const contenu = { mainFrame: page };
  const fenetre = { isDestroyed: () => false, webContents: contenu };

  test('le cadre principal du studio peut appeler la coquille', () => {
    expect(appelValide({ sender: contenu, senderFrame: page }, fenetre)).toBe(true);
  });

  test('le Kit ne doit pas obtenir les droits du Studio même dans sa fenêtre principale', () => {
    const kit = { url: 'studio://app/kit.html' };
    const sender = { mainFrame: kit };
    expect(appelValide({ sender, senderFrame: kit }, { ...fenetre, webContents: sender })).toBe(false);
  });

  // Un cadre intégré ou une autre page aurait sinon accès aux fichiers et aux réglages.
  test('un cadre intégré, une page tierce ou une autre fenêtre sont refusés', () => {
    expect(appelValide({ sender: contenu, senderFrame: { url: 'studio://app/kit.html' } }, fenetre)).toBe(false);
    const tierce = { url: 'https://exemple.fr/' };
    expect(appelValide({ sender: { mainFrame: tierce }, senderFrame: tierce }, { ...fenetre, webContents: { mainFrame: tierce } })).toBe(
      false,
    );
    expect(appelValide({ sender: { mainFrame: page }, senderFrame: page }, fenetre)).toBe(false);
    expect(appelValide({ sender: contenu, senderFrame: page }, null)).toBe(false);
  });
});

describe('réglages (équivalent de chrome.storage.local)', () => {
  test('ce qui est enregistré se relit au lancement suivant', async () => {
    const fichier = join(dossier(), 'reglages.json');
    const a = new Stockage(fichier);
    await a.ecrire({ settings: { folder: 'Mes films' }, essai: 1 });
    await a.retirer('essai');
    const b = new Stockage(fichier);
    expect(b.lire('settings')).toEqual({ settings: { folder: 'Mes films' } });
    expect(b.lire(['essai'])).toEqual({});
    expect(b.lire({ absent: 'défaut' })).toEqual({ absent: 'défaut' });
    expect(readdirSync(join(fichier, '..'))).toEqual(['reglages.json']);
  });

  // Les écritures se suivent dans l'ordre des appels : la dernière gagne, comme dans le navigateur.
  test('deux écritures rapprochées gardent la dernière valeur', async () => {
    const fichier = join(dossier(), 'reglages.json');
    const s = new Stockage(fichier);
    await Promise.all([s.ecrire({ v: 1 }), s.ecrire({ v: 2 })]);
    expect(new Stockage(fichier).lire('v')).toEqual({ v: 2 });
  });

  test('deux rubriques enregistrées ensemble ne se remplacent pas et un retrait ne ressuscite rien', async () => {
    const fichier = join(dossier(), 'reglages.json');
    const s = new Stockage(fichier);
    await s.ecrire({ cal_grok: { ancien: true } });
    await Promise.all([s.ecrire({ settings: { folder: 'Film' } }), s.retirer('cal_grok'), s.ecrire({ cal_gpt: { version: 2 } })]);
    expect(new Stockage(fichier).lire()).toEqual({ settings: { folder: 'Film' }, cal_gpt: { version: 2 } });
  });

  // Un fichier abîmé ne doit pas empêcher le studio de s'ouvrir.
  test('un fichier de réglages illisible repart de zéro', () => {
    const fichier = join(dossier(), 'reglages.json');
    writeFileSync(fichier, '{"settings":');
    expect(new Stockage(fichier).lire()).toEqual({});
  });
});

describe('téléchargements', () => {
  function installer() {
    const racine = dossier();
    const sortie = join(racine, 'Téléchargements');
    mkdirSync(sortie);
    const registre = join(racine, 'telechargements.json');
    return { sortie, registre, t: new Telechargements(() => sortie, registre) };
  }
  async function ecrire(t, chemin, texte, conflit = 'overwrite') {
    const donnees = new TextEncoder().encode(texte);
    const id = await t.ouvrir({ chemin, conflit, taille: donnees.byteLength });
    await t.bloc(id, donnees.subarray(0, 2));
    await t.bloc(id, donnees.subarray(2));
    return (await t.terminer(id)).id;
  }

  test('un fichier envoyé par blocs arrive entier et se retrouve après redémarrage', async () => {
    const { sortie, registre, t } = installer();
    const id = await ecrire(t, 'Studio local/Mon film/montage.sh', 'echo bonjour');
    expect(readFileSync(join(sortie, 'Studio local/Mon film/montage.sh'), 'utf8')).toBe('echo bonjour');
    const apres = new Telechargements(() => sortie, registre);
    const relatif = 'Studio local/Mon film/montage.sh';
    expect(apres.retrouver(id, relatif)).toBe(join(sortie, relatif));
    expect(() => apres.retrouver(id, 'Autre/montage.sh')).toThrow('Fichier introuvable');
    expect(await ecrire(apres, 'Studio local/b.txt', 'b')).toBe(id + 1);
  });

  test('un dossier choisi survit au redémarrage, changer de dossier révoque le précédent même pendant une copie', async () => {
    const { sortie, registre } = installer();
    const fichier = join(dossier(), 'sortie.json');
    const ancien = dossier();
    const premier = await new Dossiers(fichier, () => sortie).autoriser(ancien);
    const dossiers = new Dossiers(fichier, () => sortie);
    expect(dossiers.actuel()).toEqual(premier);
    expect(dossiers.chemin(premier.id)).toBe(ancien);
    const t = new Telechargements((id) => dossiers.chemin(id), registre);
    const demande = { dossier: premier.id, chemin: 'film.mp4', taille: 0 };
    const transfert = await t.ouvrir(demande);
    const second = await dossiers.autoriser(dossier());
    await expect(t.terminer(transfert)).rejects.toThrow('Dossier inaccessible');
    expect(readdirSync(ancien)).toEqual([]);
    await expect(t.ouvrir(demande)).rejects.toThrow('Dossier inaccessible');
    await dossiers.oublier();
    expect(() => dossiers.chemin(second.id)).toThrow('Dossier inaccessible');
    expect(dossiers.chemin()).toBe(sortie);
  });

  // Changer de dossier ne doit pas faire perdre les films : leur MP4 reste sur le disque, à sa place.
  test('un film déjà écrit se relit après un changement de dossier et un redémarrage, sans qu’on puisse y écrire', async () => {
    const { sortie, registre } = installer();
    const fichier = join(dossier(), 'sortie.json');
    const [a, b] = [dossier(), dossier()];
    const ouvrir = () => {
      const dossiers = new Dossiers(fichier, () => sortie);
      return {
        dossiers,
        t: new Telechargements(
          (id) => dossiers.chemin(id),
          registre,
          () => dossiers.lisibles(),
        ),
      };
    };
    const { dossiers, t } = ouvrir();
    const { id: idA } = await dossiers.autoriser(a);
    const film = await t.terminer(await t.ouvrir({ dossier: idA, chemin: 'Tino/film.mp4', taille: 0 }));
    await dossiers.autoriser(b);
    expect(t.retrouver(film.id, 'Tino/film.mp4')).toBe(join(a, 'Tino/film.mp4'));
    await dossiers.oublier();
    const apres = ouvrir();
    expect(apres.t.retrouver(film.id, 'Tino/film.mp4')).toBe(join(a, 'Tino/film.mp4'));
    await expect(apres.t.ouvrir({ dossier: idA, chemin: 'autre.mp4', taille: 0 })).rejects.toThrow('Dossier inaccessible');
    // Seuls les fichiers écrits par ClipClap se relisent, pas ce que l’utilisateur garde à côté.
    writeFileSync(join(a, 'Tino/prive.mp4'), '');
    expect(() => apres.t.retrouver(film.id, 'Tino/prive.mp4')).toThrow('Fichier introuvable');
    // Un autre dossier mis à la même place n’est pas celui que l’utilisateur avait choisi.
    renameSync(a, `${a}-deplace`);
    mkdirSync(join(a, 'Tino'), { recursive: true });
    writeFileSync(join(a, 'Tino/film.mp4'), '');
    expect(() => apres.t.retrouver(film.id, 'Tino/film.mp4')).toThrow('Fichier introuvable');
  });

  // Avant le 28 décembre 2026, changer de dossier oubliait le précédent : ces profils n’en ont plus aucune trace.
  test('choisir à nouveau un dossier oublié par une ancienne version rend ses films lisibles', async () => {
    const { sortie, registre } = installer();
    const fichier = join(dossier(), 'sortie.json');
    const a = dossier();
    writeFileSync(join(a, 'film.mp4'), '');
    const elements = { 1: { filename: join(a, 'film.mp4'), fileSize: 0, dossier: 'identifiant-perdu' } };
    writeFileSync(registre, JSON.stringify({ prochain: 2, elements }));
    const dossiers = new Dossiers(fichier, () => sortie);
    const t = new Telechargements(
      (id) => dossiers.chemin(id),
      registre,
      () => dossiers.lisibles(),
    );
    expect(() => t.retrouver(1, 'film.mp4')).toThrow('Fichier introuvable');
    await dossiers.autoriser(a);
    expect(t.retrouver(1, 'film.mp4')).toBe(join(a, 'film.mp4'));
  });

  // La page donne un identifiant de film, jamais un chemin : l’ouverture reste dans la destination autorisée.
  test('le dossier d’un film s’ouvre seulement s’il existe dans la destination en cours', async () => {
    const sortie = dossier();
    const dossiers = new Dossiers(join(dossier(), 'sortie.json'), () => sortie);
    const film = () => dossiers.film('f-0123456789abcdef', 'Tino : viré', 'Studio');
    expect(film()).toBeUndefined();
    const nom = 'Tino viré - 0123456789ab';
    mkdirSync(join(sortie, 'Studio', nom), { recursive: true });
    expect(film()).toBe(join(sortie, 'Studio', nom));
    const choisi = dossier();
    await dossiers.autoriser(choisi);
    expect(film()).toBeUndefined();
    // Un lien vers un autre endroit du disque ne s’ouvre pas.
    symlinkSync(sortie, join(choisi, nom));
    expect(film).toThrow('introuvable');
  });

  // « Ouvrir le dossier », dans Réglages : la page n’envoie aucun chemin, et un lien posé là ne mène pas ailleurs.
  test('le dossier des films s’ouvre sur la destination en cours, jamais ailleurs', async () => {
    const sortie = dossier();
    const dossiers = new Dossiers(join(dossier(), 'sortie.json'), () => sortie);
    expect(dossiers.courant('Studio')).toBe(sortie);
    symlinkSync(dossier(), join(sortie, 'Studio'));
    expect(dossiers.courant('Studio')).toBe(sortie);
    mkdirSync(join(sortie, 'Mes films'));
    expect(dossiers.courant('Mes films')).toBe(join(sortie, 'Mes films'));
    const choisi = dossier();
    await dossiers.autoriser(choisi);
    expect(dossiers.courant('Mes films')).toBe(choisi);
  });

  test('un fichier incomplet n’est jamais publié', async () => {
    const { sortie, t } = installer();
    const id = await t.ouvrir({ chemin: 'Film/video.mp4', taille: 10 });
    await t.bloc(id, new Uint8Array(4));
    await expect(t.terminer(id)).rejects.toThrow('Fichier incomplet');
    expect(readdirSync(join(sortie, 'Film'))).toEqual([]);
    const trop = await t.ouvrir({ chemin: 'Film/video.mp4', taille: 2 });
    await expect(t.bloc(trop, new Uint8Array(3))).rejects.toThrow('Bloc invalide');
    expect(readdirSync(join(sortie, 'Film'))).toEqual([]);
  });

  test('un bloc partiellement écrit est complété avant de confirmer la sauvegarde', async () => {
    const { sortie, t } = installer();
    const poignee = await open(join(sortie, 'sonde'), 'w');
    const prototype = Object.getPrototypeOf(poignee);
    await poignee.close();
    const write = prototype.write;
    vi.spyOn(prototype, 'write').mockImplementationOnce(function (buffer, offset, _length, pos) {
      return write.call(this, buffer, offset, 1, pos);
    });
    await ecrire(t, 'film.studio', 'abcdef');
    expect(readFileSync(join(sortie, 'film.studio'), 'utf8')).toBe('abcdef');
  });

  // Disque plein : rien de partiel ne doit rester, et l'erreur remonte pour que la page la dise.
  test('une erreur d’écriture retire le fichier temporaire', async () => {
    const { sortie, t } = installer();
    const poignee = await open(join(sortie, 'sonde'), 'w');
    const prototype = Object.getPrototypeOf(poignee);
    await poignee.close();
    rmSync(join(sortie, 'sonde'));
    vi.spyOn(prototype, 'write').mockRejectedValueOnce(
      Object.assign(new Error('ENOSPC: no space left on device, write'), { code: 'ENOSPC' }),
    );
    const id = await t.ouvrir({ chemin: 'Film/sauvegarde.studio-local', taille: 3 });
    await expect(t.bloc(id, new Uint8Array(3))).rejects.toThrow('ENOSPC');
    expect(readdirSync(join(sortie, 'Film'))).toEqual([]);
    await expect(t.terminer(id)).rejects.toThrow('Transfert inconnu');
  });

  test('« uniquify » garde l’ancien fichier, « overwrite » le remplace', async () => {
    const { sortie, t } = installer();
    await ecrire(t, 'studio.studio-local', 'un', 'uniquify');
    const deux = await ecrire(t, 'studio.studio-local', 'deux', 'uniquify');
    expect(t.retrouver(deux, 'studio (1).studio-local')).toBe(join(sortie, 'studio (1).studio-local'));
    await ecrire(t, 'studio.studio-local', 'trois', 'overwrite');
    expect(readFileSync(join(sortie, 'studio.studio-local'), 'utf8')).toBe('trois');
  });

  // Un lien placé dans Téléchargements ne doit pas servir à écrire ailleurs sur le disque.
  test('un lien symbolique vers l’extérieur est refusé', async () => {
    const { sortie, t } = installer();
    const ailleurs = dossier();
    symlinkSync(ailleurs, join(sortie, 'lien'));
    await expect(t.ouvrir({ chemin: 'lien/film/x.txt', taille: 1 })).rejects.toThrow('Chemin refusé');
    expect(readdirSync(ailleurs)).toEqual([]);
  });

  test('un fichier retiré du disque est signalé absent', async () => {
    const { sortie, t } = installer();
    const id = await ecrire(t, 'a.txt', 'abc');
    rmSync(join(sortie, 'a.txt'));
    expect(() => t.retrouver(id, 'a.txt')).toThrow('Fichier introuvable');
    expect(() => t.retrouver(999, 'a.txt')).toThrow('Fichier inconnu');
    expect(existsSync(join(sortie, 'a.txt'))).toBe(false);
  });
});
