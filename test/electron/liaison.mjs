// La liaison locale dans la vraie coquille : la page envoie sa demande au preload, la coquille lance l'hôte
// avec les outils, relaie les trames, et l'arrête quand la page ferme le port.
// Prérequis : comme studio.mjs. Avec STUDIO_OUTILS_REELS=<dossier assemblé par desktop/outils/assembler.ts>,
// un dernier test lance le vrai hôte (scripts/acp) avec le vrai Codex.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { after, before, test } from 'node:test';
import { attendreStudio, lancerElectron, ouvrirImport, ouvrirProjets, verifierDiscretion } from './lancement.mjs';

const racine = resolve(import.meta.dirname, '..', '..');
const contenu = join(racine, '.output', 'studio');
const electron = createRequire(join(racine, 'desktop', 'package.json'))('electron');
const donnees = mkdtempSync(join(tmpdir(), 'studio-liaison-app-'));

function fauxOutils() {
  const d = join(donnees, 'outils');
  mkdirSync(d, { recursive: true });
  const chemins = { claude: 'claude', codex: 'codex', grok: 'grok', ffmpeg: 'ffmpeg', ffprobe: 'ffprobe' };
  for (const f of Object.values(chemins)) writeFileSync(join(d, f), '#!/bin/sh\n', { mode: 0o755 });
  writeFileSync(join(d, 'outils.json'), JSON.stringify({ format: 1, empreinte: 'local', cible: 'local', chemins }));
  return d;
}

// Faux hôte : répond à la demande en deux fragments, ou lance un agent qui ne s'arrête pas seul.
function fauxHote() {
  const d = join(donnees, 'scripts');
  const exe = join(d, process.platform === 'win32' ? 'faux.exe' : 'faux');
  if (existsSync(exe)) return exe;
  mkdirSync(d, { recursive: true });
  writeFileSync(
    join(d, 'hote.mjs'),
    `import { spawn } from 'node:child_process';
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
const t = (m) => { const c = Buffer.from(JSON.stringify(m)); const n = Buffer.alloc(4); n.writeUInt32LE(c.length); return Buffer.concat([n, c]); };
const cfg = JSON.parse(readFileSync(join(process.cwd(), 'installation.json'), 'utf8'));
if (process.argv[2] !== cfg.origin) process.exit(3);
const morceaux = [];
for await (const m of process.stdin) { morceaux.push(m); const b = Buffer.concat(morceaux); if (b.length >= 4 && b.length >= 4 + b.readUInt32LE(0)) break; }
const q = JSON.parse(Buffer.concat(morceaux).toString('utf8', 4));
if(q.agent==='codex' && !q.check) appendFileSync(${JSON.stringify(join(donnees, 'envois.log'))},(q.collect?'collect':'envoi')+' '+(q.collect??q.id)+'\\n');
const coupure=process.env.STUDIO_RETENIR && existsSync(process.env.STUDIO_RETENIR+'.coupure');
if(coupure && q.agent==='codex' && !q.check) {
 if(q.collect && existsSync(process.env.STUDIO_RETENIR+'.cache')){
   process.stdout.write(Buffer.concat([t({part:readFileSync(${JSON.stringify(join(racine, 'src/public/icon128.png'))}).toString('base64')}),t({done:true})]));
 } else if(q.collect) process.stdout.write(t({error:'Introuvable'}));
 else {process.stdout.write(t({started:true}));process.exitCode=1;}
}else if(q.agent==='claude-brouillon' && process.env.STUDIO_RETENIR){
 process.stdout.write(t({started:true,stream:true}));
 for(let i=0;i<600&&!existsSync(process.env.STUDIO_RETENIR);i++) await new Promise(ok=>setTimeout(ok,50));
 const texte=${JSON.stringify(`IMAGES:
@Image1 = reference
@Image2 = reference
VOICES: voix adulte femme, timbre chaud, débit rapide
TIMELINE:
[0-6s] Close-up: "Ma robe ?! Qui a fait ça ?"
SOUND: room.
QUALITY: stable.`)};
 process.stdout.write(Buffer.concat([t({part:texte}),t({done:true,suiteBrouillons:false})]));
}else if(q.agent==='codex'&&q.text?.length>45){
 if (process.env.STUDIO_RETENIR && q.autreImageEnCours === true) writeFileSync(process.env.STUDIO_RETENIR+'.deuxieme',q.id);
 process.stdout.write(t({started:true,limiteImages:2}));
 if (process.env.STUDIO_RETENIR && (!existsSync(process.env.STUDIO_RETENIR+'.scenes') || q.autreImageEnCours)) {
   for(let i=0;i<600&&!existsSync(process.env.STUDIO_RETENIR);i++) await new Promise(ok=>setTimeout(ok,50));
 } else await new Promise(ok=>setTimeout(ok,1600));
 process.stdout.write(Buffer.concat([t({part:readFileSync(${JSON.stringify(join(racine, 'src/public/icon128.png'))}).toString('base64')}),t({done:true,limiteImages:2})]));
}else if(q.text==='interrompre') {
  process.stdout.write(t({started:true}));
  process.exitCode=1;
} else if (q.text === 'bloque') {
  const agent = spawn(${JSON.stringify(process.execPath)}, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore' });
  writeFileSync(${JSON.stringify(join(donnees, 'pids.json'))}, JSON.stringify({ hote: process.pid, agent: agent.pid }));
  process.stdout.write(t({ started: true }));
  process.on('SIGTERM', () => {});
  setInterval(() => {}, 1000);
} else {
  process.stdout.write(Buffer.concat([t({ started: true, stream: true }), t({ part: q.text + ' ' }), t({ part: 'réponse' })]));
  process.stdout.write(t({ done: true }));
}
`,
  );
  execFileSync('bun', ['compile', 'hote.mjs', '--outfile', exe], { cwd: d });
  return exe;
}

