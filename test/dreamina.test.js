// @vitest-environment node
// La liaison lance le faux outil comme le vrai : un programme par commande, avec ses options et ses codes de sortie.
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { inflateSync } from 'node:zlib';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { consigneDreamina, Dreamina, imageNeutre, OUTIL_DREAMINA } from '../desktop/src/dreamina.ts';
import { ligneCommande, lignesDreamina } from '../desktop/src/trace-dreamina.ts';
import { preferences } from '../src/lib/studioArchive';
import { fauxDreamina } from './electron/faux-dreamina.mjs';

const ID = '0b8f6c1e-5d2a-4f3b-8c7d-9e0a1b2c3d4e';
const IMAGE = `data:image/png;base64,${imageNeutre(8, 8).toString('base64')}`;
const demande = (autres = {}) => ({
  id: ID,
  modele: 'seedance',
  definition: '720p',
  prompt: 'TINO (@Image2) entre dans @Image1.',
  duree: 6,
  images: [IMAGE, IMAGE],
  prix: 222,
  ...autres,
});

let donnees, dossier, faux, pages, service;
const stockage = {
  lire: (cle) => (cle in donnees ? { [cle]: structuredClone(donnees[cle]) } : {}),
  ecrire: async (o) => void Object.assign(donnees, structuredClone(o)),
  retirer: async (cle) => void delete donnees[cle],
};
const neuf = (autres = {}) => {
  const d = new Dreamina(stockage, {
    dossier,
    cible: 'darwin-arm64',
    ouvrir: (url) => pages.push(url),
    essai: [process.execPath, resolve('test/electron/faux-dreamina.mjs')],
    ...autres,
  });
  d.rythme = 0;
  return d;
};
const appels = (nom) => faux.lire().appels.filter((a) => a === nom).length;
/** Le moteur enregistre la tentative, puis lance l'envoi. */
const inscrire = async (envoyer) => void (await envoyer());

beforeEach(() => {
  donnees = {};
  pages = [];
  dossier = mkdtempSync(join(tmpdir(), 'dreamina-'));
  faux = fauxDreamina(dossier);
  faux.regler({ connecte: true });
  service = neuf();
});
afterEach(() => {
  vi.restoreAllMocks();
  rmSync(dossier, { recursive: true, force: true });
});

