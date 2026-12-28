/* Libellés et navigation sans état : testables sans Svelte ni Chrome. */
import { cap } from './parse';
import type { CodeErreur } from './platform/contrat';

/** Nom d'une référence tel que le package l'écrit. La clé interne (char:MAELLE) est sans accents :
    on reprend le nom de la planche qui la produit, et on ne retombe sur la clé que pour une
    planche d'une partie précédente, absente de ce package. */
export function refLabel(r: string, jobs: { out: string; name?: string }[]) {
  if (r === 'affiche') return 'Affiche de la série';
  if (!r.startsWith('char:')) return `décor scène ${r.slice(6)}`;
  return jobs.find((j) => j.out === r)?.name || cap(r.slice(5));
}

/** Type de fichier produit : il choisit l’icône d’un groupe dans la file de production. */
export type TypeFichier = 'planche' | 'image' | 'video' | 'miniature';
type Fichier = {
  group: 'char' | 'scene' | 'mini';
  kind: 'image' | 'video';
  n?: number;
  name?: string;
  proposition?: number;
  label: string;
};
const GROUPES: { type: TypeFichier; nom: string }[] = [
  { type: 'planche', nom: 'Planches' },
  { type: 'image', nom: 'Images de départ' },
  { type: 'video', nom: 'Vidéos' },
  { type: 'miniature', nom: 'Miniatures' },
];
const typeFichier = (j: Fichier): TypeFichier =>
  j.group === 'char' ? 'planche' : j.group === 'mini' ? 'miniature' : j.kind === 'video' ? 'video' : 'image';
/** Nom court d’un fichier sous l’icône de son type : « S3 » pour la scène 3, « M2 » pour la proposition 2, le prénom pour une planche. */
export function sigleFichier(j: Fichier) {
  if (j.group === 'char') return j.name || j.label;
  if (j.group === 'mini') return j.proposition ? `M${j.proposition}` : 'Miniature';
  return `S${j.n}`;
}
/** Fichiers d’un lot rangés par type. Sans ce rangement, « S1 » désignerait à la fois une image et une vidéo. */
export const fichiersParType = <T extends Fichier>(taches: T[]) =>
  GROUPES.map((g) => ({ ...g, taches: taches.filter((j) => typeFichier(j) === g.type) })).filter((g) => g.taches.length);

/** `short` : le même geste en quelques mots, pour une ligne de « À régler » */
export type Remedy = { label: string; short?: string } & (
  | { action: 'help'; target: 'limites' | 'account' | 'tGrok' | 'tHiggsfield' }
  | { action: 'collect' }
  | { action: 'retry' }
  | { action: 'connect' }
);
export function recoveryLabel(kind: 'image' | 'video', failed?: boolean) {
  if (failed) return 'Chercher à nouveau';
  return kind === 'video' ? 'Récupérer la vidéo' : 'Récupérer l’image';
}
export function discardLabel(kind: 'image' | 'video') {
  return kind === 'video' ? 'Abandonner la demande de vidéo' : 'Abandonner la demande d’image';
}
/** La récupération est prioritaire. Une erreur sur une demande envoyée ne justifie jamais un nouvel envoi. */
export function remedies(code: CodeErreur, site: string, pending = false, verified = false, nomDuCompte = site): Remedy[] {
  const recuperer: Remedy[] = pending ? [{ label: `Récupérer le résultat de ${site}`, short: 'Récupérer', action: 'collect' }] : [];
  const relancer: Remedy[] = pending ? [] : [{ label: 'Réessayer', action: 'retry' }];
  const compte: Remedy = { label: `Voir le compte ${nomDuCompte}`, action: 'help', target: 'account' };
  const cle: Remedy = { label: 'Voir la clé Higgsfield', action: 'help', target: 'tHiggsfield' };
  // Un code ajouté au contrat sans geste ici ne compile pas.
  const gestes: Record<CodeErreur, Remedy[]> = {
    connexion: verified ? relancer : [{ label: `Reconnecter ${nomDuCompte}`, action: 'connect' }],
    abonnement: [compte],
    cle: [cle, ...relancer],
    cle_absente: [cle, ...relancer],
    quota: [{ label: 'Comprendre la limite', action: 'help', target: 'limites' }],
    frais: [compte],
    confidentialite: [{ label: 'Voir les options de Grok', action: 'help', target: 'tGrok' }],
    delai: relancer,
    liaison: [compte],
    panne: relancer,
  };
  return [...recuperer, ...gestes[code]];
}

