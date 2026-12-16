/* Mac ou Windows : raccourcis, exemples de chemin et script de montage adaptés au système. */
export type OS = 'mac' | 'windows' | 'other';

export function detectOS(nav: { userAgent: string; platform?: string; userAgentData?: { platform?: string } } = navigator): OS {
  const p = `${nav.userAgentData?.platform || ''} ${nav.platform || ''} ${nav.userAgent}`;
  if (/mac/i.test(p)) return 'mac';
  if (/win/i.test(p)) return 'windows';
  return 'other';
}
export const os = detectOS();
/** Touche des raccourcis : ⌘ sur Mac, Ctrl ailleurs */
export const modKey = (o: OS = os) => (o === 'mac' ? '⌘' : 'Ctrl');
/** Exemple de dossier de sortie, écrit comme le système l'affiche */
export const exampleDir = (o: OS = os) => (o === 'mac' ? 'Films/Video IA' : o === 'windows' ? 'D:\\Video IA' : 'Vidéos/Video IA');
export const sep = (o: OS = os) => (o === 'windows' ? '\\' : '/');

/** Ce qu'il reste à faire hors du studio une fois les fichiers de montage écrits : le film sort du script, pas du bouton */
export function montageSteps(folder: string, o: OS = os): string[] {
  const open = `Ouvre le dossier « ${folder} ».`;
  const end =
    'Dans ce dossier, ouvre le fichier indiqué à la fin du montage (film.mp4 ou film-sous-titres-separes.mp4). Regarde-le en entier avant de le publier.';
  if (o === 'windows') return [open, 'Double-clique sur montage.bat et laisse la fenêtre noire travailler.', end];
  return [open, 'Ouvre le Terminal, tape « bash » suivi d’un espace, glisse montage.sh dans la fenêtre, puis appuie sur Entrée.', end];
}

// Seul Chrome connaît le dossier de téléchargement réel. Une apostrophe ferme puis rouvre la chaîne du shell.
export function montageCommand(path: string) {
  if (!path.startsWith('/') || !path.endsWith('/montage.sh') || /\p{Cc}/u.test(path)) return;
  return `bash '${path.replaceAll("'", "'\\''")}'`;
}