async function lancer(env, { reouverture } = {}) {
  const app = await lancerElectron({
    executablePath: electron,
    reouverture,
    args: [join(racine, 'desktop'), ...(process.platform === 'linux' ? ['--no-sandbox'] : [])],
    env: {
      STUDIO_DONNEES: join(donnees, 'profil'),
      STUDIO_CONTENU: contenu,
      STUDIO_TELECHARGEMENTS: join(donnees, 'sortie'),
      ...env,
    },
  });
  return attendreStudio(app, 'liaison');
}

// Ouvre un port depuis la page, poste une demande et rend les messages reçus jusqu'à la déconnexion.
const echange = (page, demande, { fermerApres } = {}) =>
  page.evaluate(
    ([demande, fermerApres]) =>
      new Promise((ok) => {
        const recus = [];
        const annuler = window.studio.liaison.demander(demande, (e) => {
          if ('fin' in e) return ok({ recus, rupture: e.erreur });
          const m = e.message;
          recus.push(m);
          if (m.done || (fermerApres && m[fermerApres])) {
            annuler();
            ok({ recus });
          }
        });
      }),
    [demande, fermerApres],
  );

const vivant = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

before(() => {
  assert.ok(existsSync(join(contenu, 'studio.html')), 'Lance d’abord bun run build');
  assert.ok(existsSync(join(racine, 'desktop', 'out', 'main.js')), 'Lance d’abord bun run build dans desktop/');
});
after(() => rmSync(donnees, { recursive: true, force: true }));

test('la page reçoit toutes les trames de l’hôte, dans l’ordre, puis la fin', async () => {
  const { app, page } = await lancer({ STUDIO_OUTILS: fauxOutils(), STUDIO_LIAISON: fauxHote() });
  try {
    const { recus, rupture } = await echange(page, { agent: 'codex-text', text: 'Bonjour', images: [] });
    assert.equal(rupture, undefined);
    const refuse = await echange(page, { agent: 'inconnu', check: true });
    assert.deepEqual(refuse.recus, []);
    assert.equal(refuse.rupture, 'Agent inconnu');
    assert.deepEqual(await page.evaluate(() => Object.keys(window.studio.liaison)), ['demander']);
    assert.deepEqual(recus, [{ started: true, stream: true }, { part: 'Bonjour ' }, { part: 'réponse' }, { done: true }]);
  } finally {
    await app.close();
  }
});