/** Où en est un film, en une ligne de la liste des projets : de quoi retrouver le bon le lendemain */
export function projectStatus(p: { videos: number; ready: number; problems: number; exported: boolean; film?: boolean }): string {
  const count = `${p.ready} vidéo${p.ready > 1 ? 's' : ''} sur ${p.videos}`;
  if (p.problems) return `À régler · ${count}`;
  if (p.videos && p.ready === p.videos) return p.film ? 'Film prêt' : p.exported ? 'Montage préparé' : 'Vidéos prêtes · montage à préparer';
  return `Production · ${count}`;
}

export type ProjectStage = {
  /** Ce que le projet attend : un geste de l'utilisateur, la fin d'un travail du Studio, ou plus rien */
  group: 'todo' | 'run' | 'done';
  tone: 'bad' | 'warn' | 'ok' | 'run' | 'wait';
  /** Vidéos prêtes sur le total (« 3/7 »), quand la ligne d'état les donne */
  count?: string;
};
const WORKING = ['En attente', 'En production', 'Pause demandée', 'Arrêt en cours'];

/** L'état d'un projet lu depuis sa ligne de la liste, seul endroit où ces libellés sont interprétés.
    Un film à régler ou un package à importer attend l'utilisateur : il ne doit jamais passer pour terminé. */
export function projectStage(status: string): ProjectStage {
  const short = status.split(' · ')[0];
  const videos = status.match(/(\d+) vidéos? sur (\d+)/);
  const count = videos ? { count: `${videos[1]}/${videos[2]}` } : {};
  if (short === 'À régler') return { group: 'todo', tone: 'bad', ...count };
  if (short.endsWith('…') || WORKING.includes(short)) return { group: 'run', tone: 'run', ...count };
  if (short === 'Package à importer') return { group: 'todo', tone: 'warn' };
  if (short === 'Vidéos prêtes') return { group: 'todo', tone: 'ok' };
  if (short === 'Film prêt' || short === 'Montage préparé' || short === 'Package généré') return { group: 'done', tone: 'ok' };
  return { group: 'todo', tone: 'wait', ...count };
}

/** Le prochain geste du créateur, écrit sur la carte du projet. */
export function prochaineAction(status: string, publie = false): string {
  const [short, ...suite] = status.split(' · ');
  const { group } = projectStage(status);
  if (group === 'run') return 'ClipClap travaille, rien à faire';
  // Monté ailleurs avec les scripts, un film publié n’a pas de MP4 dans ClipClap : lui en réclamer un n’aurait pas de sens.
  if (publie && group === 'done') return '';
  const gestes: Record<string, string> = {
    'À régler': 'Ouvre le film pour débloquer la production',
    'Vidéos prêtes': 'Prépare le montage',
    'Montage préparé': 'Crée le MP4 du film',
    'Film prêt': 'Regarde-le, puis publie-le sur TikTok',
    'Package à importer': 'Importe le scénario',
    'Package généré': '',
    'Concept à choisir': 'Choisis un concept',
    Production: 'Continue les images et les vidéos',
  };
  return gestes[short] ?? ({ 'proposition à relire': 'Relis la proposition' }[suite[0]] || 'Demande l’adaptation');
}

export const GROUPS = [
  ['todo', 'À toi de jouer'],
  ['run', 'En cours'],
  ['done', 'Terminés'],
] as const;

/** Range les projets par ce qu'ils attendent : ce qui demande un geste d'abord, les films finis en dernier.
    L'ordre d'origine (le plus récent d'abord) est gardé dans chaque groupe, et un groupe vide disparaît. */
export function groupProjects<T>(rows: T[], groupOf: (row: T) => ProjectStage['group']) {
  return GROUPS.map(([id, label]) => ({ id, label, rows: rows.filter((r) => groupOf(r) === id) })).filter((g) => g.rows.length);
}

/** L'image qui représente un film : sa miniature, sinon une planche. L'ordre alphabétique donne la même planche
    que le film soit ouvert (ordre du scénario) ou lu dans la liste (ordre du stockage). */
export { imageDuFilm } from './catalogue';

