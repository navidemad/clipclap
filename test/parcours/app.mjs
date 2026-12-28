import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { copyFile, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { basename, resolve } from 'node:path';
import test from 'node:test';
import { lancerElectron } from '../electron/lancement.mjs';

async function diagnostics(context, messages) {
  await mkdir('test-results', { recursive: true });
  const dir = await mkdtemp('test-results/parcours-');
  console.error(`Diagnostics Electron dans ${dir}`);
  for (const [index, page] of context.pages().entries()) {
    if (page.url() === 'about:blank') continue;
    messages.push(page.url());
    const dialogs = await page
      .locator('dialog[open], [role=alert]')
      .allInnerTexts()
      .catch(() => []);
    messages.push(...dialogs);
    await page.screenshot({ path: `${dir}/page-${index}.png`, timeout: 3000 }).catch(console.error);
  }
  await writeFile(`${dir}/diagnostic.txt`, messages.join('\n'));
  await context.tracing.stop({ path: `${dir}/trace.zip` });
}

// Chaque test lance son propre Electron, avec un profil à lui : la CI les répartit en parties lancées en parallèle.
// STUDIO_PARTIE=2/3 garde un test sur trois, à partir du deuxième ; sans elle, tous les tests tournent.
const [partie, parties] = (process.env.STUDIO_PARTIE ?? '1/1').split('/').map(Number);
if (!(parties >= 1 && partie >= 1 && partie <= parties)) throw new Error(`STUDIO_PARTIE invalide : ${process.env.STUDIO_PARTIE}`);
let rang = 0;

const electron = createRequire(resolve('desktop/package.json'))('electron');

/** Un nouveau film attend des comptes reliés. Les donner pour vérifiés évite de joindre un service. */
export const comptes = { verifies: ['gpt', 'grok', 'claude', 'wan'] };

/** `video` : chemins de vrais FFmpeg et ffprobe, copiés parmi les outils inactifs. */
export async function lancer(dir, lot, video = {}) {
  const downloads = resolve(dir, 'sortie');
  const outils = resolve(dir, 'outils');
  await mkdir(downloads, { recursive: true });
  await mkdir(outils, { recursive: true });
  // Aucun téléchargement d'outils, ni accès aux installations des agents de la machine.
  const chemins = { claude: 'inactif', codex: 'inactif', grok: 'inactif', ffmpeg: 'inactif', ffprobe: 'inactif' };
  await writeFile(resolve(outils, 'inactif'), '');
  for (const [outil, source] of Object.entries(video)) {
    chemins[outil] = basename(source);
    const copie = resolve(outils, chemins[outil]);
    await copyFile(source, copie);
    // Sous Windows, le lanceur de Chocolatey ne marche pas hors de son dossier. L’app garderait alors le son sans l’égaliser, sans rien dire.
    execFileSync(copie, ['-version'], { stdio: 'pipe' });
  }
  await writeFile(resolve(outils, 'outils.json'), JSON.stringify({ format: 1, empreinte: 'local', cible: 'local', chemins }));
  // Un profil déjà écrit par le test reste intact.
  await mkdir(resolve(dir, 'profil'), { recursive: true });
  await writeFile(resolve(dir, 'profil', 'reglages.json'), JSON.stringify({ comptes }), { flag: 'wx' }).catch((e) => {
    if (e.code !== 'EEXIST') throw e;
  });
  const app = await lancerElectron({
    executablePath: electron,
    args: [
      resolve('desktop'),
      '--host-resolver-rules=MAP * ~NOTFOUND',
      '--no-proxy-server',
      ...(process.platform === 'linux' ? ['--no-sandbox'] : []),
    ],
    env: {
      STUDIO_DONNEES: resolve(dir, 'profil'),
      STUDIO_CONTENU: resolve('.output/studio'),
      STUDIO_TELECHARGEMENTS: downloads,
      STUDIO_OUTILS: lot ?? outils,
      STUDIO_LIAISON: resolve(dir, 'absent'),
    },
  });
  return { app, downloads };
}

// Écrit des données enregistrées par une ancienne version, avec le vrai pont et le vrai moteur.
export const installerSeed = (page) =>
  page.evaluate(() => {
    window.seed = async (store, key, value) => {
      const p = window.studio.projets;
      let v = JSON.stringify(value);
      if (store === 'media') {
        const data = await value.arrayBuffer();
        const sum = async (v) => crypto.subtle.digest('SHA-256', v);
        const id = new Uint8Array(await sum(await sum(data))).toHex();
        v = {
          id,
          taille: value.size,
          type: value.type,
          ...(value instanceof File && { nom: value.name, modifie: value.lastModified }),
        };
        const cle = await p.ouvrir(v);
        if (cle) {
          await p.bloc(cle, new Uint8Array(data));
          await p.terminer(cle, false);
        }
      }
      await p.valider([[store, key, v]], 'save', []);
    };
  });

export function testStudio(name, run, reglages = {}) {
  if (rang++ % parties !== partie - 1) return;
  test(name, { timeout: 60_000 }, async (t) => {
    const dir = await mkdtemp(resolve(tmpdir(), 'studio-parcours-'));
    // Les comptes sont déjà vérifiés : seul le test du premier lancement commence sur la préparation.
    // Sur Mac, Claude écrit par défaut. Fixer ChatGPT pour que les scénarios soient les mêmes sur tous les postes.
    await mkdir(resolve(dir, 'profil'), { recursive: true });
    await writeFile(resolve(dir, 'profil', 'reglages.json'), JSON.stringify({ settings: { writer: 'chatgpt' }, comptes, ...reglages }));
    const { app, downloads } = await lancer(dir);
    t.after(async () => {
      try {
        await app.close();
      } finally {
        await rm(dir, { recursive: true, force: true, maxRetries: 5 });
      }
    });
    const context = app.context();
    const messages = [name];
    context.on('console', (message) => {
      if (message.type() === 'error') messages.push(message.text());
    });
    context.on('weberror', (event) => messages.push(String(event.error())));
    await context.tracing.start({ screenshots: true, snapshots: true });
    try {
      const page = await app.firstWindow();
      // Sur les machines Linux de CI, le premier clic attend parfois plus de 7,5 s
      // que la fenêtre soit stable. La limite globale du parcours reste de 60 s.
      page.setDefaultTimeout(process.env.CI ? 16000 : 7500);
      // Un menu « ⋯ » s’agrandit en s’ouvrant. Sur une machine lente, Playwright le juge trois fois instable, fait défiler
      // la page de force et clique où le menu n’est déjà plus. En mouvement réduit, il s’ouvre à sa place définitive.
      await page.emulateMedia({ reducedMotion: 'reduce' });
      // L’accueil, ou la préparation au premier lancement : elle ne propose aucun import.
      await page.locator('#tHero, #tPreparation').waitFor();
      await installerSeed(page);
      await simulerAgents(app, page);
      await run(page, downloads, app);
      // Une boîte native, comme confirm(), fait apparaître la fenêtre masquée devant la personne qui travaille.
      if (process.env.STUDIO_VISIBLE !== '1') {
        const visibles = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().filter((w) => w.isVisible()).length);
        assert.equal(visibles, 0, 'Le parcours a fait apparaître une fenêtre : utilise repondreConfirmation pour une confirmation native');
      }
    } catch (error) {
      // Une page déjà fermée ne doit pas masquer la cause de l’échec.
      await diagnostics(context, messages).catch(console.error);
      throw error;
    }
  });
}

