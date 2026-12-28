import { type OS, os } from './platform';
import type { AgentCompte, CodeErreur, MoteurDreamina } from './platform/contrat';
import type { MoteurVideo, Writer } from './settings.svelte';
import type { Status } from './states';
import { estHiggsfield, estPayant, nomCompte, type Site, siteName } from './tabs';

/**
 * Verdict d’un contrôle. `bad` : quelque chose est à régler sur le compte. `limite` et `panne` : le compte est peut-être bien
 * relié, le reconnecter ne servirait à rien.
 */
export type Conn = 'unknown' | 'checking' | 'ok' | 'bad' | 'limite' | 'panne';

/** Compte à connecter derrière un service. Higgsfield n’en a pas, seulement une clé. */
export type CompteRelie = AgentCompte | MoteurDreamina;
export const compteDe = (site: Site): CompteRelie | undefined => (site === 'gpt' ? 'codex' : estHiggsfield(site) ? undefined : site);

export type Besoin = { site: Site };
/** Une étape de la préparation, avec le service choisi pour elle. */
export type Etape = Besoin & {
  cle: 'ecrire' | 'dessiner' | 'animer';
  titre: string;
  usage: string /** Ce que change le choix du service. Absente quand il n’y a pas de choix. */;
  portee?: string;
};

/** À dire avant de choisir Grok, pas après l’avoir réglé : ses vidéos demandent ce droit (`ConfidentialiteGrok`). */
export const donneesGrok = 'Grok peut garder tes textes et tes images, et s’en servir pour s’entraîner.';
const animer: Record<MoteurVideo, string> = {
  grok: `Anime chaque scène. Compris dans ton abonnement. ${donneesGrok}`,
  wan: 'Anime chaque scène avec le son. Payant à la seconde avec ta clé Higgsfield.',
  seedance: 'Anime chaque scène avec le son. Payant avec les crédits de ton compte Dreamina.',
};
/** Les trois étapes d’un film, toujours dans cet ordre, selon l'IA d'écriture et le moteur vidéo choisis. */
export function etapesDuFilm(writer: Writer, moteur: MoteurVideo): Etape[] {
  return [
    {
      cle: 'ecrire',
      titre: 'Écrire',
      site: writer === 'claude' ? 'claude' : 'gpt',
      usage: 'Adapte l’histoire, puis rédige les scènes et les répliques.',
      portee: 'Utilisé pour tes prochains textes',
    },
    { cle: 'dessiner', titre: 'Dessiner', site: 'gpt', usage: 'Dessine les personnages, les images et la miniature.' },
    { cle: 'animer', titre: 'Animer', site: moteur, usage: animer[moteur], portee: 'Utilisé pour tes prochaines vidéos' },
  ];
}
/** Ce qu'il faut relier pour aller du premier texte au dernier clip. ChatGPT peut écrire et dessiner avec un seul compte. */
export const besoinsDuFilm = (writer: Writer, moteur: MoteurVideo): Besoin[] =>
  [...new Set(etapesDuFilm(writer, moteur).map(({ site }) => site))].map((site) => ({ site }));

/** Services dont aucun choix actuel n’a besoin, avec le cas où ils serviraient. Grok et Seedance n’y sont pas : ils ne se montrent que choisis pour animer. */
export function servicesInutiles(writer: Writer, moteur: MoteurVideo): (Besoin & { usage: string })[] {
  return [
    ...(writer === 'claude'
      ? []
      : [
          {
            site: 'claude' as const,
            usage: 'Tu écris avec ChatGPT, donc Claude ne sert pas. Il servirait si tu le choisissais dans «\u00a0Écrire\u00a0».',
          },
        ]),
    ...(moteur !== 'wan'
      ? [
          {
            site: 'wan' as const,
            usage: `Tu animes avec ${siteName(moteur)}, donc ta clé Higgsfield ne sert pas. Elle servirait si tu choisissais Happy Wan dans «\u00a0Animer\u00a0».`,
          },
        ]
      : []),
  ];
}