test('fermer le port arrête l’hôte et l’agent qu’il a lancé', async () => {
  const { app, page } = await lancer({ STUDIO_OUTILS: fauxOutils(), STUDIO_LIAISON: fauxHote() });
  try {
    await echange(page, { agent: 'codex-text', text: 'bloque', images: [] }, { fermerApres: 'started' });
    const { hote, agent } = JSON.parse(readFileSync(join(donnees, 'pids.json'), 'utf8'));
    const fin = Date.now() + 15000;
    while ((vivant(hote) || vivant(agent)) && Date.now() < fin) await new Promise((r) => setTimeout(r, 100));
    assert.ok(!vivant(hote) && !vivant(agent), 'L’hôte ou son agent tourne encore après la fermeture du port');
  } finally {
    await app.close();
  }
});

// Une génération en cours : fermer la fenêtre demande d'abord (réponse simulée par STUDIO_FERMETURE).
async function ouvrirBloque(reponse, options) {
  rmSync(join(donnees, 'pids.json'), { force: true });
  const { app, page } = await lancer({ STUDIO_OUTILS: fauxOutils(), STUDIO_LIAISON: fauxHote(), STUDIO_FERMETURE: reponse }, options);
  await page.evaluate(
    () =>
      new Promise((ok) => {
        window.studio.liaison.demander({ agent: 'codex-text', text: 'bloque', images: [] }, (e) => e.message?.started && ok());
      }),
  );
  return { app, page, ...JSON.parse(readFileSync(join(donnees, 'pids.json'), 'utf8')) };
}

test('la croix masque le Studio, une seconde ouverture le retrouve et « Attendre la fin » préserve l’hôte', async () => {
  const { app, hote, agent } = await ouvrirBloque('attendre', { reouverture: true });
  try {
    await verifierDiscretion(app, 1, { reouverture: true });
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close());
    assert.equal(await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isVisible()), false);
    assert.equal(
      await app.evaluate(({ app, BrowserWindow, powerMonitor }) => {
        powerMonitor.emit('resume');
        app.emit('second-instance', {}, [], process.cwd(), {});
        return BrowserWindow.getAllWindows()[0].isVisible();
      }),
      true,
    );
    await verifierDiscretion(app, 1, { reouverture: true });
    await app.evaluate(({ app }) => app.quit());
    await new Promise((r) => setTimeout(r, 1500));
    assert.equal(await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length), 1);
    assert.ok(vivant(hote), 'L’hôte a été arrêté alors que l’utilisateur attend la fin');
  } finally {
    // app.exit() contourne will-quit et laisse tourner les deux processus détachés.
    await app.evaluate(() => {
      process.env.STUDIO_FERMETURE = 'quitter';
    });
    await app.close();
  }
  assert.ok(!vivant(hote) && !vivant(agent), 'Le nettoyage après attente doit arrêter le faux hôte et son agent');
});

test('quitter pendant une génération, puis « Quitter quand même » : l’app se ferme et arrête l’hôte', async () => {
  const { app, hote, agent } = await ouvrirBloque('quitter');
  const fermee = new Promise((ok) => app.process().once('exit', ok));
  await app.evaluate(({ app }) => app.quit());
  await fermee;
  const fin = Date.now() + 15000;
  while ((vivant(hote) || vivant(agent)) && Date.now() < fin) await new Promise((r) => setTimeout(r, 100));
  assert.ok(!vivant(hote) && !vivant(agent), 'L’hôte ou son agent tourne encore après la fermeture de l’app');
});

test('sans outils, la page apprend qu’ils s’installent au lieu d’une liaison indisponible', async () => {
  const { app, page } = await lancer({ STUDIO_OUTILS: join(donnees, 'absent') });
  try {
    const { rupture } = await echange(page, { agent: 'codex', check: true });
    assert.equal(rupture, 'Outils en cours d’installation');
  } finally {
    await app.close();
  }
});

