// Une ligne par commande de l'outil Dreamina, dans `journal.log` puis dans le rapport de Debug. Elle doit suffire à comprendre une panne
// chez un créateur dont on n'a pas l'écran : ce qui a été demandé, le code reçu et la forme de la réponse. Le rapport quitte l'ordinateur,
// donc une ligne ne cite ni la consigne, ni un jeton, ni l'identité du compte.

const REPERE = 'Dreamina · ';
/** Champs dont le texte est un mot du contrat de Dreamina. Le texte des autres se remplace par « texte » : il peut venir du créateur. */
const LISIBLES = new Set(['state', 'status', 'model', 'mode', 'flag', 'type', 'code', 'reason', 'resolution', 'ratio', 'values']);
const MOT = /^[\w.:/-]{1,48}$/;

type Objet = Record<string, unknown>;
const objet = (v: unknown): Objet => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Objet) : {});
const liste = (v: unknown) => (Array.isArray(v) ? v.map(objet) : []);
const mot = (v: unknown) => (typeof v === 'string' && MOT.test(v) ? v : typeof v);
const couper = (texte: string, max: number) => (texte.length > max ? `${texte.slice(0, max)}…` : texte);

/** Champs et types d'une réponse, avec les nombres et les mots du contrat. `muet` : réponse sur le compte, rien que les types. */
export function forme(v: unknown, champ = '', muet = false): string {
  if (v === null || typeof v === 'boolean') return String(v);
  if (typeof v === 'number') return muet ? 'nombre' : String(v);
  if (typeof v === 'string') return !muet && LISIBLES.has(champ) && MOT.test(v) ? v : 'texte';
  if (Array.isArray(v)) {
    const vus = v.slice(0, 6).map((x) => forme(x, champ, muet));
    return `[${vus.join(',')}${v.length > vus.length ? `,… ${v.length}` : ''}]`;
  }
  return `{${Object.entries(objet(v))
    .map(([k, x]) => `${k}:${forme(x, k, muet)}`)
    .join(',')}}`;
}

/** Modèles du compte, puis les options du modèle demandé : un nom ou une option qui a changé doit se lire ici. */
function catalogue(items: unknown, modele: string) {
  const modeles = liste(items);
  const noms = modeles.map(
    (m) =>
      `${mot(m.model)}[${liste(m.modes)
        .map((x) => mot(x.name))
        .join(' ')}]`,
  );
  const modes = liste(modeles.find((m) => m.model === modele)?.modes);
  return `${noms.join(' ') || 'aucun modèle'} · ${modele} ${modes.map((x) => `${mot(x.name)} ${forme(x.flags)}`).join(' ') || 'absent'}`;
}

/** Phrases d'erreur de Dreamina, où qu'elles soient : une vidéo refusée dans un lot rend la sienne au milieu d'une réponse réussie. */
function phrases(v: unknown, erreur = false): string[] {
  if (Array.isArray(v)) return v.flatMap((x) => phrases(x, erreur));
  return Object.entries(objet(v)).flatMap(([k, x]) =>
    typeof x === 'string'
      ? erreur && (k === 'message' || k === 'detail')
        ? [x]
        : []
      : phrases(x, erreur || k === 'error' || k === 'diagnostics'),
  );
}

/** Message de Dreamina sans ce que ClipClap lui a envoyé, ni ce qu'il cite entre guillemets. */
function sansValeurs(message: string, args: string[]) {
  const envoyes = args.slice(2).filter((a) => a.length > 5 && !a.startsWith('--'));
  return envoyes
    .reduce((t, a) => t.replaceAll(a, '…'), message)
    .replace(/"[^"]*"|“[^”]*”|`[^`]*`|'[^']*'/g, '…')
    .replace(/\s+/g, ' ');
}

export type Execution = {
  sortie: number | 'coupe';
  /** Pourquoi l'outil n'a pas rendu de code : délai, programme absent ou bloqué. */
  cause?: string;
  ms: number;
  /** Réponse entière de l'outil, vide si rien ne se lit. */
  recu: Objet;
};
export function ligneCommande(args: string[], { sortie, cause, ms, recu }: Execution, modele: string) {
  const nom = args.slice(0, 2).join(' ');
  const erreur = objet(recu.error);
  const contenu = [recu.data, recu.partialData].find((x) => Object.keys(objet(x)).length);
  const { requestId, invocationId } = objet(recu.meta);
  const dites = phrases(recu).join(' / ');
  return (
    REPERE +
    [
      nom,
      sortie === 0 ? 'ok' : `sortie ${sortie}${cause ? ` (${cause})` : ''}`,
      `${(ms / 1000).toFixed(1).replace('.', ',')} s`,
      recu.error && `erreur ${forme(erreur.code, 'code')} ${forme(erreur.reason, 'reason')}`,
      dites && couper(sansValeurs(dites, args), 400),
      !Object.keys(recu).length && 'réponse illisible',
      contenu &&
        (nom === 'model ls' ? couper(catalogue(objet(contenu).items, modele), 1200) : couper(forme(contenu, '', args[0] === 'auth'), 400)),
      // Le support de Dreamina les demande. Le rapport les masque, `journal.log` les garde.
      sortie !== 0 && [requestId, invocationId].some(Boolean) && `requête ${[requestId, invocationId].filter(Boolean).map(mot).join(' ')}`,
    ]
      .filter(Boolean)
      .join(' · ')
  );
}
export const ligneOutil = (message: string) => `${REPERE}outil non installé · ${couper(message.replace(/\s+/g, ' '), 200)}`;

/** Les dernières lignes de Dreamina dans `journal.log`, de la plus ancienne à la plus récente. Rien d'autre du fichier ne sort. */
export const lignesDreamina = (journal: string, nombre = 60) =>
  journal
    .split('\n')
    .filter((l) => /^\[[^\]]+\] \[\w+\]\s+Dreamina · /.test(l))
    .slice(-nombre);
