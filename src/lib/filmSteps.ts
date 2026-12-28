export const stages = [
  'Source',
  'Personnages',
  'Adaptation',
  'Scénario',
  'Planches',
  'Images',
  'Miniature',
  'Vidéos',
  'Montage',
  'Export',
  'Publication sur TikTok',
] as const;

/** Les cinq étapes du film. Les anciennes étapes (`stages`) en deviennent les onglets : elles gardent leur écran. */
export const etapes = [
  { name: 'Source', from: 0, to: 0 },
  { name: 'Histoire', from: 1, to: 3 },
  { name: 'Visuels', from: 4, to: 6 },
  { name: 'Animation', from: 7, to: 7 },
  { name: 'Montage', from: 8, to: 10 },
] as const;

export const etapeOf = (step: number) => etapes.findIndex((e) => step <= e.to);

/** Onglet ouvert par un clic sur une étape : son dernier onglet atteint, là où le travail s’est arrêté.
 * La miniature n’est jamais le travail en cours : Visuels rouvre les images. Une fois le MP4 créé, Montage rouvre la publication, où il se regarde. */
export function ongletOf(etape: number, reached: number) {
  const { from, to } = etapes[etape];
  const i = Math.max(from, Math.min(reached, to));
  return stages[i] === 'Miniature' ? i - 1 : i;
}

/** Étape atteinte affichée par le bandeau : un MP4 vérifié termine le montage, la dernière étape. */
export const etapeAtteinte = (onglet: number, filmPret: boolean) => (filmPret && onglet >= stepOf('Export') ? stages.length : onglet);

/** Un onglet s’ouvre une fois atteint. La miniature se règle dès que les visuels commencent, avant ses images. */
export function ongletOuvert(i: number, reached: number) {
  return i <= reached || (stages[i] === 'Miniature' && reached >= etapes[etapeOf(i)].from);
}

/** Partie d’une étape, sur la troisième ligne du bandeau. */
export interface Onglet {
  /** Ce que l’écran ouvre : un onglet de `stages`, ou un écran de la création. */
  cle: number | string;
  nom: string;
  ici: boolean;
  ouvert: boolean;
  /** Pourquoi elle ne s’ouvre pas encore. */
  raison?: string;
  fait?: boolean;
  /** Partie dépassée où il reste quelque chose à regarder : « ! » à la place de la coche. */
  verifier?: boolean;
  compte?: string;
  /** Un trait la sépare de la précédente. */
  separe?: boolean;
}

/** Nom de l’étape lue d’une seule page : Source, Histoire, ou les visuels une fois validés. Sans nom, elle garde ses onglets. */
export function pageDuFilm(selected: number, { studio, validees }: { studio: boolean; validees: boolean }) {
  if (studio) return validees ? 'Miniature' : undefined;
  if (selected < stepOf('Planches')) return selected === stepOf('Source') ? 'Source du film' : 'Histoire du film';
  return validees && selected <= stepOf('Miniature') ? 'Tous les visuels' : undefined;
}

/** Parties de l’étape ouverte dans un film. `page` : l’étape se relit sur une seule page, qui porte ce nom. */
export function ongletsDuFilm(
  current: number,
  reached: number,
  { counts = {}, aVerifier, page }: { counts?: Record<number, string>; aVerifier?: number; page?: string } = {},
): Onglet[] {
  if (page) return [{ cle: current, nom: page, ici: true, ouvert: true }];
  const { from, to } = etapes[etapeOf(current)];
  return stages.slice(from, to + 1).map((nom, k) => {
    const i = from + k;
    // La coche dit ce qui est fait, pas ce qui est ouvert. La miniature n’est jamais un travail en cours : elle n’en a pas.
    const fait = i < reached && nom !== 'Miniature';
    return {
      cle: i,
      nom,
      ici: i === current,
      ouvert: ongletOuvert(i, reached),
      fait,
      verifier: fait && i === aVerifier,
      compte: counts[i],
    };
  });
}

/** Compteur d’une étape : la somme de ses onglets (Visuels = planches et images). */
export function etapeCounts(counts: Record<number, string>) {
  const out: Record<number, string> = {};
  etapes.forEach(({ from, to }, e) => {
    let done = 0;
    let total = 0;
    for (let i = from; i <= to; i++) {
      const [d, t] = (counts[i] ?? '').split('/').map(Number);
      if (t) {
        done += d;
        total += t;
      }
    }
    if (total) out[e] = `${done}/${total}`;
  });
  return out;
}

type Counted = { group: string; kind: string; out: string };
/** Fichiers prêts sur le total, par étape de production. Une étape sans fichier à créer n’a pas de compteur.
 * La miniature a le sien : Visuels compte ainsi tout ce que le créateur valide. */