test('le vrai hôte répond avec le vrai Codex', { skip: !process.env.STUDIO_OUTILS_REELS }, async () => {
  const { app, page } = await lancer({ STUDIO_OUTILS: resolve(process.env.STUDIO_OUTILS_REELS) });
  try {
    const { recus, rupture } = await echange(page, { agent: 'codex', check: true });
    // Sans compte connecté (CI), l'hôte répond « Connexion requise » ; connecté, il termine la vérification.
    const dernier = recus.at(-1);
    assert.ok(dernier?.done || /^Connexion requise • codex$/.test(dernier?.error ?? ''), JSON.stringify({ recus, rupture }));
  } finally {
    await app.close();
  }
});

test('un envoi d’image exige une tentative du bon film et ne peut pas être rejoué après redémarrage', async () => {
  const id = crypto.randomUUID();
  const env = { STUDIO_OUTILS: fauxOutils(), STUDIO_LIAISON: fauxHote(), STUDIO_DONNEES: join(donnees, 'file') };
  const q = { agent: 'codex', id, text: 'Scène du film', images: [] };
  let { app, page } = await lancer(env);
  try {
    const refuse = await echange(page, q);
    assert.deepEqual(refuse.recus, []);
    // Sous Windows, le premier hôte peut encore retenir son répertoire pendant que le second démarre.
    const liaison = join(env.STUDIO_DONNEES, 'liaison');
    const repere = join(
      liaison,
      readdirSync(liaison).find((nom) => nom.endsWith('-local')),
      'encore-utilise',
    );
    writeFileSync(repere, '');
    await page.evaluate(
      (id) =>
        window.studio.projets.valider(
          [
            ['pkgs', 'a', JSON.stringify({ id: 'a', title: 'Film', html: '', scenes: [1] })],
            ['state', 'a', JSON.stringify({ jobs: { 'img:1': { st: 'run', sent: 42, request: { id } } } })],
          ],
          'save',
          [],
        ),
      id,
    );
    const reponse = await echange(page, q);
    assert.ok(existsSync(repere), 'Le répertoire de travail du premier hôte doit rester disponible');
    assert.deepEqual(reponse.recus.at(-1), { done: true }, reponse.rupture);
    assert.deepEqual((await echange(page, q)).recus, []);
  } finally {
    await app.close();
  }
  ({ app, page } = await lancer(env));
  try {
    assert.deepEqual((await echange(page, q)).recus, []);
    assert.deepEqual((await echange(page, { agent: 'codex', collect: id })).recus.at(-1), { done: true });
    const journal = readFileSync(join(donnees, 'envois.log'), 'utf8').trim().split('\n');
    assert.equal(journal.filter((s) => s === 'envoi ' + id).length, 1);
    assert.ok(journal.includes('collect ' + id));
  } finally {
    await app.close();
  }
});

test('après rupture, le moteur recherche la copie locale sans reposter la consigne et bloque la vidéo non validée', async () => {
  const id = crypto.randomUUID();
  const video = crypto.randomUUID();
  const { app, page } = await lancer({
    STUDIO_OUTILS: fauxOutils(),
    STUDIO_LIAISON: fauxHote(),
    STUDIO_DONNEES: join(donnees, 'collecte'),
  });
  try {
    await page.evaluate(
      ([id, video]) =>
        window.studio.projets.valider(
          [
            ['pkgs', 'b', JSON.stringify({ id: 'b', title: 'Film', html: '', scenes: [1] })],
            [
              'state',
              'b',
              JSON.stringify({
                jobs: { 'img:1': { st: 'run', sent: 42, request: { id } }, 'vid:1': { st: 'run', sent: 45, request: { id: video } } },
              }),
            ],
          ],
          'save',
          [],
        ),
      [id, video],
    );
    const interdit = await echange(page, { agent: 'grok', id: video, text: 'vidéo', images: ['data:image/png;base64,QQ=='], duration: 2 });
    assert.match(interdit.rupture, /validation des images/);
    const e = await echange(page, { agent: 'codex', id, text: 'interrompre', images: [] });
    assert.deepEqual(e.recus, [{ started: true }]);
    assert.ok(e.rupture);
    const journal = () =>
      readFileSync(join(donnees, 'envois.log'), 'utf8')
        .trim()
        .split('\n')
        .filter((l) => l.endsWith(id));
    const fin = Date.now() + 7000;
    while (journal().length < 2 && Date.now() < fin) await new Promise((r) => setTimeout(r, 50));
    assert.deepEqual(journal(), ['envoi ' + id, 'collect ' + id]);
  } finally {
    await app.close();
  }
});

