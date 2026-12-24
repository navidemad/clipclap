import { accountError } from './refs';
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

type Cause = 'connexion' | 'cle' | 'reglage' | 'limite' | 'panne';
function cause(site: Site, err: string): Cause {
  if (estHiggsfield(site)) return /ne répond pas|trop de demandes|est indisponible|prix est illisible/.test(err) ? 'panne' : 'cle';
  if (/dépassement payant|confidentialité/i.test(err)) return 'reglage';
  // La liaison ajoute « Vérifie le compte et son quota » à des erreurs sans rapport : chercher le constat, pas ce conseil.
  if (/quota (?:inclus indisponible|épuisé)/i.test(err)) return 'limite';
  // « Liaison Grok indisponible. Connecte Grok Build… » accompagne une panne, pas un compte déconnecté.
  if (/indisponible/i.test(err)) return 'panne';
  return accountError(err) ? 'connexion' : 'panne';
}
export function verdict(site: Site, err: string): Conn {
  const c = cause(site, err);
  return c === 'limite' || c === 'panne' ? c : 'bad';
}

export type EtatCompte = {
  status: Status;
  label: string;
  /** Ce qui s’est passé et quoi faire. Vide quand l’état suffit. */
  message: string;
  /** Le seul geste utile. Un compte prêt n’en a pas. */
  geste?: 'connecter' | 'reessayer' | 'cle';
};
/** Ce qu’une ligne de compte affiche. Un service facultatif ne passe jamais pour un problème. */
export function etatCompte(site: Site, conn: Conn, err = '', facultatif = false): EtatCompte {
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
      message: higgsfield && err ? err : `Le Studio n’a pas pu vérifier ${nom}. Vérifie ta connexion Internet, puis réessaie.`,
      geste: 'reessayer',
    };
  if (higgsfield) {
    const absente = !err || err.startsWith('Ajoute ta clé');
    return {
      status: alerte('blocked'),
      label: absente ? 'Clé à ajouter' : 'Clé à vérifier',
      message: absente ? '' : err,
      geste: 'cle',
    };
  }
  if (cause(site, err) === 'reglage')
    return {
      status: alerte('blocked'),
      label: 'À régler',
      message: /dépassement/i.test(err)
        ? `Ton compte ${nom} peut entraîner des frais en plus de l’abonnement. Désactive-les sur le site de ${nom}, puis réessaie.`
        : serviceMessage(err),
      geste: 'reessayer',
    };
  return { status: alerte('blocked'), label: facultatif ? 'Non connecté' : 'À connecter', message: '', geste: 'connecter' };
}
