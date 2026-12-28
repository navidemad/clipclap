/* Ce que « Supprimer » efface et ce qui reste, dit avant la seule action sans retour. Le moteur efface le projet et ses médias
   (`Bibliotheque.supprimer`), jamais un fichier du dossier des films. */
import { get } from './db';
import { toastState } from './feedback.svelte';
import { type PkgState, type Project, production } from './production.svelte';

export type Suppression = {
  supprime: string[];
  reste: string[];
  /** Où sont les fichiers copiés. Absent quand rien n’en garde la trace : mieux vaut se taire que montrer un faux chemin. */
  dossier?: string;
  /** Film à sauvegarder avant. Une adaptation n’a pas de fichier `.studio`. */
  film?: string;
};

/**
 * Dossier écrit au dernier MP4, sinon à la dernière copie. Le réglage actuel ne prouve rien : il a pu changer depuis.
 * Sous Téléchargements, le chemin relatif du MP4 commence par le sous-dossier. Dans un dossier choisi, il ne le nomme pas.
 */
export function dossierConnu(mp4?: string, copie?: string) {
  const dossiers = mp4?.split('/').slice(0, -1) ?? [];
  if (dossiers.length === 2) return `Téléchargements/${dossiers.join('/')}`;
  if (dossiers.length === 1 && !copie?.endsWith(`/${dossiers[0]}`)) return dossiers[0];
  return copie || undefined;
}

export async function decrireSuppression(projet: Project, adaptation: boolean): Promise<Suppression> {
  if (!projet.key.startsWith('pkg:'))
    return {
      supprime: ['L’adaptation : ses textes et tes échanges avec l’IA.', 'La vidéo de départ gardée dans ClipClap.'],
      reste: ['Le MP4 que tu avais ajouté toi-même, là où tu l’avais rangé.', 'Le film créé avec cette adaptation, s’il existe.'],
    };
  const film = projet.key.slice(4);
  // Une lecture en échec ne retient pas la suppression : seul le chemin manque.
  const [etat, rendu] = await Promise.all([
    get<PkgState>('state', film).catch(() => undefined),
    window.studio.montage?.etat(film).catch(() => undefined),
  ]);
  return {
    supprime: ['Le projet : son scénario, ses réglages et son avancement.', 'Les images et les vidéos gardées dans ClipClap.'],
    reste: [
      rendu?.film ? 'Le MP4 du film et les fichiers déjà copiés.' : 'Les images et les vidéos déjà copiées dans le dossier du film.',
      ...(adaptation ? ['L’adaptation d’origine, qui réapparaît dans Projets.'] : []),
    ],
    dossier: dossierConnu(rendu?.film?.relatif, etat?.exportFolder),
    film,
  };
}

/** Écrit le fichier `.studio` d’un film sans quitter la page Projets. Vrai seulement si la copie est confirmée. */
export async function sauvegarderFilm(id: string) {
  if (production.pkg?.id !== id) await production.open(id);
  if (production.pkg?.id !== id) return false;
  const avant = toastState.text;
  await production.backup();
  // `backup` ne rend rien, même refusé : sa confirmation, au nom unique, est la seule preuve qu’un fichier existe.
  return toastState.text !== avant && toastState.text.startsWith('Sauvegarde créée');
}
