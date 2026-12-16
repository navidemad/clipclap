// @vitest-environment node
// Mise à jour de la coquille : l'app ne doit installer que ce que la CI a signé, jamais une version plus ancienne,
// et ne jamais laisser une app à moitié remplacée.
import { execFileSync } from 'node:child_process';
import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { CLES } from '../desktop/src/cles.ts';
import { clePublique, plusRecente, signerIndex, verifierIndex } from '../desktop/src/index-signe.ts';
import { obstacleMac, SCRIPT_MAC } from '../desktop/src/installer.ts';
import { chercher, recuperer, urlFichier, urlIndex } from '../desktop/src/mise-a-jour.ts';

const dossiers = [];
function dossier() {
  const d = realpathSync(mkdtempSync(join(tmpdir(), 'studio-maj-')));
  dossiers.push(d);
  return d;
}
afterEach(() => {
  for (const d of dossiers.splice(0)) rmSync(d, { recursive: true, force: true });
});

function paire() {
  const { privateKey, publicKey } = generateKeyPairSync('ed25519');
  return { privee: privateKey, publique: publicKey.export({ type: 'spki', format: 'der' }).subarray(-32).toString('base64') };
}
const sha = (octets) => createHash('sha256').update(octets).digest('hex');
const CONTENU = Buffer.from('nouvelle coquille');
const corps = (version = '0.2.0', fichier = { nom: 'Studio-local-0.2.0-mac-arm64.zip', taille: CONTENU.length, sha256: sha(CONTENU) }) => ({
  format: 1,
  canal: 'coquille',
  version,
  publie: '2026-12-16T00:00:00.000Z',
  fichiers: { 'darwin-arm64': fichier },
});

describe('index signé', () => {
  const cle = paire();
  const cles = { principale: cle.publique };

  test('un index signé par une clé de confiance est accepté', () => {
    expect(verifierIndex(signerIndex(corps(), cle.privee, 'principale'), cles, 'coquille').version).toBe('0.2.0');
  });

  // Avec le jeton du dépôt public, on peut remplacer l'index et ses empreintes : seule la signature protège.
  test('un index modifié après signature est refusé', () => {
    const enveloppe = JSON.parse(signerIndex(corps(), cle.privee, 'principale'));
    enveloppe.corps = enveloppe.corps.replace(sha(CONTENU), 'a'.repeat(64));
    expect(() => verifierIndex(JSON.stringify(enveloppe), cles, 'coquille')).toThrow('Signature invalide');
  });

  test('une clé inconnue, une autre clé ou un autre canal sont refusés', () => {
    const intrus = paire();
    expect(() => verifierIndex(signerIndex(corps(), intrus.privee, 'intrus'), cles, 'coquille')).toThrow('Clé de signature inconnue');
    expect(() => verifierIndex(signerIndex(corps(), intrus.privee, 'principale'), cles, 'coquille')).toThrow('Signature invalide');
    expect(() => verifierIndex(signerIndex(corps(), cle.privee, 'principale'), cles, 'contenu')).toThrow('Canal inattendu');
    expect(() => verifierIndex(signerIndex(corps(), cle.privee, 'toString'), cles, 'coquille')).toThrow('Clé de signature inconnue');
  });

  // Même signé, un nom de fichier ne doit pas pouvoir sortir du dossier de téléchargement.
  test('un nom de fichier dangereux est refusé même s’il est signé', () => {
    const texte = JSON.stringify(corps('0.2.0', { nom: '../evade.zip', taille: 1, sha256: 'a'.repeat(64) }));
    const enveloppe = { cle: 'principale', signature: sign(null, Buffer.from(texte), cle.privee).toString('base64'), corps: texte };
    expect(() => verifierIndex(JSON.stringify(enveloppe), cles, 'coquille')).toThrow('Nom de fichier invalide');
  });

  test('les versions se comparent nombre par nombre', () => {
    expect(plusRecente('0.10.0', '0.9.9')).toBe(true);
    expect(plusRecente('0.1.1', '0.1.1')).toBe(false);
    expect(plusRecente('0.1.0', '0.1.1')).toBe(false);
    expect(() => plusRecente('0.1', '0.1.0')).toThrow();
  });

  test('les clés de confiance livrées sont des clés ed25519 valides', () => {
    expect(Object.keys(CLES).sort()).toEqual(['principale', 'secours']);
    for (const brute of Object.values(CLES)) expect(clePublique(brute).asymmetricKeyType).toBe('ed25519');
  });
});

