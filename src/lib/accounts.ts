import type { CodeErreur } from './platform/contrat';
import type { MoteurVideo, Writer } from './settings.svelte';
import type { Status } from './states';
import { estHiggsfield, type Site, serviceMessage, siteName } from './tabs';

/**
 * Verdict d’un contrôle. `bad` : quelque chose est à régler sur le compte. `limite` et `panne` : le compte est peut-être bien
 * relié, le reconnecter ne servirait à rien.
 */
export type Conn = 'unknown' | 'checking' | 'ok' | 'bad' | 'limite' | 'panne';

export type Besoin = { site: Site; role: string; usage: string };

/** Ce qu'il faut relier pour aller du premier texte au dernier clip, selon l'IA d'écriture et le moteur vidéo choisis. */
export function besoinsDuFilm(writer: Writer, moteur: MoteurVideo): Besoin[] {
  const claude = writer === 'claude';
  return [
    ...(claude ? [{ site: 'claude' as const, role: 'Écriture', usage: 'Adapte l’histoire et rédige les scènes.' }] : []),
    {
      site: 'gpt',
      role: claude ? 'Images' : 'Écriture et images',
      usage: claude
        ? 'Dessine les personnages, les images et la miniature.'
        : 'Adapte l’histoire, rédige les scènes et dessine les images.',
    },
    {
      site: moteur,
      role: 'Vidéos',
      usage: estHiggsfield(moteur)
        ? 'Anime chaque scène. Payant à la seconde avec ta clé Higgsfield.'
        : 'Anime chaque scène. Compris dans ton abonnement.',
    },
  ];
}

/** Dernière erreur d’un compte : la phrase du service et sa cause. */
export type Raison = { texte: string; code: CodeErreur };
const verdicts: Record<CodeErreur, Conn> = {
  connexion: 'bad',
  cle: 'bad',
  cle_absente: 'bad',
  frais: 'bad',
  confidentialite: 'bad',
  quota: 'limite',
  delai: 'panne',
  liaison: 'panne',
  panne: 'panne',
};
export const verdict = (code: CodeErreur) => verdicts[code];

export type EtatCompte = {
  status: Status;
  label: string;
  /** Ce qui s’est passé et quoi faire. Vide quand l’état suffit. */
  message: string;
  /** Le seul geste utile. Un compte prêt n’en a pas. */
  geste?: 'connecter' | 'reessayer' | 'cle';
};
/** Ce qu’une ligne de compte affiche. Un service facultatif ne passe jamais pour un problème. */
export function etatCompte(site: Site, conn: Conn, raison?: Raison, facultatif = false): EtatCompte {
  const { texte: err, code } = raison ?? { texte: '', code: undefined };
  const nom = siteName(site);
  const higgsfield = estHiggsfield(site);
  if (conn === 'ok') return { status: 'ready', label: 'Prêt', message: '' };
  if (conn === 'checking') return { status: 'running', label: 'Vérification…', message: '' };
  if (conn === 'unknown') return { status: 'pending', label: 'À vérifier', message: '', geste: higgsfield ? 'reessayer' : 'connecter' };
  const alerte = (status: Status): Status => (facultatif ? 'pending' : status);
  if (conn === 'limite') {
    const fin = err.match(/jusqu’au (\d[\d/]* \d+:\d+)/)?.[1];
    return {
      status: alerte('to_recover'),
      label: 'Limite atteinte',
      message: `Ton abonnement ${nom} a atteint sa limite${fin ? ` jusqu’au ${fin}` : ''}. Attends son renouvellement.`,
      geste: 'reessayer',
    };
  }
  if (conn === 'panne')
    return {
      status: alerte('to_recover'),
      label: 'Vérification impossible',
      message: higgsfield && err ? err : `ClipClap n’a pas pu vérifier ${nom}. Vérifie ta connexion Internet, puis réessaie.`,
      geste: 'reessayer',
    };
  if (higgsfield) {
    const absente = !err || code === 'cle_absente';
    return {
      status: alerte('blocked'),
      label: absente ? 'Clé à ajouter' : 'Clé à vérifier',
      message: absente ? '' : err,
      geste: 'cle',
    };
  }
  if (code === 'frais' || code === 'confidentialite')
    return {
      status: alerte('blocked'),
      label: 'À régler',
      message:
        code === 'frais'
          ? `Ton compte ${nom} peut entraîner des frais en plus de l’abonnement. Désactive-les sur le site de ${nom}, puis réessaie.`
          : serviceMessage(err),
      geste: 'reessayer',
    };
  return { status: alerte('blocked'), label: facultatif ? 'Non connecté' : 'À connecter', message: '', geste: 'connecter' };
}