// Seedance sera essayé par un créateur dont on ne voit pas l'écran : son rapport doit suffire à comprendre la panne.
test('le journal dit quelle commande a cassé et pourquoi, sans citer la consigne, un jeton ni le compte', async () => {
  const lignes = [];
  const s = neuf({ journal: (l) => lignes.push(l) });
  faux.regler({
    pannes: [
      {
        commande: 'node run',
        sortie: 13,
        erreur: {
          code: 4321,
          reason: 'region_blocked',
          message: `Not in your region: "TINO" ${ID}`,
          diagnostics: [{ detail: 'EU accounts' }],
        },
      },
    ],
  });
  expect(await s.creer(demande({ prompt: 'TINO (@Image2) chante sous la pluie.' }), inscrire)).toMatchObject({ etat: 'refusee' });
  expect(lignes.find((l) => l.includes('node quote'))).toMatch(/ · ok · [\d,]+ s · .*totalMaxCredits:222/);
  expect(lignes.at(-1)).toMatch(
    /^Dreamina · node run · sortie 13 · [\d,]+ s · erreur 4321 region_blocked · Not in your region: … … \/ EU accounts/,
  );
  const { noeuds } = faux.lire();
  const texte = lignes.join('\n');
  expect(JSON.stringify(noeuds)).toContain('chante sous la pluie');
  for (const secret of ['TINO', 'chante', 'ClipClap', dossier]) expect(texte).not.toContain(secret);
  // Le compte ne donne que ses champs : son identifiant et son solde nomment une personne.
  expect(lignes.find((l) => l.includes('auth account'))).not.toMatch(/\{.*\d/);
  expect(lignes.every((l) => !l.includes('\n'))).toBe(true);
});

test('un modèle renommé par Dreamina se lit dans le journal, avec les noms qu’il propose', async () => {
  // L'identifiant du modèle n'a jamais été vu sur un vrai compte. C'est la panne la plus probable du premier essai.
  const lignes = [];
  faux.regler({ modeles: ['seedance_3.0'] });
  expect(await neuf({ journal: (l) => lignes.push(l) }).compte()).toMatchObject({ code: 'abonnement' });
  expect(lignes.at(-1)).toContain('seedance_3.0[t2v m2v] · seedance_2.5 absent');
});

test('un outil bloqué ou muet laisse une ligne qui le dit', async () => {
  const lignes = [];
  const journal = (l) => lignes.push(l);
  await neuf({ journal, essai: [join(dossier, 'absent')] }).compte();
  expect(lignes.at(-1)).toContain('auth account · sortie coupe (ENOENT)');
  await neuf({ journal, essai: [process.execPath, '-e', 'console.log("Update available")', '--'] }).compte();
  expect(lignes.at(-1)).toContain('auth account · ok');
  expect(lignes.at(-1)).toContain('réponse illisible');
  const refus = neuf({ journal, essai: undefined, fetch: async () => new Response('', { status: 451 }) });
  await refus.connecter();
  expect(lignes.at(-1)).toContain('outil non installé');
});

test('une réponse sur le compte ne donne que ses champs, une longue réponse est coupée', () => {
  const recu = (data) => ({ sortie: 0, ms: 1200, recu: { ok: true, data } });
  expect(ligneCommande(['auth', 'account'], recu({ userId: 712345, name: 'Yen', status: 'vip', active: true }), 'm')).toBe(
    'Dreamina · auth account · ok · 1,2 s · {userId:nombre,name:texte,status:texte,active:true}',
  );
  // Une vidéo refusée au milieu d'un lot : la commande réussit, l'explication est dans sa ligne.
  const refusee = recu({
    items: [{ error: { code: 5006, reason: 'vip', message: 'Membership required', diagnostics: [{ detail: 'Advanced' }] } }],
  });
  expect(ligneCommande(['node', 'quote'], refusee, 'm')).toContain(
    'Membership required / Advanced · {items:[{error:{code:5006,reason:vip,',
  );
  const longue = ligneCommande(
    ['operation', 'wait'],
    recu({ state: 'running', items: Array.from({ length: 900 }, () => ({ note: 'x' })) }),
    'm',
  );
  expect(longue).toContain('state:running');
  expect(longue.length).toBeLessThan(500);
});

test('seules les lignes de Dreamina sortent du journal technique, les plus récentes', () => {
  // Le reste de `journal.log` cite des chemins et des fichiers du créateur.
  const ligne = (n) => `[2026-12-28 21:00:0${n}.000] [info]  Dreamina · node quote · ok · ${n}`;
  const intruse = '[2026-12-28 21:00:01.000] [error] Erreur du moteur /films/Tino Dreamina · x';
  const journal = [ligne(1), ligne(2), intruse, '    at pile', ligne(3)].join('\n');
  expect(lignesDreamina(journal, 2)).toEqual([ligne(2), ligne(3)]);
  expect(lignesDreamina('')).toEqual([]);
});

test('la connexion passe par la page de Dreamina, sans que ClipClap voie un mot de passe', async () => {
  faux.regler({ connecte: false });
  expect(await service.compte()).toMatchObject({ code: 'connexion' });
  expect(await service.connecter()).toEqual({ credits: 5000 });
  expect(pages).toEqual(['https://dreamina.capcut.com/essai?code=ABCD']);
  await service.oublier();
  expect(await service.compte()).toMatchObject({ code: 'connexion' });
});

test('une page de connexion refermée se recommence, elle ne passe pas pour une panne', async () => {
  faux.regler({ connecte: false, autorise: false });
  expect(await service.connecter()).toMatchObject({ code: 'connexion', message: expect.stringContaining('Clique de nouveau') });
});

test('une offre sans Seedance se dit avant tout devis', async () => {
  // Sans ce contrôle, le créateur préparerait tout son film avant de l'apprendre.
  faux.regler({ modeles: ['seedance_2.0_mini'] });
  expect(await service.compte()).toMatchObject({ code: 'abonnement' });
  faux.regler({ pannes: [{ commande: 'auth account', sortie: 1, erreur: { code: 10000, reason: 'vip_membership_required' } }] });
  expect(await service.compte()).toMatchObject({ code: 'abonnement' });
  expect(appels('canvas create')).toBe(0);
});

test('des commandes simultanées gardent chacune leur trace dans le faux outil', async () => {
  // L'app en lance plusieurs à la fois. Une écriture perdue effacerait un canevas, et l'essai accuserait l'app d'en créer deux.
  await Promise.all(Array.from({ length: 12 }, () => neuf().compte()));
  expect(appels('auth account')).toBe(12);
});

test('un devis ne dépense rien et garde un seul brouillon par durée', async () => {
  expect(await service.prix(6, '720p')).toEqual({ credits: 222 });
  // Sinon le canevas du créateur se remplirait d'un brouillon à chaque ouverture de la confirmation.
  expect(await Promise.all([service.prix(6, '720p'), neuf().prix(6, '720p'), service.prix(8, '480p')])).toEqual([
    { credits: 222 },
    { credits: 222 },
    { credits: 136 },
  ]);
  expect(appels('canvas create')).toBe(1);
  expect(appels('node create video')).toBe(2);
  expect(faux.facture).toEqual({ videos: 0, credits: 0 });
});

test('un canevas supprimé sur Dreamina se recrée, une coupure Internet n’en crée pas un de plus', async () => {
  await service.prix(6, '720p');
  faux.regler({ pannes: [{ commande: 'node quote', sortie: 1, erreur: { code: 1, reason: 'dns_resolution_failed' } }] });
  expect(await service.prix(6, '720p')).toMatchObject({ message: expect.stringContaining('connexion Internet') });
  expect(appels('canvas create')).toBe(1);
  faux.regler({ canevas: {} });
  expect(await service.prix(6, '720p')).toEqual({ credits: 222 });
  expect(appels('canvas create')).toBe(2);
});

test('un autre compte Dreamina a son propre canevas', async () => {
  await service.prix(6, '720p');
  faux.regler({ compte: 5 });
  expect(await service.prix(6, '720p')).toEqual({ credits: 222 });
  expect(appels('canvas create')).toBe(2);
});

test('la vidéo part une fois, avec ses images à leur place, et revient', async () => {
  expect(await service.creer(demande(), inscrire)).toEqual({ etat: 'acceptee', credits: 222 });
  const { envois, noeuds, images } = faux.lire();
  const noeud = noeuds[envois[ID].noeud];
  expect(noeud).toMatchObject({ definition: '720p', duree: 6 });
  // Un repère décalé donnerait le visage d'un personnage au décor.
  expect(noeud.prompt).toBe(`TINO ({{res:${noeud.refs[1]}}}) entre dans {{res:${noeud.refs[0]}}}.`);
  expect(noeud.refs.map((r) => images[r].nom)).toEqual(['image-1.png', 'image-2.png']);
  const suivi = await service.suivre(ID, 60000);
  expect(suivi.etat).toBe('prete');
  expect(Buffer.from(suivi.video).toString()).toBe('vidéo');
  expect(faux.facture).toEqual({ videos: 1, credits: 222 });
  // Les images de la scène ne restent pas sur le disque après l'envoi.
  expect(readdirSync(dossier).filter((n) => n.startsWith('travail-'))).toEqual([]);
});

test('un prix monté depuis l’accord bloque l’envoi avant le moteur', async () => {
  faux.regler({ tarifs: { '480p': 17, '720p': 40 } });
  const inscrit = vi.fn(inscrire);
  expect(await service.creer(demande(), inscrit)).toMatchObject({
    etat: 'refusee',
    message: expect.stringContaining('240 crédits au lieu de 222'),
  });
  expect(inscrit).not.toHaveBeenCalled();
});

test('un prix monté entre le devis et l’envoi est refusé par Dreamina lui-même', async () => {
  const envoi = await service.creer(demande(), async (envoyer) => {
    faux.regler({ tarifs: { '480p': 17, '720p': 40 } });
    await envoyer();
  });
  expect(envoi.etat).toBe('refusee');
  expect(faux.facture.videos).toBe(0);
  // Une demande jamais partie ne doit pas se présenter comme récupérable.
  expect(await service.suivre(ID, 0)).toMatchObject({ etat: 'erreur' });
});

test('un solde trop bas se dit avant l’envoi', async () => {
  faux.regler({ credits: 100 });
  expect(await service.creer(demande(), inscrire)).toMatchObject({ etat: 'refusee', code: 'quota' });
  expect(appels('node run')).toBe(0);
});

test('une réponse perdue après l’envoi ne passe jamais pour un refus et ne repart pas', async () => {
  // Le code 1 ne dit pas si la vidéo est partie. La dire refusée la ferait payer deux fois.
  faux.regler({ pannes: [{ commande: 'node run', sortie: 1, apres: true }] });
  expect(await service.creer(demande(), inscrire)).toEqual({ etat: 'acceptee', credits: 222 });
  expect(appels('node run')).toBe(1);
  expect(faux.facture).toEqual({ videos: 1, credits: 222 });
});

test('une demande sans nouvelles reste incertaine, puis se récupère par son identifiant', async () => {
  const muet = { sortie: 1 };
  faux.regler({
    pannes: [
      { commande: 'node run', apres: true, ...muet },
      { commande: 'operation status', ...muet },
      { commande: 'operation status', ...muet },
    ],
  });
  expect(await service.creer(demande(), inscrire)).toMatchObject({ etat: 'incertaine' });
  // L'app a pu être fermée entre-temps : seule la trace du disque reste.
  expect(await neuf().suivre(ID, 60000)).toMatchObject({ etat: 'prete' });
  expect(faux.facture.videos).toBe(1);
});

test.each([
  [2, 'panne'],
  [10, 'panne'],
  [11, 'connexion'],
  [13, 'abonnement'],
])('le code %i dit que rien n’est parti : la scène peut repartir', async (sortie, code) => {
  faux.regler({ pannes: [{ commande: 'node run', sortie }] });
  expect(await service.creer(demande(), inscrire)).toMatchObject({ etat: 'refusee', code });
  expect(faux.facture.videos).toBe(0);
});

test('un disque plein avant l’envoi se dit comme un refus, jamais comme une vidéo payée', async () => {
  // Une exception ferait garder les crédits dans le coût du film et attendre une vidéo qui n’existe pas.
  const plein = neuf({ dossier: join(dossier, 'plein') });
  rmSync(join(dossier, 'plein'), { recursive: true, force: true });
  writeFileSync(join(dossier, 'plein'), '');
  expect(await plein.creer(demande(), inscrire)).toEqual({
    etat: 'refusee',
    message: 'Ton disque refuse l’écriture. Libère de la place, puis réessaie.',
    code: 'panne',
  });
  expect(donnees.demandesDreamina).toBeUndefined();
});

test.each([
  ['remonte sans dépasser le prix accepté', 45, { etat: 'refusee', message: expect.stringContaining('changé son prix') }, 0],
  ['baisse encore', 30, { etat: 'acceptee', credits: 222 }, 180],
])('le montant inscrit reste un maximum quand le prix %s pendant l’envoi', async (_, tarif, attendu, debite) => {
  // Le créateur a accepté 300 et le dernier devis dit 222. Avec un plafond resté à 300, 270 partaient pour « 222 au plus ».
  const envoi = await service.creer(demande({ prix: 300 }), async (envoyer) => {
    faux.regler({ tarifs: { '480p': 17, '720p': tarif } });
    await envoyer();
  });
  expect(envoi).toMatchObject(attendu);
  expect(faux.facture.credits).toBe(debite);
});

test('une vidéo payée et jamais reçue reste récupérable après des mois, une vidéo reçue finit par s’oublier', async () => {
  const autre = (n) => demande({ id: `${n}b8f6c1e-5d2a-4f3b-8c7d-9e0a1b2c3d4e` });
  const vieillir = (id) => {
    donnees.demandesDreamina[id].le -= 90 * 86400000;
  };
  await service.creer(demande(), inscrire);
  vieillir(ID);
  await service.creer(autre(1), inscrire);
  faux.regler({ etapes: ['succeeded'] });
  expect(await service.suivre(ID, 0)).toMatchObject({ etat: 'prete' });
  // Reçue depuis longtemps, sa trace ne sert plus. Celle de la deuxième, jamais reçue, reste.
  vieillir(autre(1).id);
  await service.creer(autre(2), inscrire);
  expect(Object.keys(donnees.demandesDreamina)).toEqual([autre(1).id, autre(2).id]);
});

test('un arrêt pendant la préparation empêche le paiement', async () => {
  const envoi = service.creer(demande(), inscrire);
  await vi.waitFor(() => expect(appels('resource upload')).toBeGreaterThan(1));
  service.lacher(ID);
  expect(await envoi).toMatchObject({ etat: 'refusee', message: 'Arrêté' });
  expect(appels('node run')).toBe(0);
});

test('une vidéo ratée libère la scène sans promettre un remboursement', async () => {
  await service.creer(demande(), inscrire);
  faux.regler({ etapes: ['failed'] });
  expect(await service.suivre(ID, 0)).toMatchObject({ etat: 'echec', payee: 'inconnu' });
});

test('une vidéo encore en cours ou une coupure laisse la demande récupérable', async () => {
  await service.creer(demande(), inscrire);
  faux.regler({ etapes: ['running'] });
  expect(await service.suivre(ID, 0)).toMatchObject({ etat: 'attente' });
  faux.regler({
    etapes: ['succeeded'],
    pannes: [
      { commande: 'operation wait', sortie: 1 },
      { commande: 'operation wait', sortie: 1 },
    ],
  });
  expect(await service.suivre(ID, 60000)).toMatchObject({ etat: 'prete' });
});

test('une demande mal formée ne touche pas Dreamina', async () => {
  for (const autres of [
    { id: 'court' },
    { modele: 'wan' },
    { duree: 3 },
    { images: [] },
    { images: ['x'] },
    { prix: undefined },
    { prix: 22.5 },
  ])
    expect(await service.creer(demande(autres), inscrire)).toMatchObject({ etat: 'refusee' });
  expect(faux.lire().appels).toEqual([]);
});

test('le compte et les demandes ne partent pas dans une sauvegarde', async () => {
  await service.creer(demande(), inscrire);
  expect(Object.keys(donnees).sort()).toEqual(['demandesDreamina', 'espaceDreamina']);
  for (const cle of Object.keys(donnees)) expect(preferences).not.toContain(cle);
  // Le jeton d'accord vaut un paiement : il ne s'enregistre pas.
  expect(JSON.stringify(donnees)).not.toContain(Object.keys(faux.lire().accords)[0]);
});

test('une clé Dreamina de la machine n’atteint pas l’outil', async () => {
  // Elle ferait payer un compte d'entreprise à l'insu du créateur.
  vi.stubEnv('DREAMINA_CANVAS_ENTERPRISE_ACCESS_KEY', 'autre');
  const espion = join(dossier, 'env.mjs');
  writeFileSync(
    espion,
    'process.stderr.write(JSON.stringify({ ok: false, error: { code: 1, reason: "network_" + Object.keys(process.env).filter((k) => /ENTERPRISE/.test(k)).length } })); process.exitCode = 1;',
  );
  const lignes = [];
  await neuf({ essai: [process.execPath, espion], journal: (l) => lignes.push(l) }).compte();
  expect(lignes.at(-1)).toContain('network_0');
  vi.unstubAllEnvs();
});

test('l’outil se télécharge au clic, et un fichier différent n’est jamais lancé', async () => {
  const fichier = OUTIL_DREAMINA.fichiers['darwin-arm64'];
  const adresses = [];
  const reseau = async (url) => {
    adresses.push(url);
    return new Response(Buffer.alloc(fichier.taille), { headers: { 'content-length': String(fichier.taille) } });
  };
  const vrai = neuf({ essai: undefined, fetch: reseau });
  // Ouvrir Comptes ne doit pas télécharger 36 Mo.
  expect(await vrai.compte()).toMatchObject({ code: 'connexion' });
  expect(adresses).toEqual([]);
  expect(await vrai.connecter()).toMatchObject({ code: 'liaison' });
  expect(adresses).toEqual([`${OUTIL_DREAMINA.source}/${fichier.nom}`]);
  expect(existsSync(join(dossier, OUTIL_DREAMINA.version, fichier.nom))).toBe(false);
  expect(await neuf({ essai: undefined, cible: 'linux-x64', fetch: reseau }).connecter()).toMatchObject({ code: 'liaison' });
});

test('un arrêt brutal ne laisse pas les images d’une scène sur le disque', () => {
  mkdirSync(join(dossier, 'travail-abc'));
  neuf();
  expect(existsSync(join(dossier, 'travail-abc'))).toBe(false);
});

test.each([
  ['{{node:x}} @Image1 @Image12', '((node:x)) {{res:a}} @Image12'],
  // Échapper « {{ » laissait passer ces deux écritures : Dreamina refusait la scène à chaque essai.
  ['{{{res:x}}}', '(((res:x)))'],
  ['{@Image1}', '({{res:a}})'],
])('une accolade du texte n’ouvre pas de référence : %s', (texte, attendu) => {
  expect(consigneDreamina(texte, ['a'])).toBe(attendu);
});

test('changer de compte relit son offre, au lieu de garder celle de l’ancien', async () => {
  expect(await service.compte()).toEqual({ credits: 5000 });
  // Une connexion déjà ouverte revient sans page : il faut quitter le premier compte pour en choisir un autre.
  await service.connecter();
  expect(pages).toEqual([]);
  await service.oublier();
  faux.regler({ compte: 5, modeles: [] });
  expect(await service.connecter()).toMatchObject({ code: 'abonnement' });
  expect(pages).toHaveLength(1);
  // L’offre peut aussi expirer pendant que l’app reste ouverte.
  faux.regler({ modeles: ['seedance_2.5'] });
  expect(await service.compte()).toEqual({ credits: 5000 });
  faux.regler({ modeles: [] });
  expect(await service.compte()).toMatchObject({ code: 'abonnement' });
});

test('une vidéo payée avec un autre compte dit lequel relier, au lieu d’échouer à chaque essai', async () => {
  // Sans la raison, le créateur l’abandonnerait et la paierait une seconde fois.
  await service.creer(demande(), inscrire);
  faux.regler({ compte: 5 });
  expect(await service.suivre(ID, 0)).toMatchObject({ etat: 'erreur', message: expect.stringContaining('un autre compte Dreamina') });
  faux.regler({ compte: 4100200300, etapes: ['succeeded'] });
  expect(await service.suivre(ID, 60000)).toMatchObject({ etat: 'prete' });
  expect(faux.facture.videos).toBe(1);
  expect([service.connait(ID), service.connait('autre')]).toEqual([true, false]);
});

test('l’image du devis est un vrai PNG vertical', () => {
  const png = imageNeutre();
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([720, 1280]);
  const debut = png.indexOf('IDAT') + 4;
  expect(inflateSync(png.subarray(debut, debut + png.readUInt32BE(debut - 8))).length).toBe(1280 * (1 + 720 * 3));
});