describe('recherche et téléchargement', () => {
  const cle = paire();
  function reglages(version, reponses) {
    const appels = [];
    const r = {
      depot: 'https://exemple.invalid/depot',
      canal: 'coquille',
      cles: { principale: cle.publique },
      version,
      plateforme: 'darwin',
      arch: 'arm64',
      dossier: dossier(),
      fetch: async (url) => {
        appels.push(url);
        const reponse = reponses[url];
        return reponse ? new Response(reponse) : new Response('absent', { status: 404 });
      },
    };
    return { r, appels };
  }
  const index = (c) => signerIndex(c, cle.privee, 'principale');

  test('une version plus récente est téléchargée et vérifiée', async () => {
    const { r } = reglages('0.1.0', {});
    const c = corps();
    r.fetch = async (url) =>
      new Response(url === urlIndex(r) ? index(c) : url === urlFichier(r, '0.2.0', c.fichiers['darwin-arm64'].nom) ? CONTENU : null, {
        status: url === urlIndex(r) || url.endsWith('.zip') ? 200 : 404,
      });
    const trouvee = await chercher(r);
    expect(trouvee.version).toBe('0.2.0');
    expect(readFileSync(trouvee.chemin)).toEqual(CONTENU);
  });

  // Un index ancien rejoué (ou publié par un vieux workflow) ne doit jamais faire redescendre l'app.
  test('une version égale ou plus ancienne ne télécharge rien et nettoie les restes', async () => {
    const { r, appels } = reglages('0.2.0', {});
    mkdirSync(join(r.dossier, 'coquille', '0.1.5'), { recursive: true });
    r.fetch = async (url) => {
      appels.push(url);
      return new Response(index(corps('0.1.9')));
    };
    expect(await chercher(r)).toBeNull();
    expect(appels).toEqual([urlIndex(r)]);
    expect(existsSync(join(r.dossier, 'coquille'))).toBe(false);
  });

  test('un fichier dont l’empreinte diffère de l’index est refusé et effacé', async () => {
    const { r } = reglages('0.1.0', {});
    r.fetch = async (url) => new Response(url === urlIndex(r) ? index(corps()) : Buffer.from('coquille piégée'));
    await expect(chercher(r)).rejects.toThrow();
    const restes = readdirSync(join(r.dossier, 'coquille', '0.2.0'));
    expect(restes).toEqual([]);
  });

  test('un fichier plus gros que prévu est coupé', async () => {
    const d = dossier();
    const f = async () => new Response(Buffer.alloc(CONTENU.length + 10));
    await expect(recuperer('u', { nom: 'a.zip', taille: CONTENU.length, sha256: sha(CONTENU) }, d, f)).rejects.toThrow();
    expect(readdirSync(d)).toEqual([]);
  });

  test('les outils reprennent après coupure et contrôlent aussi les octets déjà sur disque', async () => {
    const d = dossier();
    const fichier = { nom: 'outils.tar.gz', taille: CONTENU.length, sha256: sha(CONTENU) };
    const appeler = (f) => recuperer('u', fichier, d, f, undefined, undefined, true);
    await expect(appeler(async () => new Response(CONTENU.subarray(0, 3)))).rejects.toThrow('incomplet');
    const fin = async (_url, { headers }) => {
      expect(headers.Range).toBe('bytes=3-');
      return new Response(CONTENU.subarray(3), {
        status: 206,
        headers: { 'Content-Range': `bytes 3-${CONTENU.length - 1}/${CONTENU.length}` },
      });
    };
    expect(readFileSync(await appeler(fin))).toEqual(CONTENU);
    rmSync(join(d, fichier.nom));
    writeFileSync(join(d, fichier.nom + '.part'), 'xxx');
    await expect(appeler(fin)).rejects.toThrow('SHA-256');
    expect(readdirSync(d)).toEqual([]);
    writeFileSync(join(d, fichier.nom + '.part'), 'xxx');
    expect(readFileSync(await appeler(async () => new Response(CONTENU)))).toEqual(CONTENU);
  });

  test('un fichier déjà téléchargé et intact n’est pas retéléchargé', async () => {
    const d = dossier();
    writeFileSync(join(d, 'a.zip'), CONTENU);
    const f = async () => {
      throw new Error('aucun réseau attendu');
    };
    expect(await recuperer('u', { nom: 'a.zip', taille: CONTENU.length, sha256: sha(CONTENU) }, d, f)).toBe(join(d, 'a.zip'));
  });

  test('un Mac Intel ne tente jamais d’installer le ZIP Apple Silicon après la fin des builds Intel', async () => {
    const { r } = reglages('0.1.0', {});
    r.plateforme = 'darwin';
    r.arch = 'x64';
    r.fetch = async () => new Response(index(corps()));
    expect(await chercher(r)).toBeNull();
  });

  test('sans index publié, ou sans fichier pour cette machine, rien ne se passe', async () => {
    const { r } = reglages('0.1.0', {});
    expect(await chercher(r)).toBeNull();
    r.plateforme = 'win32';
    r.arch = 'x64';
    r.fetch = async () => new Response(index(corps()));
    expect(await chercher(r)).toBeNull();
  });
});