// Les tests de production démarrent sur « Nouveau projet ». Sinon l’import peut chercher le menu
// d’un film alors que la vérification initiale des comptes affiche encore « Préparation ».
function profilPret(nom, moteurVideo = 'grok') {
  const profil = join(donnees, nom);
  mkdirSync(profil, { recursive: true });
  writeFileSync(
    join(profil, 'reglages.json'),
    JSON.stringify({
      settings: { writer: 'claude', moteurVideo },
      comptes: { verifies: ['claude', 'gpt', moteurVideo] },
    }),
  );
  return profil;
}

for (const redemarrer of [false, true])
  test('récupération automatique sans nouvel envoi ' + (redemarrer ? 'au démarrage' : 'après rupture'), async () => {
    const profil = profilPret('reprise-' + redemarrer);
    const signal = profil + '-signal';
    writeFileSync(signal + '.coupure', '');
    if (!redemarrer) writeFileSync(signal + '.cache', '');
    const env = { STUDIO_OUTILS: fauxOutils(), STUDIO_LIAISON: fauxHote(), STUDIO_DONNEES: profil, STUDIO_RETENIR: signal };
    let { app, page } = await lancer(env);
    const log = join(donnees, 'envois.log');
    const avant = existsSync(log) ? readFileSync(log, 'utf8').length : 0;
    try {
      page.setDefaultTimeout(9000);
      await ouvrirImport(page);
      await page.locator('dialog input[type=file]').setInputFiles(join(racine, 'test/fixtures/conforme.md'));
      await page.getByText('Importer ce scénario').click();
      await page.getByRole('button', { name: 'Générer les planches', exact: true }).waitFor();
      const projet = await page.evaluate(async () => {
        const [projet] = await window.studio.projets.cles('pkgs');
        const t = window.studio.travaux;
        window.fins = [];
        t.ecouter((e) => {
          if (e.etat === 'termine') window.fins.push(e);
        });
        await t.lancer({ projet, revision: await t.revision(projet), action: { etape: 1 } });
        return projet;
      });
      try {
        await page.waitForFunction(() => window.fins.length >= 2, null, { timeout: 15000 });
      } catch (e) {
        console.log(await page.evaluate(() => window.fins));
        throw e;
      }
      const medias = () => page.evaluate(() => window.studio.projets.cles('media'));
      if (redemarrer) {
        assert.deepEqual(await medias(), []);
        await app.close();
        writeFileSync(signal + '.cache', '');
        ({ app, page } = await lancer(env));
        const limite = Date.now() + 10000;
        while (!(await medias()).length && Date.now() < limite) await new Promise((ok) => setTimeout(ok, 50));
      }
      const etat = await page.evaluate(async (p) => JSON.parse(await window.studio.projets.lire('state', p)), projet);
      const journal = readFileSync(log, 'utf8').slice(avant).trim().split('\n');
      assert.equal(journal.filter((s) => s.startsWith('envoi ')).length, 1, journal.join(', '));
      assert.ok(journal.includes(journal[0].replace('envoi ', 'collect ')));
      assert.equal(etat.bilan.demandes.length, 1);
      const sortie = etat.bilan.demandes[0].sortie;
      assert.equal(etat.jobs[sortie].st, 'done', JSON.stringify(etat.jobs));
      assert.deepEqual(await medias(), [projet + ':' + sortie]);
      assert.ok(!etat.imagesApproved);
    } finally {
      await app.close();
    }
  });

