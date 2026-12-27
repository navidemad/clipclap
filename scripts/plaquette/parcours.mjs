import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { filmLong } from '../../test/fixtures/film-long.mjs';

const fixture = (nom) => readFileSync(`test/fixtures/${nom}.md`, 'utf8');

export async function parcours(page, photo) {
  const bouton = (name) => page.getByRole('button', { name, exact: typeof name === 'string' });
  const clic = (name) => bouton(name).click();
  const fermer = async (trigger) => {
    const modal = page.locator('dialog[open]');
    const close = modal.getByRole('button', { name: /^Fermer/ });
    await close.focus();
    for (const key of ['Shift+Tab', 'Tab']) {
      await page.keyboard.press(key);
      assert.ok(await modal.evaluate((el) => el.contains(document.activeElement)), await modal.innerText());
    }
    await page.keyboard.press('Escape');
    await modal.waitFor({ state: 'hidden' });
    if (trigger) assert.ok(await bouton(trigger).evaluate((el) => document.activeElement === el), String(trigger));
  };
  async function dialogue(action, id, titre, composant) {
    await clic(action);
    // Attendre l’affiche décodée avant la capture.
    if (composant === 'ThumbnailEditor') {
      const preview = page.locator('dialog[open] img').first();
      await preview.waitFor();
      await preview.evaluate((image) => image.decode());
    }
    await photo(id, titre, composant, 'dialog[open]');
    await fermer(action);
  }
  const accueil = () => page.goto('http://127.0.0.1/studio.html');
  await page.goto('http://127.0.0.1/studio.html?premier');
  await photo('S05', 'Préparation du premier lancement', 'Preparation', '#tPreparation');
  await accueil();
  await photo('S01', 'Nouveau projet', 'CreateView', '#tHero');
  await clic('Partir d’une transcription');
  await page.locator('#cTr').fill('Tu as vraiment joué tout ça ? Mais… tes mains ne touchent plus le piano !');
  await photo('S02', 'Transcription manuelle', 'create/Transcript', '#cTr');
  await clic('Continuer');
  await page.locator('[aria-label="Styles de personnages"] button').first().click();
  await photo('S03', 'Choix du personnage', 'CharacterLibrary', '[aria-label="Personnage choisi"]', 'section');
  await dialogue('Voir le détail', 'S04', 'Planche de référence', 'CharacterLibrary');
  await dialogue('Décrire mon personnage', 'A01', 'Description libre', 'create/DecrirePersonnage');

  await page.evaluate(async (concepts) => {
    const video = await studioDemo.video();
    const frames = await Promise.all(
      Array.from({ length: 6 }, async (_, i) => {
        const fichier = await studioDemo.image(String(i + 1));
        const data = await new Promise((resolve) => {
          const r = new FileReader();
          r.onload = () => resolve(r.result);
          r.readAsDataURL(fichier);
        });
        return { t: Math.round((i * 10) / 3) / 10, data };
      }),
    );
    const base = { at: Date.now(), transcript: 'Bravo ! Mais comment le piano joue-t-il encore tout seul ?', frames, duration: 2 };
    const projet = (id, desc, reponse) => [
      [
        'state',
        `draft:${id}`,
        {
          ...base,
          id,
          desc,
          phase: id,
          turns: reponse
            ? [
                { who: 'me', text: 'Adapte cette histoire.' },
                { who: 'chatgpt', text: reponse },
              ]
            : [],
        },
      ],
      ['media', `draft:${id}:video`, video],
    ];
    return window.enregistrer([
      ...projet('source', 'Le concert'),
      ...projet('concepts', 'Trois idées', concepts),
      ...projet(
        'chat',
        'Le piano fantôme',
        '## Le piano fantôme\nUne pêche donne son premier concert. Un citron lui offre des fleurs. Elle lève les mains pour les prendre… et la musique continue.',
      ),
    ]);
  }, fixture('concepts'));
  await accueil();
  await clic('Projets');
  await clic(/^Le concert/);
  await photo('A02', 'Vidéo et images clés', 'create/EtapeSource', 'main video');
  await clic('Continuer');
  await clic('Continuer');
  await clic('Continuer');
  await photo('A05', 'Durée et ton', 'create/DureeTon', '#tDuree');
  await clic('Projets');
  await clic(/^Trois idées/);
  await photo('A03', 'Choix du concept', 'create/Proposal', '#turns');
  await clic('Projets');
  await clic(/^Le piano fantôme/);
  await photo('A04', 'Échange avec l’IA', 'create/Proposal', page.getByText(/^La proposition de/));

  await clic('Nouveau projet');
  await clic('Importer un film ou un scénario IA');
  await photo('I01', 'Import du texte', 'ImportDialog', '#importText');
  await page.locator('#importText').fill('La robe volée');
  await clic('Analyser le texte');
  await photo('I02', 'Texte refusé', 'ImportDialog', '#importErr');
  await page.locator('#importText').fill(fixture('conforme'));
  await clic('Analyser le texte');
  await photo('I03', 'Vérification du scénario', 'ImportDialog', '[aria-label="Aperçu du scénario"]');
  await clic('Importer ce scénario');
  await photo('I04', 'Début de production', 'ProduceView', '#tChars');

  const film = await page.evaluate(() => studioDemo.seedProduction({ importer: false }));
  // P01 montre le véritable état à l’arrivée. P02 cadre le détail des autres causes.
  const panneau = page.locator('details[aria-label="À régler"][open]');
  await panneau.waitFor();
  await page.getByRole('region', { name: 'À vérifier' }).getByText('1 point à voir', { exact: true }).waitFor();
  assert.match(await page.locator('#tFilm + span').innerText(), /Durée prévue : 22 s · Estimée : 18 s/);
  await photo(
    'P01',
    'Vidéo à récupérer',
    'produce/ProduceStatus',
    page.getByRole('region', { name: 'Avancement' }).getByRole('button', { name: /^Récupérer la vidéo/ }),
  );
  await photo('P02', 'Blocages et reprises', 'produce/ProblemList', panneau, 'section');
  await dialogue('Abandonner la demande de vidéo', 'P10', 'Confirmation d’abandon', 'DiscardDialog');
  // Ouverte d’office sur un blocage : ses étapes récentes et le coût suivent les remèdes.
  await page.getByRole('region', { name: 'Coût du film' }).scrollIntoViewIfNeeded();
  await photo('P03', 'Étapes récentes et coût', 'produce/FileProduction', '[aria-label="Coût du film"]');
  await clic(/terminée 1 Source/);
  await photo('P04', 'Origine du film', 'produce/SourceFilm', '#tFiche');
  await clic('Reprendre la production');
  await clic(/terminée 2 Histoire/);
  await photo('P05', 'Histoire du film', 'produce/HistoireFilm', '#tHistoire');
  await clic('Reprendre la production');
  await dialogue(/^Agrandir : Image de départ/, 'P06', 'Image en grand', 'Viewer');
  // La miniature a son onglet dans Visuels, ouvert dès les planches.
  await page.getByRole('navigation', { name: 'Onglets : Visuels' }).getByRole('button', { name: 'Miniature', exact: true }).click();
  await photo('P14', 'Onglet Miniature', 'produce/OngletMiniature', '#job-mini');
  await dialogue('Régler la miniature', 'P07', 'Édition de la miniature', 'ThumbnailEditor');

  await page.evaluate(
    (id) =>
      window.enregistrer([
        [
          'state',
          id,
          {
            clipSeconds: { 'video:1': 2 },
            jobs: {
              'vid:2': {
                st: 'err',
                request: { id: 'demo' },
                pendingResult: true,
                collectionFailed: true,
                lastCollection: Date.now() - 60000,
                err: 'Vidéo introuvable pour le moment.',
              },
            },
          },
        ],
      ]),
    film,
  );
  await accueil();
  await clic('Projets');
  await clic(/^La Robe Volée/);
  await photo('P09', 'Copie introuvable', 'produce/ProduceStatus', bouton('Ajouter le fichier à la main'));
  await page.getByText('Refaire cette vidéo · 1 génération de plus', { exact: true }).click();
  await photo('P12', 'Conditions pour refaire la vidéo', 'produce/ProduceStatus', bouton('Voir l’image à ajouter'));

  // Toutes les images reçues, pas encore validées : la galerie s’ouvre d’office.
  await page.evaluate(
    async (id) =>
      window.enregistrer([
        ['media', `${id}:scene:3`, await studioDemo.image('Scène 3')],
        ['media', `${id}:mini`, await studioDemo.image('La robe|volée')],
        ['state', id, { jobs: {}, clipSeconds: { 'video:1': 2 } }],
      ]),
    film,
  );
  await accueil();
  await clic('Projets');
  await clic(/^La Robe Volée/);
  await photo('P13', 'Galerie de validation', 'ImageGallery', page.getByRole('group', { name: 'Images du film' }));

  await page.evaluate(async (id) => {
    const autre = `take:${crypto.randomUUID()}:scene:1`;
    const prise = `take:${crypto.randomUUID()}:scene:1`;
    const video = await studioDemo.video('#357260', '#102039');
    return window.enregistrer([
      ['media', `${id}:${autre}`, await studioDemo.image('Seconde prise', '#357260', '#102039')],
      ['media', `${id}:${prise}`, await studioDemo.image('Première prise', '#dda450', '#643102')],
      ['media', `${id}:scene:3`, await studioDemo.image('Scène 3')],
      ['media', `${id}:video:2`, video],
      ['media', `${id}:video:3`, video],
      ['media', `${id}:mini`, await studioDemo.image('La robe|volée')],
      ['state', id, { jobs: {}, takes: [autre, prise], imagesApproved: true, clipSeconds: { 'video:1': 2, 'video:2': 2, 'video:3': 2 } }],
    ]);
  }, film);
  await accueil();
  await clic('Projets');
  await clic(/^La Robe Volée/);
  // Les trois clips muets déclenchent chacun une alerte. Attendre le bilan final avant le PNG et l’arbre.
  await page.getByText('3 points à voir', { exact: true }).waitFor();
  assert.match(await page.locator('[aria-label="Séquence du film"]').innerText(), /Durée prévue : 22 s · Reçue : 6 s/);
  await photo('M01', 'Montage du film', 'MontageView', page.locator('li[aria-current=step]').filter({ hasText: 'Montage' }));
  assert.equal(await bouton('Demander à l’IA de vérifier').count(), 1);
  assert.equal(await page.locator('#tChars,[role=progressbar]').count(), 0);
  for (const action of [bouton('Lire le film'), page.locator('#nextStep')]) {
    const rect = await action.boundingBox();
    assert.ok(rect.y >= 0 && rect.y + rect.height <= page.viewportSize().height);
  }
  await clic('Passer à l’export');
  await photo('M07', 'Bilan avant le rendu', 'FilmSummary', '[aria-label="Export du film"]');
  await clic('Retour au montage');
  await clic(/terminée 3 Visuels/);
  await photo('P15', 'Page Visuels', 'produce/VisuelsFilm', '[aria-label="Visuel choisi"]');
  await clic(/terminée 4 Animation/);
  await dialogue(/^Refaire · Vidéo/, 'M06', 'Confirmation de génération', 'GenerationDialog');
  const menu = bouton('Plus d’actions · Image de départ, scène 1');
  await menu.click();
  await page.getByRole('menuitem', { name: /^Voir les prises/ }).click();
  const strip = page.getByRole('group', { name: 'Prises écartées' });
  await strip.locator('img').nth(1).waitFor();
  await photo('P08', 'Historique des prises', 'TakeHistory', '[aria-labelledby="takesTitle"]');
  const previous = strip.getByRole('button', { name: 'Prise 1' });
  await previous.focus();
  await page.keyboard.press('Enter');
  assert.equal(await previous.getAttribute('aria-pressed'), 'true');
  await bouton('Supprimer la prise affichée').press('Enter');
  await bouton('Annuler').waitFor();
  assert.ok(await bouton('Annuler').evaluate((el) => document.activeElement === el));
  await page.keyboard.press('Space');
  await bouton('Supprimer la prise affichée').waitFor();
  assert.equal(await strip.getByRole('button').count(), 2);
  await clic('Retour à la scène');
  assert.ok(await menu.evaluate((el) => document.activeElement === el));
  await menu.click();
  await page.getByRole('menuitem', { name: 'Comparer une variante' }).click();
  await page
    .getByRole('region', { name: 'Comparer une variante · image de départ' })
    .locator('input[type=file]')
    .evaluate(async (input) => {
      const data = new DataTransfer();
      data.items.add(await studioDemo.image('Variante', '#259984', '#213343'));
      input.files = data.files;
      input.dispatchEvent(new Event('change', { bubbles: true }));
    });
  await photo('Q01', 'Comparaison des images', 'CompareImages', bouton('Utiliser la variante'));
  await clic('Garder l’image actuelle');
  assert.ok(await menu.evaluate((el) => document.activeElement === el));
  await clic('Retour au montage');
  await page.getByRole('region', { name: 'À vérifier' }).getByText('Régler moi-même', { exact: true }).click();
  await clic(/^Contrôle qualité/);
  for (const [id, onglet] of [
    ['Q02', 'Scènes'],
    ['Q03', 'Raccords'],
    ['Q04', 'Dialogues'],
  ]) {
    await clic(onglet);
    await photo(id, `Contrôle · ${onglet}`, 'QualityReview', page.locator('dialog[open] [aria-pressed=true]').filter({ hasText: onglet }));
  }
  await fermer(/^Contrôle qualité/);
  await page.locator('#detail summary').filter({ hasText: 'Sous-titres' }).click();
  await photo('M02', 'Calage des sous-titres', 'SubtitleEditor', '#detail details[open]', 'section');
  await clic('Modifier les sous-titres et la coupe');
  await photo('M03', 'Style des sous-titres et coupe', 'MixEditor', 'section[aria-label="Sous-titres et coupe"]');
  await clic('Annuler');
  assert.ok(await bouton('Modifier les sous-titres et la coupe').evaluate((el) => document.activeElement === el));
  await clic('Aperçu TikTok');
  // Le titre apparaît avant la première image. Attendre le fond rose de la vidéo de démonstration.
  await page.waitForFunction(() => {
    const video = document.querySelector('dialog[open] video');
    if (!video || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) return false;
    const ctx = new OffscreenCanvas(1, 1).getContext('2d');
    ctx.drawImage(video, 0, 0, 1, 1, 0, 0, 1, 1);
    const [red, green] = ctx.getImageData(0, 0, 1, 1).data;
    return red > green;
  });
  await bouton(/^0:04 Scène 3/).waitFor();
  await photo('M04', 'Lecture sur TikTok', 'TikTokPreview', '#tTik');
  await clic('La miniature');
  await photo('M05', 'Grille du profil', 'TikTokPreview', '[aria-label="Grille du profil"]');
  await fermer('Aperçu TikTok');
  const actions = /^Plus d’actions · La Robe/;
  await clic('Projets');
  await clic(actions);
  await photo('F01', 'Actions du projet', 'ProjectCard', 'nav[aria-label=Projets] :popover-open');
  await page.keyboard.press('Escape');
  await dialogue(/^Renommer La Robe/, 'F02', 'Renommer le projet', 'ProjectEdit');
  await clic(actions);
  await page.getByRole('menuitem', { name: 'Supprimer' }).click();
  await photo('F03', 'Confirmation de suppression', 'ProjectEdit', 'dialog[open]');
  await fermer();
  await clic('Réglages');
  await clic('Vidéos');
  await photo('R02', 'Vidéos', 'SettingsMedia', '#tRun');
  await clic('Écriture');
  await photo('R01', 'Écriture', 'SettingsWriting', '#tWriters');
  await clic('Niveau d’écriture');
  await photo('R05', 'Niveau d’écriture', 'SettingsLevel', '#tLevel');
  await page.locator('summary').filter({ hasText: 'Choisir moi-même les modèles' }).click();
  await photo('R03', 'Choix des modèles', 'ModelChoices', page.getByText('Liste des modèles indisponible', { exact: true }));
  await clic('Dossier des films');
  await photo('R06', 'Dossier des films', 'SettingsFiles', '#tOut');
  await clic('Sauvegarde');
  await bouton('Vérifier ou restaurer une sauvegarde').focus();
  await page
    .locator('input[accept=".clipclap,.studio-local,.studio"]')
    .setInputFiles({ name: 'exemple.clipclap', mimeType: 'application/octet-stream', buffer: Buffer.from('incomplet') });
  await photo('R04', 'Sauvegarde illisible', 'StudioTransfer', 'dialog[open] [role=alert]');
  await fermer('Vérifier ou restaurer une sauvegarde');
  await clic('Debug');
  await photo('D01', 'Rapport et journal', 'HelpView', '#tLog');
  await clic('Comptes');
  await page.evaluate(() => window.etatOutils({ etat: 'installation', progression: 57 }));
  await photo('D02', 'Installation des outils', 'SettingsAccounts', page.getByText(/installation des outils IA et de montage à 57/i));
  await clic('Debug');
  await clic(/^Erreurs /);
  await photo('D03', 'Erreurs du journal', 'TroubleshootingLog', '#tLog', 'section');
  await clic('Nouveau projet');
  await clic('Importer un film ou un scénario IA');
  await page.locator('#importText').fill(filmLong(fixture('conforme')));
  await clic('Analyser le texte');
  await clic('Importer ce scénario');
  await clic('Voir tout le film');
  await page.locator('[aria-label="Scènes"] button').nth(11).waitFor();
  await page.evaluate(async () => {
    const id = await new Promise((resolve, reject) => {
      const req = indexedDB.open('studio-local');
      req.onerror = () => reject(req.error);
      req.onsuccess = () => {
        const db = req.result;
        const all = db.transaction('pkgs').objectStore('pkgs').getAll();
        all.onsuccess = () => resolve(all.result.find((f) => f.scenes.length === 12)?.id);
        all.onerror = () => reject(all.error);
        db.close();
      };
    });
    if (!id) throw new Error('Film de douze scènes absent');
    await window.enregistrer([
      ['media', id + ':char:MAELLE', await studioDemo.image('Maëlle')],
      ['media', id + ':char:INES', await studioDemo.image('Inès')],
      ['state', id, { jobs: { 'img:9': { st: 'err', err: 'Image non reçue. Réessaie cette scène.' } } }],
    ]);
  });
  await accueil();
  await clic('Projets');
  await clic(/^La Robe Volée en douze scènes/);
  await clic('Voir la scène · Image de départ, scène 9');
  await photo('P11', 'Film long · Scène 9 sur 12', 'FilmStrip', page.locator('#tScene').filter({ hasText: 'Scène 9' }));
  await page.goto('http://127.0.0.1/kit.html');
  await page.getByRole('navigation', { name: 'Sommaire du Kit' }).waitFor();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.getByRole('region', { name: 'Le film', exact: true }).getByRole('button', { name: 'Suivante →' }).waitFor();
  await photo('D04', 'Kit de composants', 'Kit', '#kColors');
}