describe('remplacement de l’app sous Mac', () => {
  test('une app lancée depuis l’image disque, une copie isolée ou un dossier protégé n’est pas remplacée', () => {
    expect(obstacleMac('/private/var/folders/x/AppTranslocation/ABC/d/Studio local.app', () => true)).toMatch(/Applications/);
    expect(obstacleMac('/Volumes/Studio local/Studio local.app', () => true)).toMatch(/image disque/);
    expect(obstacleMac('/Applications/Studio local.app', () => false)).toMatch(/protégé/);
    expect(obstacleMac('/Applications/Studio local.app', () => true)).toBeNull();
  });

  const posix = process.platform !== 'win32';
  test.runIf(posix)('le script remplace l’app une fois le processus terminé', () => {
    const d = dossier();
    const app = join(d, 'Studio local.app');
    const attente = join(d, '.Studio local 0.2.0.maj');
    mkdirSync(join(app, 'Contents'), { recursive: true });
    writeFileSync(join(app, 'Contents', 'v'), 'ancienne');
    mkdirSync(join(attente, 'Studio local.app', 'Contents'), { recursive: true });
    writeFileSync(join(attente, 'Studio local.app', 'Contents', 'v'), 'nouvelle');
    execFileSync('/bin/sh', ['-c', SCRIPT_MAC, 'essai', '999999', app, join(attente, 'Studio local.app'), '']);
    expect(readFileSync(join(app, 'Contents', 'v'), 'utf8')).toBe('nouvelle');
    expect(readdirSync(d)).toEqual(['Studio local.app']);
  });

  // Si la nouvelle app manque au moment de l'échange, l'ancienne doit rester lançable.
  test.runIf(posix)('si la nouvelle app manque, l’ancienne est remise en place', () => {
    const d = dossier();
    const app = join(d, 'Studio local.app');
    mkdirSync(join(app, 'Contents'), { recursive: true });
    writeFileSync(join(app, 'Contents', 'v'), 'ancienne');
    execFileSync('/bin/sh', ['-c', SCRIPT_MAC, 'essai', '999999', app, join(d, '.absente', 'Studio local.app'), '']);
    expect(readFileSync(join(app, 'Contents', 'v'), 'utf8')).toBe('ancienne');
  });
});
