// Ordre de la visite. Chaque vue garde sa référence, pour comparer deux visites. Rien ici ne demande un agent IA.

import { allerEcran } from '../../test/parcours/commun.mjs';

// La première lettre d’une référence dit son groupe.
export const groupes = [
  { codes: 'N', nom: 'Nouveau projet', question: 'Par où commencer, avec ou sans compte relié ?' },
  { codes: 'S', nom: 'Source et histoire', question: 'Retrouve-t-on le scénario, les voix et les consignes ?' },
  { codes: 'V', nom: 'Visuels', question: 'Peut-on juger les images avant de payer les vidéos ?' },
  { codes: 'A', nom: 'Animation', question: 'Sait-on ce qui part, à quel prix, et où en est chaque scène ?' },
  { codes: 'M', nom: 'Montage', question: 'Que peut-on encore corriger sans refaire de vidéo ?' },
  { codes: 'E', nom: 'Export', question: 'Où est le film et que contient-il ?' },
  { codes: 'P', nom: 'Projets et activité', question: 'Comment retrouver un film et ce qui s’est passé ?' },
  { codes: 'R', nom: 'Réglages', question: 'Quels choix ont un effet sur le prochain film ?' },
  { codes: 'C', nom: 'Comptes, Radar et aide', question: 'Sait-on quoi relier et où chercher de l’aide ?' },
];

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
  await photo('V07', 'Actions d’une planche', 'JobActions', { cible: page.getByRole('article').filter({ hasText: 'Tino' }).first() });
  await fenetre(/^Agrandir : Planche de Tino/, 'V08', 'Planche en grand', 'Viewer');
  await clic(/^Miniature/);
  await photo('V09', 'Studio de la miniature', 'miniatures/StudioFilm');
  await photo('V10', 'Réglages de la miniature', 'miniatures/ReglagesAffiche', {
    cible: page.getByRole('form', { name: 'Réglages de la miniature' }),
  });
  await clic('Comparer');
  await photo('V14', 'Versions côte à côte', 'miniatures/Comparer');

  await clic(/1 Source/);
  await photo('S01', 'Origine du film', 'produce/SourceFilm');
  await clic(/2 Histoire/);
  await photo('S02', 'Histoire', 'produce/HistoireFilm');
  await fenetre(/^Consigne pour l’IA/, 'S04', 'Consigne d’une scène', 'TexteDialog');
  await fenetre('Lire le texte complet', 'S07', 'Texte complet du scénario', 'TexteDialog');
  await clic(/^Tino/);
  await photo('S03', 'Voix d’un personnage', 'produce/HistoireFilm', { cible: page.getByRole('article', { name: 'Personnage choisi' }) });
  await photo('S05', 'Répliques d’un personnage', 'produce/HistoireFilm');
  await clic(/^Tout le monde/);
  await clic('Corriger les répliques · Scène 1');
  await photo('S06', 'Corriger les répliques', 'DialogueEditor', { cible: page.getByLabel('Réplique 1') });
  await clic(/^Retour aux images/);

  await clic(/^Valider les/);
  await bouton('Voir le prix des 9 vidéos').waitFor();
  await photo('A01', 'Vidéos à générer', 'ProduceView');
  await volet('Essayer une autre scène', 'A02', 'Scènes à tester d’abord', 'produce/Lot');
  await volet('Consigne vidéo', 'A03', 'Consigne vidéo', 'produce/PromptMagi');
  await clic('Corriger avec l’IA');
  await photo('A06', 'Corriger avec l’IA', 'Correction');
  await page.keyboard.press('Escape');
  await fenetre('Voir le prix des 9 vidéos', 'A07', 'Confirmer le prix du lot', 'ConfirmationMagi');

  // Une scène en préparation, puis un refus de contenu, puis le reste du film.
  const payer = async (name) => {
    await clic(name);
    await page
      .getByRole('dialog', { name: 'Confirmer le prix' })
      .getByRole('checkbox', { name: /J’ai vérifié/ })
      .check();
    await clic(/^Payer/);
  };
  faux.etapes = ['in_progress'];
  await payer('Voir le prix des 9 vidéos');
  await bouton('Arrêter…').waitFor({ timeout: 20000 });
  await photo('A08', 'Vidéo en préparation', 'produce/LecteurScene');
  await menu('Arrêter…', 'A15', 'Arrêter la production', 'produce/ArretProduction');
  await clic('Détails');
  await photo('A16', 'Détails de la production', 'produce/FileProduction');
  await clic('Masquer les détails');
  faux.etapes = ({ id }) => [id === faux.demandes[0].id ? 'completed' : 'nsfw'];
  await bouton('Générer les 8 vidéos restantes').waitFor({ timeout: 30000 });
  await photo('A09', 'Scène refusée', 'produce/ProblemList');
  await fenetre(/^Modifier la scène 2 · Vidéo/, 'A13', 'Modifier la scène refusée', 'produce/ModifierScene');
  faux.etapes = ['completed'];
  await payer('Générer les 8 vidéos restantes');
  await bouton('Passer à l’export').waitFor({ timeout: 60000 });

  await photo('M01', 'Montage', 'MontageView');
  const verifier = page.getByRole('region', { name: 'À vérifier' });
  await verifier.getByText('Vérification en cours').waitFor({ state: 'hidden', timeout: 240000 });
  await photo('M11', 'Vérification par l’IA', 'Verifications', { cible: verifier });
  // Tant qu’un problème attend, les sous-titres se rouvrent à la demande.
  const reglerSousTitres = async () => {
    if (await bouton('Régler les sous-titres').isVisible()) await clic('Régler les sous-titres');
  };
  await reglerSousTitres();
  await volet('Sous-titres ·', 'M02', 'Calage des sous-titres', 'SubtitleEditor');
  await clic('Modifier les sous-titres et la coupe');
  await photo('M07', 'Style des sous-titres et coupe', 'MixEditor');
  await clic('Annuler');
  await clic(/3 Visuels/);
  await photo('V11', 'Visuels du film terminé', 'produce/VisuelsFilm');
  await clic('Comparer une variante');
  await photo('V12', 'Comparer une variante', 'CompareImages');
  await fermer();
  await clic(/4 Animation/);
  await photo('A10', 'Film animé', 'produce/SceneAnimation');
  await photo('A11', 'Actions d’une vidéo', 'JobActions', { cible: page.getByRole('region', { name: 'Vidéo de la scène 1' }) });
  await menu('Plus d’actions · Image de départ, scène 1', 'A17', 'Actions de l’image de départ', 'produce/SceneAnimation');
  await clic('Image de départ');
  await photo('A18', 'Image de départ en grand', 'produce/LecteurScene');
  await clic('Vidéo');
  await clic('Refaire la vidéo');
  await dialogue.waitFor();
  await photo('A12', 'Refaire une vidéo', 'produce/RefaireVideo');
  await fenetre('Refaire telle quelle', 'A14', 'Prix d’une vidéo à refaire', 'ConfirmationMagi');

  await clic(/5 Montage/);
  await clic('Passer à l’export');
  await photo('E01', 'Avant l’export', 'produce/ExportFilm');
  // Le vrai FFmpeg de l’app n’est assemblé que sur un Mac Apple Silicon.
  if (montage) {
    await clic('Créer le MP4');
    // Le rendu prend une dizaine de secondes, mais plus d’une minute quand la machine travaille déjà.
    await bouton('Retour à l’export').waitFor({ timeout: 240000 });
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
  await photo('P04', 'Actions d’un projet', 'ProjectCard', { cible: bouton(/^Relier à une autre vidéo · /) });
  await fenetre(/^Renommer /, 'P05', 'Renommer', 'ProjectEdit');
  await clic(/^Supprimer · /);
  await photo('P06', 'Confirmer la suppression', 'ProjectEdit');
  await fermer();

  await clic('Réglages');
  await photo('R01', 'Écriture', 'SettingsWriting');
  await clic('Niveau d’écriture');
  await photo('R05', 'Niveau d’écriture', 'SettingsLevel');
  await volet('Choisir moi-même les modèles', 'R02', 'Choix des modèles', 'ModelChoices');
  await clic('Vidéos');
  await photo('R03', 'Happy Wan', 'SettingsMedia');
  await clic('Dossier des films');
  await photo('R07', 'Dossier des films', 'SettingsFiles');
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
  await clic('Grok');
  await volet('Confidentialité de Grok', 'C03', 'Confidentialité de Grok', 'ConfidentialiteGrok');
  await clic('Happy Wan');
  await clic(/^Radar/);
  await photo('C04', 'Radar sans accès', 'radar/RadarView');
  await clic('Debug');
  await photo('C05', 'Debug', 'HelpView');

  await clic(/^Projets/);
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
  await clic(/^Projets/);
  await clic('Nouveau projet');

  await clic('Partir d’une transcription');
  await page.locator('#cTr').fill('T’es viré, Tino ! Tu répares trop bien, mes clients ne reviennent plus !');
  await photo('N05', 'Transcription', 'create/EtapeSource');
  await allerEcran(page, 'Personnages');
  await page.locator('[aria-label="Styles de personnages"] button').first().click();
  await photo('N06', 'Choix du personnage', 'CharacterLibrary');
  await fenetre('Voir le style', 'N07', 'Planche de référence', 'CharacterLibrary');
  await fenetre('Décrire mon style', 'N08', 'Description libre', 'create/DecrirePersonnage');
  await allerEcran(page, 'Ambiance');
  await photo('N09', 'Ambiance', 'create/ChoixAmbiance');
  await allerEcran(page, 'Caméra');
  await photo('N15', 'Caméra', 'create/ChoixCamera');
  await allerEcran(page, 'Durée');
  await photo('N10', 'Durée', 'create/ChoixDuree');
  await allerEcran(page, 'Ton');
  await photo('N16', 'Ton et fin', 'create/ChoixTon');
  await allerEcran(page, 'Demande');
  await photo('N14', 'Vérifier la demande', 'create/EtapeDemande');
}