export function stepCounts(jobs: readonly Counted[], ready: Record<string, unknown>) {
  const rows: [(typeof stages)[number], (j: Counted) => boolean][] = [
    ['Planches', (j) => j.group === 'char'],
    ['Images', (j) => j.group === 'scene' && j.kind === 'image'],
    ['Miniature', (j) => j.group === 'mini'],
    ['Vidéos', (j) => j.kind === 'video'],
  ];
  const counts: Record<number, string> = {};
  for (const [name, match] of rows) {
    const list = jobs.filter(match);
    if (list.length) counts[stepOf(name)] = `${list.filter((j) => ready[j.out]).length}/${list.length}`;
  }
  return counts;
}

export const stepOf = (name: (typeof stages)[number]) => stages.indexOf(name);

export function productionStage(clips: boolean, sheets: boolean, images: boolean, approved: boolean) {
  if (clips) return stepOf('Montage');
  if (!sheets) return stepOf('Planches');
  // La validation des images se fait dans l’étape Images, en galerie : elle n’ouvre pas d’étape à part.
  return stepOf(images && approved ? 'Vidéos' : 'Images');
}

/** Une image du film ou une miniature est reçue, demandée ou en échec : l’étape Images a commencé, les planches ne retiennent plus personne. */
export const imagesCommencees = (
  jobs: readonly { id: string; group: string; out: string }[],
  ready: Record<string, unknown>,
  suivi: Record<string, { st?: string } | undefined>,
) => jobs.some((j) => j.group !== 'char' && (!!ready[j.out] || !!suivi[j.id]?.st));

/** Bouton qui ramène au travail en cours. Il ne lance rien, il change d’étape : il nomme donc l’endroit où il mène.
 * `step` vient de `productionStage` ; `aValider` : les images attendent leur accord. */
export function libelleRetour(step: number, aValider = false) {
  if (step >= stepOf('Montage')) return 'Retour au montage';
  if (step === stepOf('Vidéos')) return 'Retour aux vidéos';
  if (step === stepOf('Planches')) return 'Retour aux planches';
  return aValider ? 'Retour aux images à valider' : 'Retour aux images';
}

/** Titre de l’étape Images tant que ses images attendent la validation. */
export const approvalTitle = 'Valide les images';
/** Titre de l’étape Images quand il ne manque plus que la miniature. */
export const imagesPretes = 'Tes images sont prêtes';
/** Bouton qui ouvre l’étape suivante, sans rien générer. `propositions` : affiches à départager. */
export const passerMiniature = (propositions: number) => (propositions ? 'Passer aux miniatures' : 'Passer à la miniature');

/** Étape Animation une fois toutes les vidéos reçues : on y revient pour regarder et retoucher, plus pour générer. */
export const videosPretes = {
  title: 'Tes vidéos sont prêtes',
  sub: 'Choisis une scène pour la retoucher. Les sous-titres se règlent au montage, la musique à la publication.',
};

/** Ce que l’étape demande, à l’impératif : le titre de l’en-tête d’étape. */
export const stepTitles = [
  'Prépare la source',
  'Choisis tes personnages',
  'Relis l’adaptation',
  'Écriture du scénario',
  'Génère les planches',
  'Génère les images de départ',
  'Règle la miniature',
  'Génère les vidéos',
  'Vérifie le montage',
  'Exporte le film',
  'Publie ton film sur TikTok',
] as const;

/** En-tête de la proposition puis du scénario : il suit ce que le brouillon attend, pas seulement le numéro de l’étape.
 * Les écrans d’avant la demande ont le leur (`enTete`, creation.ts). Parti d’une idée (`idea`), on relit une histoire. */
export function createHead(
  step: number,
  s: { chat: boolean; writing: boolean; concepts: boolean; resume: boolean; writer: string; idea?: boolean },
) {
  const work = s.idea ? 'ton histoire' : 'l’adaptation';
  if (step === 2) {
    if (!s.chat) return { title: `${s.writer} prépare ${work}`, sub: '' };
    if (s.concepts) return { title: 'Choisis un concept', sub: `${s.writer} écrira les scènes de l’idée choisie avant ta validation.` };
    return {
      title: s.idea ? 'Relis ton histoire' : stepTitles[2],
      sub: 'Demande des changements si besoin, puis valide pour écrire le scénario.',
    };
  }
  if (s.resume && !s.writing) return { title: 'Reprends l’import du scénario', sub: '' };
  return { title: `${s.writer} écrit le scénario`, sub: 'Aucune image n’est générée pendant l’écriture.' };
}