/** Les films montrés dans le rail : ce qui tourne, ce qui est bloqué, puis les plus récents.
    Le film ouvert garde une place, même ancien. `limit` suit la hauteur disponible. */
export function filmsDuRail<T>(rows: T[], toneOf: (row: T) => ProjectStage['tone'], isCurrent: (row: T) => boolean, limit: number): T[] {
  if (limit < 1) return [];
  const rang = (row: T) => ({ run: 0, bad: 1, warn: 2, ok: 2, wait: 2 })[toneOf(row)];
  const tries = [...rows].sort((a, b) => rang(a) - rang(b));
  const ouvert = tries.slice(limit).find(isCurrent);
  return ouvert ? [...tries.slice(0, limit - 1), ouvert] : tries.slice(0, limit);
}

type LigneRail = { p: { key: string; brouillon?: string }; status: string };
/** Valider le scénario garde le brouillon d'origine : tant que son film existe, le même projet se lirait deux fois.
    Il revient s'il est ouvert, retravaillé ou si son film est supprimé. */
export function sansDoublons<T extends LigneRail>(rows: T[], current = ''): T[] {
  const produits = new Set(rows.map((r) => r.p.brouillon));
  return rows.filter((r) => r.p.key === current || !(r.status === 'Package généré' && produits.has(r.p.key)));
}
/** Les films du rail en deux sections : le scénario validé a créé un film à produire, le reste s'adapte encore.
    `places` donne le nombre de films qui tiennent sous un nombre d'intitulés. */
export function sectionsDuRail<T extends LigneRail>(rows: T[], current: string, places: (sections: number) => number) {
  const visibles = sansDoublons(rows, current);
  const ranger = (n: number) => {
    const films = filmsDuRail(
      visibles,
      (r) => projectStage(r.status).tone,
      (r) => r.p.key === current,
      places(n),
    );
    const produit = (r: T) => r.p.key.startsWith('pkg:');
    return [
      { label: 'Productions', rows: films.filter(produit) },
      { label: 'Adaptations', rows: films.filter((r) => !produit(r)) },
    ].filter((s) => s.rows.length);
  };
  const sections = ranger(1);
  return sections.length > 1 ? ranger(2) : sections;
}

const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Recherche d'un projet par son titre : sans tenir compte des accents ni des majuscules,
    pour retrouver « Pastèque » en tapant « pasteque ». Une recherche vide garde tout. */
export function matchesProject(title: string, query: string): boolean {
  return plain(title).includes(plain(query.trim()));
}

/** Ce qui reste à la fin d’une étape. Une tâche en échec se corrige, une tâche jamais partie attend seulement :
    les compter ensemble ferait croire que tout est à refaire, et à repayer. */
export function bilanEtape(restantes: { label: string; kind: 'image' | 'video'; echec: boolean }[]) {
  const nom = (n: number) => `${n} ${restantes[0]?.kind === 'video' ? 'vidéo' : 'image'}${n > 1 ? 's' : ''}`;
  const echecs = restantes.filter((r) => r.echec);
  const attente = restantes.length - echecs.length;
  return [
    echecs.length === 1 ? `${echecs[0].label} : à corriger` : echecs.length ? `${nom(echecs.length)} à corriger` : '',
    attente ? `${nom(attente)} en attente` : '',
  ]
    .filter(Boolean)
    .join(', ');
}

/** Peut-on laisser tourner ? Une phrase qui répond avant le détail : ce qui avance seul, ce qui attend l'utilisateur. */
export function verdict(running: boolean, current: string[], problems: number): string {
  const n = `${problems} ${problems > 1 ? 'tâches attendent' : 'tâche attend'} ton intervention`;
  const now = current.length ? ` En cours : ${current.join(' ; ')}.` : '';
  if (running) {
    if (problems) return `Production partielle : ${n}, le reste continue.${now}`;
    return current.length ? `Tu peux laisser tourner.${now}` : 'Tu peux laisser tourner : la prochaine tâche démarre.';
  }
  // « Prêt à lancer » à côté d'un échec ferait croire que tout va bien
  if (!problems) return 'Prêt à lancer.';
  return `Production à l'arrêt : ${n}.`;
}

const miniatures = (n: number) => (n > 1 ? `${n} miniatures au choix` : n ? 'la miniature' : '');