test('une planche reste au bon film après destruction de la fenêtre, la pause empêche le second envoi', async () => {
  const { app, page } = await lancer({ STUDIO_OUTILS: fauxOutils(), STUDIO_LIAISON: fauxHote(), STUDIO_DONNEES: profilPret('atelier') });
  try {
    page.setDefaultTimeout(7500);
    await ouvrirImport(page);
    await page.locator('dialog input[type=file]').setInputFiles(join(racine, 'test/fixtures/conforme.md'));
    await page.getByText('Importer ce scénario').click();
    await page.getByRole('button', { name: 'Générer les planches', exact: true }).waitFor();
    const ordre = await page.evaluate(async () => {
      const [projet] = await window.studio.projets.cles('pkgs');
      const t = window.studio.travaux;
      window.retour = [];
      t.ecouter((e) => window.retour.push(e));
      return { projet, revision: await t.revision(projet), action: { etape: 1 } };
    });
    await assert.rejects(
      page.evaluate((o) => window.studio.travaux.lancer({ ...o, revision: 'ancienne' }), ordre),
      /changé/,
    );
    await page.evaluate((o) => window.studio.travaux.lancer(o), ordre);
    try {
      await page.waitForFunction(() => window.retour.some((s) => s.progres?.gpt?.stage.includes('Demande envoyée')));
    } catch (e) {
      console.log(await page.evaluate(() => window.retour));
      throw e;
    }
    await assert.rejects(
      page.evaluate((o) => window.studio.projets.supprimer('pkg:' + o.projet), ordre),
      /production/,
    );
    await page.evaluate((o) => window.studio.travaux.arreter(o.projet, false), ordre);
    const win = await app.browserWindow(page);
    await win.evaluate((b) => b.destroy());
    const retour = app.waitForEvent('window', { timeout: 12000 });
    await app.evaluate(({ app }) => app.emit('second-instance', {}, [], process.cwd(), {}));
    const suite = await retour;
    await suite.getByRole('heading', { name: /^(Nouveau projet|Préparation)$/ }).waitFor();
    await suite.evaluate(
      () =>
        new Promise((ok, non) => {
          const t = window.studio.travaux;
          const limite = setTimeout(() => non(new Error('Production encore active')), 15000);
          const terminer = () => {
            clearTimeout(limite);
            retirer();
            ok();
          };
          const retirer = t.ecouter((s) => {
            if (s.etat === 'termine') terminer();
          });
          void t.liste().then((l) => {
            if (!l.length) terminer();
          });
        }),
    );
    const medias = await suite.evaluate(() => window.studio.projets.cles('media'));
    assert.equal(medias.length, 1);
    assert.ok(medias[0].startsWith(ordre.projet + ':'));
    await assert.rejects(
      suite.evaluate((o) => window.studio.travaux.lancer(o), ordre),
      /changé/,
    );
  } finally {
    await app.close();
  }
});

