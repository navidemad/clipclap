// Ordre de la visite. Chaque vue garde sa référence, pour comparer deux visites. Rien ici ne demande un agent IA.

export async function parcourir({ page, faux, montage, photo, ouvert }) {
  const bouton = (name, dans = page) => dans.getByRole('button', { name, exact: typeof name === 'string' }).first();
  const clic = async (name) => {
    ouvert(await bouton(name).evaluate((e) => e.getAttribute('aria-label') || e.textContent));
    await bouton(name).click();
  };
  const dialogue = page.locator('dialog[open]').last();
  const fermer = async () => {
    // Une fenêtre peut en recouvrir une autre.
    for (let n = await page.locator('dialog[open]').count(); n; n--) {
      await page.keyboard.press('Escape');
      await page.waitForFunction((reste) => document.querySelectorAll('dialog[open]').length < reste, n);
    }
  };
  /** Ouvre une fenêtre, la capture et la referme. */
  const fenetre = async (name, id, titre, composant) => {
    await clic(name);
    await dialogue.waitFor();
    await photo(id, titre, composant);
    await fermer();
  };
  /** ClipClap pose le titre un instant après l’image : chaque affiche visible attend le sien. */
  const titreDessine = () =>
    page.waitForFunction(() => {
      const affiches = [...document.querySelectorAll('main span.bg-sunk:has(> img)')].filter((e) => e.checkVisibility());
      return affiches.length > 0 && affiches.every((e) => e.querySelector('img + img')?.complete);
    });
  /** Déplie un volet et cadre dessus. */
  const volet = async (texte, id, titre, composant, dans = page) => {
    const resume = dans.locator('summary').filter({ hasText: texte }).first();
    const details = resume.locator('xpath=..');
    if (!(await details.evaluate((d) => d.open))) await resume.click();
    await photo(id, titre, composant, { cible: details });
  };
  const menu = async (name, id, titre, composant) => {
    await clic(name);
    await page.getByRole('menuitem').first().waitFor();
    await photo(id, titre, composant);
    await page.keyboard.press('Escape');
  };

  // Visuels, avant de valider : c’est là que le film restauré s’ouvre.
  await photo('V01', 'Images à valider', 'ImageGallery');
  await menu('Plus d’actions · Image de départ, scène 1', 'V03', 'Actions d’une image', 'ImageGallery');
  await fenetre('Voir le storyboard', 'V04', 'Storyboard', 'StoryboardDialog');
  await clic(/Planches/);
  await photo('V06', 'Planches des personnages', 'produce/SheetList');
  await menu(/^Plus d’actions · Planche de Tino/, 'V07', 'Actions d’une planche', 'JobActions');
  await fenetre(/^Agrandir : Planche de Tino/, 'V08', 'Planche en grand', 'Viewer');
  await clic(/^Miniature/);
  await photo('V09', 'Studio de la miniature', 'miniatures/StudioFilm');
  await clic('Affiche seule');
  await photo('V10', 'Réglages de la miniature', 'miniatures/ReglagesAffiche');
  await clic('Sans ChatGPT');
  await clic('Scène 1');
  await titreDessine();
  await photo('V13', 'Miniature sans ChatGPT', 'miniatures/OutilTitre');
  await clic('Comparer');
  await titreDessine();
  await photo('V14', 'Styles côte à côte', 'miniatures/Comparer');

  await clic(/1 Source/);
  await photo('S01', 'Origine du film', 'produce/SourceFilm');
  await clic(/2 Histoire/);
  await photo('S02', 'Histoire', 'produce/HistoireFilm');
  await volet('Consignes pour l’IA', 'S04', 'Consignes d’une scène', 'produce/HistoireFilm');
  await clic(/^Tino/);
  await photo('S03', 'Voix d’un personnage', 'produce/HistoireFilm', { cible: page.getByRole('article', { name: 'Personnage choisi' }) });
  await photo('S05', 'Répliques d’un personnage', 'produce/HistoireFilm');
  await clic(/^Tout le monde/);
  await clic('Corriger les répliques · Scène 1');
  await photo('S06', 'Corriger les répliques', 'DialogueEditor', { cible: page.getByLabel('Réplique 1') });
  await clic(/^Reprendre/);

  await clic(/^Valider ces/);
  await bouton('Générer les 9 vidéos').waitFor();
  await photo('A01', 'Vidéos à générer', 'ProduceView');
  await volet('Essayer une seule scène d’abord', 'A02', 'Scènes à tester d’abord', 'produce/Lot');
  await volet('Prompt Higgsfield', 'A03', 'Prompt Happy Wan', 'produce/PromptMagi');
  await clic('Corriger la consigne');
  await photo('A06', 'Corriger une consigne', 'Correction');
  await page.keyboard.press('Escape');
  await fenetre('Générer les 9 vidéos', 'A07', 'Confirmer le prix du lot', 'ConfirmationMagi');

  // Une scène en préparation, puis un refus de contenu, puis le reste du film.
  const payer = async (name) => {
    await clic(name);
    await clic(/^Payer/);
  };
  faux.etapes = ['in_progress'];
  await payer('Générer les 9 vidéos');
  await page.getByText('En production').filter({ visible: true }).first().waitFor({ timeout: 20000 });
  await photo('A08', 'Vidéo en préparation', 'produce/FileProduction');
  faux.etapes = ({ id }) => [id === faux.demandes[0].id ? 'completed' : 'nsfw'];
  await bouton('Générer les 8 vidéos restantes').waitFor({ timeout: 30000 });
  await photo('A09', 'Scène refusée', 'produce/ProblemList');
  await fenetre(/^Modifier la scène · Vidéo/, 'A13', 'Modifier la scène refusée', 'produce/ModifierScene');
  faux.etapes = ['completed'];
  await payer('Générer les 8 vidéos restantes');
  await bouton('Passer à l’export').waitFor({ timeout: 60000 });

  await photo('M01', 'Montage', 'MontageView');
  await volet('Sous-titres ·', 'M02', 'Calage des sous-titres', 'SubtitleEditor');
  await photo('M11', 'Vérifier avec l’IA', 'Verifications', { cible: page.getByRole('region', { name: 'À vérifier' }) });
  await volet('Régler moi-même', 'M12', 'Régler moi-même', 'Verifications', page.getByRole('region', { name: 'À vérifier' }));
  await clic(/^Contrôle qualité/);
  for (const [id, onglet] of [
    ['M03', 'Scènes'],
    ['M04', 'Visuel'],
    ['M05', 'Raccords'],
    ['M06', 'Dialogues'],
  ]) {
    await bouton(onglet, dialogue).click();
    await photo(id, `Contrôle · ${onglet}`, 'QualityReview');
  }
  await fermer();
  await clic('Modifier les sous-titres et la coupe');
  await photo('M07', 'Style des sous-titres et coupe', 'MixEditor');
  await clic('Annuler');
  // Le film se lit déjà dans l’habillage de TikTok (M01) : ici, le cadre seul.
  await page.getByRole('switch', { name: 'Habillage TikTok' }).click();
  await photo('M09', 'Lecteur sans habillage', 'FilmPlayer');
  await page.getByRole('switch', { name: 'Habillage TikTok' }).click();
  await clic('Miniature sur ton profil');
  await photo('M10', 'Miniature dans le profil', 'miniatures/Plateau');
  await clic('Retour au montage');
  await clic(/3 Visuels/);
  await photo('V11', 'Visuels du film terminé', 'produce/VisuelsFilm');
  await clic('Comparer une variante');
  await photo('V12', 'Comparer une variante', 'CompareImages');
  await clic(/4 Animation/);
  await photo('A10', 'Film animé', 'produce/SceneAnimation');
  await photo('A11', 'Actions d’une vidéo', 'JobActions', { cible: page.getByRole('region', { name: 'Vidéo de la scène 1' }) });
  await fenetre(/^Refaire · Vidéo/, 'A12', 'Prix d’une vidéo à refaire', 'ConfirmationMagi');

  await clic(/5 Montage/);
  await clic('Passer à l’export');
  await photo('E01', 'Avant l’export', 'produce/ExportFilm');
  // Le vrai FFmpeg de l’app n’est assemblé que sur un Mac Apple Silicon.
  if (montage) {
    await clic('Créer le MP4');
    // Le rendu prend une dizaine de secondes, mais plus d’une minute quand la machine travaille déjà.
    await bouton('Recréer le MP4').waitFor({ timeout: 240000 });
    await photo('E04', 'Film exporté', 'produce/ExportFilm');
    await clic('Passer à la publication');
    await photo('E05', 'Publication sur TikTok', 'produce/PublicationFilm');
    await fenetre('Explorer les musiques TikTok', 'M08', 'Musiques TikTok', 'MusicLibrary');
    await clic('Choisir cette musique');
    await clic('Envoyer vers mon téléphone');
    await page.getByRole('timer').waitFor();
    await photo('E06', 'Envoi vers le téléphone', 'produce/EnvoiTelephone');
  }

  // La file s’ouvre seule quand quelque chose attend, et son bouton peut porter le nombre d’erreurs non lues.
  if (!(await bouton(/^Replier la file/).count())) await clic(/^Déplier la file/);
  await photo('P01', 'File de production dépliée', 'produce/FileProduction');
  await clic(/^Projets/);
  await photo('P03', 'Projets', 'ProjectsView');
  await menu(/^Plus d’actions · /, 'P04', 'Actions d’un projet', 'ProjectCard');
  await fenetre(/^Renommer /, 'P05', 'Renommer', 'ProjectEdit');
  await clic(/^Plus d’actions · /);
  await page.getByRole('menuitem', { name: 'Supprimer' }).click();
  await photo('P06', 'Confirmer la suppression', 'ProjectEdit');
  await fermer();

  await clic('Réglages');
  await photo('R01', 'Écriture', 'SettingsWriting');
  await clic('Niveau d’écriture');
  await photo('R05', 'Niveau d’écriture', 'SettingsLevel');
  await volet('Choisir moi-même les modèles', 'R02', 'Choix des modèles', 'ModelChoices');
  await clic('Vidéos');
  await photo('R03', 'Happy Wan', 'SettingsMedia');
  await clic('Magi 2');
  await photo('R04', 'Magi 2', 'SettingsMedia');
  await clic('Happy Wan');
  await clic('Dossier des films');
  await photo('R07', 'Dossier des films', 'SettingsFiles');
  await clic('Espace disque');
  await photo('R06', 'Espace disque', 'SettingsSpace');
  await clic('Sauvegarde');
  // Le bouton ouvrirait le sélecteur de fichiers du système : déposer directement un fichier abîmé.
  await page
    .locator('input[accept=".clipclap,.studio-local,.studio"]')
    .setInputFiles({ name: 'abimee.clipclap', mimeType: 'application/octet-stream', buffer: Buffer.from('incomplet') });
  await dialogue.getByRole('alert').waitFor();
  await photo('R08', 'Sauvegarde illisible', 'StudioTransfer');
  await fermer();

  await clic(/^Comptes/);
  await photo('C01', 'Comptes', 'SettingsAccounts');
  await volet('Clé Higgsfield', 'C02', 'Clé Higgsfield', 'CleHiggsfield');
  await volet('Confidentialité de Grok', 'C03', 'Confidentialité de Grok', 'ConfidentialiteGrok');
  await clic(/^Radar/);
  await photo('C04', 'Radar sans accès', 'radar/RadarView');
  await clic('Debug');
  await photo('C05', 'Debug', 'HelpView');

  await clic('Nouveau projet');
  await photo('N01', 'Comptes à préparer', 'Preparation');
  // Les agents IA sont absents : noter les comptes comme déjà vérifiés ouvre la suite, sans rien demander à un service.
  await page.evaluate(() => window.studio.stockage.ecrire({ comptes: { verifies: ['claude', 'gpt', 'grok', 'wan'] } }));
  await page.reload();
  await bouton('Partir d’une transcription').waitFor();
  await photo('N04', 'Choisir le point de départ', 'create/PointDepart');
  await clic('Réglages');
  await clic('Sauvegarde');
  await clic('Importer un film ou un scénario IA');
  await photo('N02', 'Importer', 'ImportDialog');
  await volet('Voir un exemple de structure', 'N03', 'Exemple de scénario', 'ImportExample', dialogue);
  await fermer();
  await clic('Studio de miniatures');
  await titreDessine();
  await photo('N12', 'Studio de miniatures', 'miniatures/StudioLibre');
  await clic('Nouveau projet');

  const ecran = (nom) => page.getByRole('list', { name: 'Écrans de la création' }).getByRole('button', { name: nom, exact: true }).click();
  await clic('Partir d’une transcription');
  await page.locator('#cTr').fill('T’es viré, Tino ! Tu répares trop bien, mes clients ne reviennent plus !');
  await photo('N05', 'Transcription', 'create/EtapeSource');
  await ecran('Personnages');
  await page.locator('[aria-label="Styles de personnages"] button').first().click();
  await photo('N06', 'Choix du personnage', 'CharacterLibrary');
  await fenetre('Voir le détail', 'N07', 'Planche de référence', 'CharacterLibrary');
  await fenetre('Décrire mon personnage', 'N08', 'Description libre', 'create/DecrirePersonnage');
  await fenetre('Régler un rôle à part', 'N13', 'Rôles à part', 'create/Regie');
  await ecran('Style');
  await photo('N09', 'Ambiance et caméra', 'create/ChoixStyle');
  await ecran('Durée et ton');
  await photo('N10', 'Durée et ton', 'create/DureeTon');
  await ecran('Demande');
  await photo('N14', 'Vérifier la demande', 'create/EtapeDemande');
  await volet('Voir ma demande', 'N11', 'Demande envoyée à l’IA', 'create/EtapeDemande');
}