/** Où se trouve la clé Higgsfield une fois enregistrée (`desktop/src/higgsfield.ts`, chiffrée par `safeStorage`). */
export function rangementCle(o: OS = os) {
  const lieu =
    o === 'mac'
      ? 'ClipClap la garde chiffrée sur ce Mac. Le Trousseau d’accès protège le code qui permet de la lire.'
      : o === 'windows'
        ? 'ClipClap la garde chiffrée sur ce PC. Windows la protège avec ta session : un autre utilisateur du PC ne peut pas la lire.'
        : 'ClipClap la garde chiffrée sur cet ordinateur.';
  return `${lieu} Elle ne s’affiche plus jamais et ne rejoint pas tes sauvegardes.`;
}

/**
 * Ouvre le Grok Build installé par ClipClap (`desktop/src/outils.ts` : outils/<empreinte>/grok dans le dossier de l’app).
 * `grok login` rend la main après la connexion : seul l’écran de Grok Build accepte /privacy.
 */
export const commandeGrok = (o: OS = os) =>
  o === 'windows'
    ? '& (Get-Item "$env:LOCALAPPDATA\\ClipClap\\outils\\*\\grok.exe").FullName'
    : '"$HOME/Library/Application Support/ClipClap/outils/"*/grok';

/** Dernière erreur d’un compte : la phrase du service et sa cause. */
export type Raison = { texte: string; code: CodeErreur };
const verdicts: Record<CodeErreur, Conn> = {
  connexion: 'bad',
  abonnement: 'bad',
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
/** Un réglage ou une offre à revoir ne veut pas dire que le compte manque : il ne remet pas en cause une préparation déjà faite. */
export const compteAbsent = (conn: Conn, raison?: Raison) =>
  conn === 'bad' && !['frais', 'confidentialite', 'abonnement'].includes(raison?.code ?? '');

export type EtatCompte = {
  status: Status;
  label: string;
  /** Ce qui s’est passé et quoi faire. Vide quand l’état suffit. */
  message: string;
  /** Le seul geste utile. Un compte prêt n’en a pas. */
  geste?: 'connecter' | 'reessayer' | 'cle';
};
/** Ce qu’une carte de service affiche. Un service facultatif ne passe jamais pour un problème. */
export function etatCompte(site: Site, conn: Conn, raison?: Raison, facultatif = false): EtatCompte {
  const { texte: err, code } = raison ?? { texte: '', code: undefined };
  const nom = nomCompte(site);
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
  // Un service qui ne sert pas n’a rien à faire réparer.
  if (conn === 'panne' && facultatif) return { status: 'pending', label: 'Non vérifié', message: '', geste: 'reessayer' };
  if (conn === 'panne')
    return {
      status: 'to_recover',
      label: 'Vérification impossible',
      message:
        estPayant(site) && err
          ? err
          : // Les étapes de confidentialité se déplient juste dessous : sans ces mots, une coupure enverrait les suivre pour rien.
            `ClipClap n’a pas pu vérifier ${nom}. ${site === 'grok' ? 'C’est sans doute ta connexion Internet, pas un réglage de confidentialité. Vérifie-la' : 'Vérifie ta connexion Internet'}, puis réessaie.`,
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
  if (code === 'abonnement') return { status: alerte('blocked'), label: 'Offre à vérifier', message: err, geste: 'reessayer' };
  if (code === 'frais' || code === 'confidentialite')
    return {
      status: alerte('blocked'),
      label: 'À régler',
      message:
        code === 'frais'
          ? `Ton compte ${nom} peut entraîner des frais en plus de l’abonnement. Désactive-les sur le site de ${nom}, puis réessaie.`
          : 'Le réglage de confidentialité de Grok bloque les vidéos. Suis les étapes de « Confidentialité de Grok », dans Comptes.',
      geste: 'reessayer',
    };
  return { status: alerte('blocked'), label: facultatif ? 'Non connecté' : 'À connecter', message: '', geste: 'connecter' };
}