test('ouvrir un autre film pendant les planches, reprendre le premier sans modifier le second', async () => {
  const signal = join(donnees, 'liberer');
  const { app, page } = await lancer(
    {
      STUDIO_OUTILS: fauxOutils(),
      STUDIO_LIAISON: fauxHote(),
      STUDIO_DONNEES: profilPret('films'),
      STUDIO_RETENIR: signal,
    },
    { reouverture: true },
  );
  try {
    page.setDefaultTimeout(12000);
    const generer = page.getByRole('button', { name: 'Générer les planches', exact: true });
    const lignes = page.locator('nav [data-project]');
    const source = readFileSync(join(racine, 'test/fixtures/conforme.md'), 'utf8');
    for (const titre of ['Le livre perdu', 'La plume bleue']) {
      await ouvrirImport(page);
      await page
        .locator('dialog[open] input[type=file]')
        .setInputFiles({ name: 'film.md', mimeType: 'text/markdown', buffer: Buffer.from(source.replace('La Robe Volée', titre)) });
      await page.getByText('Importer ce scénario').click();
      await generer.waitFor();
    }
    const a = lignes.filter({ hasText: 'La plume bleue' }),
      b = lignes.filter({ hasText: 'Le livre perdu' });
    const cles = () => page.evaluate(() => window.studio.projets.cles('media'));
    const avant = existsSync(join(donnees, 'envois.log'))
      ? readFileSync(join(donnees, 'envois.log'), 'utf8')
          .split('\n')
          .filter((l) => l.startsWith('envoi ')).length
      : 0;
    const natif = process.platform !== 'linux';
    if (natif)
      await app.evaluate(({ Tray, BrowserWindow, Notification }) => {
        const menu = Tray.prototype.setContextMenu;
        const progression = BrowserWindow.prototype.setProgressBar;
        Notification.isSupported = () => false;
        globalThis.barres = [];
        Tray.prototype.setContextMenu = function (m) {
          globalThis.dernierMenu = m;
          return menu.call(this, m);
        };
        BrowserWindow.prototype.setProgressBar = function (n, ...args) {
          globalThis.barres.push(n);
          return progression.call(this, n, ...args);
        };
      });
    const erreurs = [];
    page.on('pageerror', (e) => erreurs.push(e.message));
    await generer.click();
    await page.getByRole('button', { name: 'Confirmer les 2 générations' }).click();
    await page.getByRole('button', { name: 'Détails', exact: true }).click();
    await page
      .locator('[role=status]')
      .getByText(/Demande envoyée/)
      .first()
      .waitFor();
    await ouvrirProjets(page);
    assert.match(await a.innerText(), /En production/);
    await b.click();
    await generer.waitFor();
    if (natif) {
      await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close());
      assert.equal(await app.evaluate(() => globalThis.barres.some((n) => n > 1)), true);
      await app.evaluate(() => globalThis.dernierMenu.getMenuItemById('ouvrir-production').click());
      assert.equal(await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isVisible()), true);
    } else {
      await ouvrirProjets(page);
      await a.click();
    }
    const arreter = page.getByRole('button', { name: 'Arrêter…' });
    await arreter.waitFor();
    if (process.env.STUDIO_CAPTURES) await page.screenshot({ path: process.env.STUDIO_CAPTURES + '-production.png' });
    if (natif) {
      await app.evaluate(() => globalThis.dernierMenu.getMenuItemById('pause').click());
      await page.getByText('Arrêt après cette tâche…', { exact: true }).waitFor();
    } else {
      await arreter.click();
      await page.getByRole('menuitem', { name: /^Arrêter après cette tâche/ }).click();
    }
    await ouvrirProjets(page);
    await b.click();
    await generer.waitFor();
    writeFileSync(signal, 'ok');
    await ouvrirProjets(page);
    await a.filter({ hasText: /Pause demandée|En production/ }).waitFor({ state: 'hidden' });
    const debut = await cles();
    assert.equal(debut.length, 1);
    const projet = debut[0].split(':')[0];
    const film = await page.evaluate((p) => window.studio.projets.lire('pkgs', p), projet);
    assert.match(film, /La plume bleue/);
    await ouvrirProjets(page);
    await a.click();
    await page
      .getByRole('heading', { name: /La plume bleue/ })
      .first()
      .waitFor();
    await generer.click();
    await page.getByRole('button', { name: 'Passer aux images', exact: true }).waitFor();
    const fin = await cles();
    assert.ok(fin.length > 1 && fin.every((k) => k.startsWith(projet + ':')));
    const journal = readFileSync(join(donnees, 'envois.log'), 'utf8').trim().split('\n');
    assert.equal(journal.filter((l) => l.startsWith('envoi ')).length, fin.length + avant);
    const originaux = readdirSync(join(donnees, 'films', 'originaux')).filter((nom) => /^[a-f0-9]{64}$/.test(nom));
    assert.equal(originaux.length, 1, 'Deux planches identiques ne s’enregistrent qu’une fois');
    assert.deepEqual(erreurs, []);
    if (natif) assert.equal(await app.evaluate(() => globalThis.barres.at(-1)), -1);
  } finally {
    await app.close();
  }
});

