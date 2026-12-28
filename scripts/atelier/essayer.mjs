// Essaie la page assemblée avec une base simulée, et dessine les repères sur une planche de contrôle.
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, sep } from 'node:path';
import { chromium } from 'playwright';

const types = { '.html': 'text/html; charset=utf-8', '.jpeg': 'image/jpeg' };

async function servir(dossier) {
  const serveur = createServer((requete, reponse) => {
    const chemin = normalize(join(dossier, decodeURIComponent(new URL(requete.url, 'http://x').pathname)));
    try {
      if (!chemin.startsWith(dossier + sep)) throw new Error('hors du dossier');
      const contenu = readFileSync(chemin);
      reponse.setHeader('content-type', types[extname(chemin)] ?? 'application/octet-stream');
      reponse.end(contenu);
    } catch {
      reponse.statusCode = 404;
      reponse.end();
    }
  });
  await new Promise((ok) => serveur.listen(0, '127.0.0.1', ok));
  return { adresse: `http://127.0.0.1:${serveur.address().port}`, fermer: () => serveur.close() };
}

/** Une base en mémoire avec l’interface que la page utilise dans l’artifact. */
const fausseBase = () => {
  const collections = { remarques: new Map(), zones: new Map() };
  const ecoutes = { remarques: [], zones: [] };
  const etat = (nom) => ({ metadata: { fromCache: false }, docs: [...collections[nom]].map(([id, d]) => ({ id, data: () => d })) });
  window.ecrits = [];
  window.claude = {
    use: async () => ({
      collection: (nom) => ({
        onSnapshot: (f) => {
          ecoutes[nom].push(f);
          setTimeout(() => f(etat(nom)), 20);
        },
      }),
      doc: (cle) => ({
        set: async (donnees) => {
          const [nom, id] = cle.split('/');
          window.ecrits.push(cle);
          collections[nom].set(id, donnees);
          for (const f of ecoutes[nom]) f(etat(nom));
        },
      }),
    }),
  };
};

export async function essayer({ dossier, planche }) {
  const site = await servir(dossier);
  const navigateur = await chromium.launch();
  const erreurs = [];
  try {
    const page = await navigateur.newPage({ viewport: { width: 1800, height: 1000 } });
    // Les polices viennent du réseau dans l’artifact : l’essai s’en passe.
    await page.route(/fonts\.googleapis\.com/, (r) => r.fulfill({ contentType: 'text/css', body: '' }));
    await page.addInitScript(fausseBase);
    page.on('pageerror', (e) => erreurs.push(e.message));
    await page.goto(`${site.adresse}/index.html`);
    const { tour, vues, guides } = JSON.parse(await page.locator('#donnees').textContent());
    // Les captures du tour précédent restent servies par l’artifact, sans copie ici.
    page.on('response', (r) => {
      const { pathname } = new URL(r.url());
      if (r.status() >= 400 && !pathname.startsWith(`/img${tour - 1}/`) && pathname !== '/favicon.ico')
        erreurs.push(`Fichier absent : ${pathname}`);
    });
    await page.locator('#avance').filter({ hasText: 'passé' }).waitFor();
    for (const { id } of vues) {
      await page.evaluate((i) => {
        location.hash = i;
      }, id);
      await page
        .locator('#titre')
        .filter({ hasText: `${id} ·` })
        .waitFor();
      await page.locator('#image').evaluate((img) => img.decode().catch(() => {}));
      const vus = await page.locator('.zone.guide').count();
      if (vus !== guides[id].length) erreurs.push(`${id} : ${vus} repères affichés sur ${guides[id].length}`);
      for (const bouton of await page.locator('#precedent button').all()) {
        await bouton.click();
        await bouton.click();
      }
    }
    // Une réponse doit arriver dans la base sous le préfixe du tour, sinon le tour suivant ne la retrouve pas.
    const avecRepere = vues.find(({ id }) => guides[id].length);
    if (avecRepere) {
      await page.evaluate((i) => {
        location.hash = i;
      }, avecRepere.id);
      await page.getByRole('button', { name: 'Répondre au repère A', exact: true }).click();
      await page.keyboard.type('Essai');
      await page.waitForFunction((cle) => window.ecrits.includes(cle), `remarques/v${tour}-${avecRepere.id}`, { timeout: 5000 });
    }
    await page.setViewportSize({ width: 420, height: 860 });
    if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth))
      erreurs.push('La page déborde en largeur sur téléphone');

    const controle = await navigateur.newPage({ viewport: { width: 1860, height: 1000 } });
    await controle.goto(`${site.adresse}/index.html`);
    await controle.evaluate(
      ({ vues, guides, tour }) => {
        const cadre = (z, v) =>
          `position:absolute;left:${(z.x / v.w) * 100}%;top:${(z.y / v.h) * 100}%;width:${(z.l / v.w) * 100}%;height:${(z.h / v.h) * 100}%;outline:3px solid #FFB547`;
        document.body.style.cssText = 'display:grid;grid-template:none/repeat(3,1fr);gap:12px;padding:12px;height:auto;align-items:start';
        document.body.innerHTML = vues
          .map(
            (v) =>
              `<div><b>${v.id}</b><div style="position:relative"><img src="img${tour}/${v.id}.jpeg" style="display:block;width:100%">${guides[v.id].map((z) => `<i style="${cadre(z, v)}"></i>`).join('')}</div></div>`,
          )
          .join('');
      },
      { vues, guides, tour },
    );
    await controle.locator('img').evaluateAll((l) => Promise.all(l.map((i) => i.decode())));
    await controle.screenshot({ path: planche, type: 'jpeg', quality: 70, fullPage: true });
    return { erreurs, vues: vues.length };
  } finally {
    await navigateur.close();
    site.fermer();
  }
}
