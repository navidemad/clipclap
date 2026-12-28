/* Mac ou Windows : raccourcis et exemples de chemin adaptés au système. */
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
