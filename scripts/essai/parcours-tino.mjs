// Ordre de la visite. Chaque vue garde sa référence, pour comparer deux visites. Rien ici ne demande un agent IA.

export async function parcourir({ page, faux, montage, photo, ouvert }) {
  const bouton = (name, dans = page) => dans.getByRole('button', { name, exact: typeof name === 'string' }).first();
  const clic = async (name) => {
    ouvert(await bouton(name).evaluate((e) => e.getAttribute('aria-label') || e.textContent));
    await bouton(name).click();
  };
  const dialogue = page.locator('dialog[open]').last();
  const fermer = async () => {
    // Une fenêtre peut en recouvrir une autre : le son d’une scène s’ouvre par-dessus le storyboard.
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
  await volet('Raccords du scénario', 'V02', 'Raccords du scénario', 'produce/Raccords');
  await volet('Modifier · Image de départ, scène 1', 'V03', 'Modifier une image', 'ImageGallery');
  await fenetre('Voir le storyboard', 'V04', 'Storyboard', 'StoryboardDialog');
  await clic('Voir le storyboard');
  await clic('Régler le son');
  await photo('V05', 'Son d’une scène', 'SonScene');
  await fermer();
  await clic(/Planches/);
  await photo('V06', 'Planches des personnages', 'produce/SheetList');
  await menu(/^Plus d’actions · Planche de Tino/, 'V07', 'Actions d’une planche', 'JobActions');
  await fenetre(/^Agrandir : Planche de Tino/, 'V08', 'Planche en grand', 'Viewer');
  await clic(/^Miniature/);
  await photo('V09', 'Miniature', 'produce/OngletMiniature');
  await fenetre('Régler la miniature', 'V10', 'Réglages de la miniature', 'ThumbnailEditor');

  await clic(/1 Source/);
  await photo('S01', 'Origine du film', 'produce/SourceFilm');
  await clic(/2 Histoire/);
  await photo('S02', 'Histoire', 'produce/HistoireFilm');
  await volet('Voix', 'S03', 'Voix d’un personnage', 'produce/HistoireFilm');
  await volet('Consignes pour l’IA', 'S04', 'Consignes d’une scène', 'produce/HistoireFilm');
  await clic(/^Repérer ses répliques/);
  await photo('S05', 'Répliques d’un personnage', 'produce/HistoireFilm');
  await clic('Corriger les répliques · Scène 1');
  await photo('S06', 'Corriger les répliques', 'DialogueEditor', { cible: page.getByLabel('Réplique 1') });
  await clic(/^Reprendre/);

  await clic(/^Valider ces/);
  await bouton('Générer les 9 vidéos').waitFor();
  await photo('A01', 'Vidéos à générer', 'ProduceView');
  await volet('Essayer avant le lot', 'A02', 'Scènes à tester d’abord', 'produce/Lot');
  await volet('Prompt Higgsfield', 'A03', 'Prompt Happy Wan', 'produce/PromptMagi');
  await volet('Dialogues, sous-titres et fichiers', 'A13', 'Outils du film', 'produce/OutilsFilm');
  await volet('Rythme des dialogues', 'A04', 'Rythme des dialogues', 'DialogueCheck');
  await volet('Planches des personnages', 'A05', 'Planches sous le film', 'produce/SheetList');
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
  faux.etapes = ['completed'];
  await payer('Générer les 8 vidéos restantes');
  await bouton('Passer à l’export').waitFor({ timeout: 60000 });

  await photo('M01', 'Montage', 'MontageView');
  await volet('Sous-titres', 'M02', 'Calage des sous-titres', 'SubtitleEditor');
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
  await fenetre('Voir les suggestions TikTok', 'M08', 'Musiques TikTok', 'MusicLibrary');
  await clic('Aperçu TikTok');
  await photo('M09', 'Aperçu TikTok', 'TikTokPreview');
  await clic('La miniature');
  await photo('M10', 'Miniature dans le profil', 'TikTokPreview');
  await fermer();
  await clic(/3 Visuels/);
  await photo('V11', 'Visuels du film terminé', 'produce/VisuelsFilm');
  await clic(/^Plus d’actions · Image/);
  await page.getByRole('menuitem', { name: 'Comparer une variante' }).click();
  await photo('V12', 'Comparer une variante', 'CompareImages');
  await clic(/4 Animation/);
  await photo('A10', 'Film animé', 'ProduceView');
  await menu(/^Plus d’actions · Vidéo/, 'A11', 'Actions d’une vidéo', 'JobActions');
  await fenetre(/^Refaire · Vidéo/, 'A12', 'Prix d’une vidéo à refaire', 'ConfirmationMagi');

  await clic(/5 Montage/);
  await clic('Passer à l’export');
  await photo('E01', 'Avant l’export', 'FilmSummary');
  await volet('Montage manuel', 'E02', 'Montage manuel', 'produce/MontagePanel');
  await volet('Réglages du montage', 'E03', 'Réglages du montage', 'FilmSummary');
  // Le vrai FFmpeg de l’app n’est assemblé que sur un Mac Apple Silicon.
  if (montage) {
    await clic('Créer le MP4');
    // Le rendu prend une dizaine de secondes, mais plus d’une minute quand la machine travaille déjà.
    await bouton('Recréer le MP4').waitFor({ timeout: 240000 });
    await photo('E04', 'Film exporté', 'FilmSummary');
    await fenetre('Envoyer vers mon téléphone', 'E05', 'Envoi vers le téléphone', 'produce/EnvoiTelephone');
  }

  await clic(/^Activité/);
  await photo('P01', 'Activité du film', 'ActivityDrawer');
  await volet('Détail des demandes', 'P02', 'Bilan des demandes', 'BilanFilm', dialogue);
  await fermer();
  await clic(/^Projets/);
  await photo('P03', 'Liste des projets', 'RailFilms');
  await clic(/^Actions pour/);
  await photo('P04', 'Actions d’un projet', 'ProjectRow');
  await clic('Renommer');
  await photo('P05', 'Renommer', 'ProjectBar');
  await fermer();
  await clic(/^Projets/);
  await clic(/^Actions pour/);
  await clic('Supprimer');
  await photo('P06', 'Confirmer la suppression', 'ProjectBar');
  await fermer();

  await clic('Réglages');
  await photo('R01', 'Écriture', 'SettingsWriting');
  await clic('Personnalisé');
  await photo('R02', 'Choix des modèles', 'SettingsWriting');
  await clic('Images et vidéos');
  await photo('R03', 'Happy Wan', 'SettingsMedia');
  for (const [id, moteur] of [
    ['R04', 'Magi 2'],
    ['R05', 'Grok'],
  ]) {
    await clic(moteur);
    await photo(id, moteur, 'SettingsMedia');
  }
  await volet('Avancé', 'R06', 'Message envoyé à Grok', 'SettingsMedia');
  await clic('Happy Wan');
  await clic('Fichiers et sauvegarde');
  await photo('R07', 'Fichiers et sauvegarde', 'SettingsFiles');
  // Le bouton ouvrirait le sélecteur de fichiers du système : déposer directement un fichier abîmé.
  await page
    .locator('input[accept=".clipclap,.studio-local,.studio"]')
    .setInputFiles({ name: 'abimee.clipclap', mimeType: 'application/octet-stream', buffer: Buffer.from('incomplet') });
  await dialogue.getByRole('alert').waitFor();
  await photo('R08', 'Sauvegarde illisible', 'StudioTransfer');
  await volet('Quels fichiers puis-je ouvrir ?', 'R09', 'Fichiers acceptés', 'StudioTransfer', dialogue);
  await fermer();

  await clic(/^Comptes/);
  await photo('C01', 'Comptes', 'SettingsAccounts');
  await volet('Clé Higgsfield', 'C02', 'Clé Higgsfield', 'CleHiggsfield');
  await volet('Confidentialité de Grok', 'C03', 'Confidentialité de Grok', 'CompteLigne');
  await clic(/^Radar/);
  await photo('C04', 'Radar sans accès', 'radar/RadarView');
  await clic(/^Aide/);
  await photo('C05', 'Aide et journal', 'HelpView');

  await clic('Nouveau projet');
  await photo('N01', 'Comptes à préparer', 'Preparation');
  await clic('Importer un film ou un scénario IA');
  await photo('N02', 'Importer', 'ImportDialog');
  await volet('Voir un exemple de structure', 'N03', 'Exemple de scénario', 'ImportExample', dialogue);
  await fermer();
  await clic('Continuer sans tout connecter');
  await photo('N04', 'Choisir la source', 'CreateView');
  await fenetre('Atelier de miniatures', 'N12', 'Atelier de miniatures', 'ThumbnailEditor');
  await clic('Partir d’une transcription');
  await page.locator('#cTr').fill('T’es viré, Tino ! Tu répares trop bien, mes clients ne reviennent plus !');
  await photo('N05', 'Transcription', 'create/Transcript');
  await page.locator('[aria-label="Styles de personnages"] button').first().click();
  await photo('N06', 'Choix du personnage', 'CharacterLibrary');
  await fenetre('Voir le détail', 'N07', 'Planche de référence', 'CharacterLibrary');
  await fenetre('Décrire mon personnage', 'N08', 'Description libre', 'Adaptation');
  await fenetre('Direction artistique', 'N09', 'Direction artistique', 'create/Regie');
  await fenetre('Durée personnalisée', 'N10', 'Durée du film', 'Adaptation');
  await volet('Voir ma demande', 'N11', 'Demande envoyée à l’IA', 'Adaptation');
}