// Garder les preloads réels et renvoyer les réponses au contexte qui a envoyé la demande,
// même quand le dessin de la miniature se fait dans la vue isolée du moteur.
async function simulerAgents(app, page) {
  const win = await app.browserWindow(page);
  await page.exposeFunction('repondre', (cible, id, message) =>
    app.evaluate(
      ({ webContents }, [cible, id, message]) => {
        webContents.fromId(cible)?.send('studio:liaison', id, { message });
      },
      [cible, id, message],
    ),
  );
  await app.evaluate(
    ({ app, webContents }, idPage) => {
      const principale = webContents.fromId(idPage);
      // La relecture de l’histoire part sans clic. Un parcours qui n’en parle pas ne la compte pas parmi ses demandes.
      const prete = `((_, r) => { r({ part: '{"verdict":"prete","avis":"Tout tient.","points":[]}' }); r({ done: true }); })`;
      // Celle des images aussi, parfois après la mise en place de `simuler` sur une machine lente : elle comptait pour un second envoi.
      // Un parcours qui la joue remplit `window.relireImages`.
      const horsSujet = `((_, r) => r({ error: 'Relecture hors de ce parcours.' }))`;
      function brancher(cible) {
        const ipc = cible.ipc;
        ipc.handle('studio:liaison:ouvrir', () => {});
        ipc.handle('studio:liaison:fermer', () => {});
        ipc.handle('studio:liaison:poster', (_e, id, q) => {
          let agent = 'window.simuler';
          if (q.text?.startsWith('Tu relis une histoire')) agent = `(window.relireHistoire ?? ${prete})`;
          else if (q.text?.startsWith('Tu relis les images')) agent = `(window.relireImages ?? ${horsSujet})`;
          return principale.executeJavaScript(`${agent}(${JSON.stringify(q)}, m=>window.repondre(${cible.id},${JSON.stringify(id)},m))`);
        });
      }
      brancher(principale);
      app.on('web-contents-created', (_e, cible) => brancher(cible));
    },
    await win.evaluate((w) => w.webContents.id),
  );
}