export function imageBatchLabel(jobs: { group: string; kind: string; out: string }[], ready: Record<string, boolean>) {
  const missing = jobs.filter((j) => j.kind === 'image' && j.group !== 'char' && !ready[j.out]);
  const count = missing.filter((j) => j.group === 'scene').length;
  const minis = miniatures(missing.length - count);
  if (!count) return `Générer ${minis || 'la miniature'}`;
  return `Générer ${count} image${count > 1 ? 's' : ''}${minis && ` et ${minis}`}`;
}

/** Le lot de vidéos, sans parler de « dernière » quand le film n'en a qu'une */
export function videoBatchLabel(restantes: number, total: number) {
  if (total === 1) return 'Générer la vidéo';
  if (restantes === 1) return 'Générer la dernière vidéo';
  return `Générer les ${restantes} vidéos${restantes < total ? ' restantes' : ''}`;
}

/** Ce qu'il reste à produire, en clair, au lieu d'un numéro d'étape qui ignore le travail fait à la main */
export function remaining(jobs: { group: string; kind: string; out: string }[], ready: Record<string, boolean>): string {
  const left = (f: (j: { group: string; kind: string }) => boolean) => jobs.filter((j) => f(j) && !ready[j.out]).length;
  const n = (k: number, one: string, many: string) => (k ? `${k} ${k > 1 ? many : one}` : '');
  const parts = [
    n(
      left((j) => j.group === 'char'),
      'planche',
      'planches',
    ),
    n(
      left((j) => j.group === 'scene' && j.kind === 'image'),
      'image de départ',
      'images de départ',
    ),
    n(
      left((j) => j.kind === 'video'),
      'vidéo',
      'vidéos',
    ),
    miniatures(left((j) => j.group === 'mini')),
  ].filter(Boolean);
  if (!parts.length) return '';
  return `Il reste ${parts.length > 1 ? `${parts.slice(0, -1).join(', ')} et ${parts.at(-1)}` : parts[0]}`;
}

/** Tâches à régler, regroupées par cause : une tâche bloquée par une autre en échec n'est pas un second problème,
    elle se débloque quand la première est réglée. */
/** Badge du bandeau : il reste visible à toutes les étapes du film, montage compris. */
export function aRegler(n: number) {
  if (!n) return undefined;
  return { label: `${n} à régler`, aria: `${n} ${n > 1 ? 'tâches attendent' : 'tâche attend'} ton intervention · Voir la première` };
}

type EtatTache = { st?: string; err?: string; code?: CodeErreur; pendingResult?: boolean };
export function problemGroups<J extends { id: string; out: string; refs: string[] }>(
  jobs: J[],
  ready: Record<string, boolean>,
  st: (j: J) => EtatTache,
): { job: J; state: EtatTache; waiting: J[] }[] {
  const bad = jobs.filter((j) => {
    const state = st(j);
    return (state.st === 'err' && state.pendingResult) || (!ready[j.out] && ['err', 'blocked'].includes(state.st || ''));
  });
  const byOut = new Map(bad.map((j) => [j.out, j]));
  // Mémoriser chaque chemin une fois. Dans un cycle, chaque scène reste une entrée accessible.
  const causes = new Map<string, J>();
  for (const start of bad) {
    const path = new Set<J>();
    let current = start;
    while (!causes.has(current.id)) {
      if (path.has(current)) {
        let cycle = false;
        for (const j of path) {
          if (j === current) cycle = true;
          if (cycle) causes.set(j.id, j);
        }
        break;
      }
      path.add(current);
      if (st(current).st !== 'blocked') break;
      const parent = current.refs.map((r) => byOut.get(r)).find((p) => p && p.id !== current.id);
      if (!parent) break;
      current = parent;
    }
    const root = causes.get(current.id) ?? current;
    for (const j of path) if (!causes.has(j.id)) causes.set(j.id, root);
  }
  const cause = (j: J) => causes.get(j.id) ?? j;
  const groups = new Map<string, { job: J; state: EtatTache; waiting: J[] }>();
  for (const j of bad) if (cause(j).id === j.id) groups.set(j.id, { job: j, state: st(j), waiting: [] });
  for (const j of bad) {
    const c = cause(j);
    if (c.id !== j.id) groups.get(c.id)?.waiting.push(j);
  }
  return [...groups.values()];
}