test('le choix de deux images et de Claude vaut pour un seul lot et conserve la validation manuelle', async () => {
  const signal = join(donnees, 'liberer-duo');
  const { app, page } = await lancer({
    STUDIO_OUTILS: fauxOutils(),
    STUDIO_LIAISON: fauxHote(),
    STUDIO_DONNEES: profilPret('duo', 'wan'),
    STUDIO_RETENIR: signal,
  });
  try {
    page.setDefaultTimeout(12000);
    await ouvrirImport(page);
    await page.locator('dialog input[type=file]').setInputFiles(join(racine, 'test/fixtures/conforme.md'));
    await page.getByText('Importer ce scénario').click();
    const bouton = (name) => page.getByRole('button', { name, exact: true });
    const claude = page.getByRole('switch', { name: 'Écrire les consignes vidéo avec Claude pendant les images' });
    const duo = page.getByRole('switch', { name: 'Générer deux images à la fois' });
    await bouton('Générer les planches').click();
    await duo.click();
    assert.equal(await claude.count(), 0);
    await bouton('Annuler').click();
    await bouton('Générer les planches').click();
    assert.equal(await duo.getAttribute('aria-checked'), 'false');
    await duo.click();
    if (process.env.STUDIO_CAPTURES) await page.screenshot({ path: process.env.STUDIO_CAPTURES + '-duo.png' });
    await bouton('Confirmer les 2 générations').click();
    const file = page.getByRole('region', { name: 'Détail de la file de production' });
    await bouton('Détails').click();
    await file
      .getByText(/Demande envoyée à ChatGPT/)
      .nth(1)
      .waitFor();
    if (process.env.STUDIO_CAPTURES) await page.screenshot({ path: process.env.STUDIO_CAPTURES + '-suivi.png' });
    assert.ok(existsSync(signal + '.deuxieme'), 'le deuxième hôte doit recontrôler le quota en sachant que le premier travaille encore');
    await bouton('Arrêter…').click();
    await page.getByRole('menuitem', { name: /^Arrêter après ces images/ }).click();
    await page.getByText('Arrêt après ces images…', { exact: true }).waitFor();
    writeFileSync(signal, 'ok');
    // Les planches reçues restent à l’écran : le créateur ouvre lui-même l’étape suivante.
    await bouton('Passer aux images').click();
    await bouton('Générer 3 images').click();
    assert.equal(await duo.getAttribute('aria-checked'), 'false');
    assert.equal(await page.evaluate(async () => (await window.studio.projets.cles('media')).length), 2);
    await duo.click();
    assert.equal(await claude.getAttribute('aria-checked'), 'false');
    await claude.click();
    await bouton('Annuler').click();
    await bouton('Générer 3 images').click();
    await duo.click();
    assert.equal(await claude.getAttribute('aria-checked'), 'false');
    await claude.click();
    if (process.env.STUDIO_CAPTURES) await page.screenshot({ path: process.env.STUDIO_CAPTURES + '-accord.png', animations: 'disabled' });
    rmSync(signal);
    writeFileSync(signal + '.scenes', 'ok');
    await bouton('Confirmer les 3 générations').click();
    // La ligne de la file dit tout ce qui tourne, sans ouvrir les détails.
    await page
      .getByRole('region', { name: 'Avancement' })
      .getByText(/Claude écrit la consigne vidéo de la scène 1/)
      .waitFor();
    await page.getByRole('button', { name: /^Détails/ }).click();
    await file
      .getByText(/Demande envoyée à ChatGPT/)
      .nth(1)
      .waitFor();
    if (process.env.STUDIO_CAPTURES) await page.screenshot({ path: process.env.STUDIO_CAPTURES + '-claude.png' });
    writeFileSync(signal, 'ok');
    // La miniature attend son propre clic.
    await bouton('Passer à la miniature').waitFor();
    const etat = await page.evaluate(async () => {
      const [id] = await window.studio.projets.cles('pkgs');
      return JSON.parse(await window.studio.projets.lire('state', id));
    });
    assert.match(etat.magi[1].texte, /Ma robe/);
    assert.ok(!etat.imagesApproved);
    assert.equal(etat.bilan.demandes.length, 5);
  } finally {
    await app.close();
  }
});
