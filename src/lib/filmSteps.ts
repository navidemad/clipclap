export const stages = ['Source', 'Personnages', 'Adaptation', 'Scénario', 'Planches', 'Images', 'Vidéos', 'Montage', 'Export'] as const;

/** Les trois temps du film : le bandeau n’en déplie qu’un dans une fenêtre large. */
export const phases = [
  { name: 'Préparer', from: 0, to: 3 },
  { name: 'Produire', from: 4, to: 6 },
  { name: 'Finir', from: 7, to: 8 },
] as const;

export const phaseOf = (step: number) => phases.findIndex((p) => step <= p.to);

/** Étapes terminées d’une phase : tout ce qui précède la dernière étape atteinte. */
export function phaseDone(phase: number, reached: number) {
  const { from, to } = phases[phase];
  return Math.max(0, Math.min(reached, to + 1) - from);
}

type Counted = { group: string; kind: string; out: string };
/** Fichiers prêts sur le total, par étape de production. Une étape sans fichier à créer n’a pas de compteur. */
export function stepCounts(jobs: readonly Counted[], ready: Record<string, unknown>) {
  const rows: [(typeof stages)[number], (j: Counted) => boolean][] = [
    ['Planches', (j) => j.group === 'char'],
    ['Images', (j) => j.group === 'scene' && j.kind === 'image'],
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

/** Repère au-dessus du titre d’étape : la phase, puis l’étape. */
export const stepPath = (step: number) => `${phases[phaseOf(step)].name} · ${stages[step]}`;

/** Titre de l’étape Images tant que ses images attendent la validation. */
export const approvalTitle = 'Valide les images';

/** Ce que l’étape demande, à l’impératif : le titre de l’en-tête d’étape. */
export const stepTitles = [
  'Prépare la source',
  'Choisis tes personnages',
  'Relis l’adaptation',
  'Écriture du scénario',
  'Génère les planches',
  'Génère les images de départ',
  'Génère les vidéos',
  'Règle le montage',
  'Exporte le film',
] as const;

/** En-tête de l’écran Créer : il suit ce que le brouillon attend, pas seulement le numéro de l’étape.
 * Parti d’une idée (`idea`), il n’y a pas de source à adapter : on demande et on relit une histoire. */
export function createHead(
  step: number,
  s: { video: boolean; chat: boolean; writing: boolean; concepts: boolean; resume: boolean; writer: string; idea?: boolean },
) {
  const ask = s.idea ? 'demande une histoire' : 'demande l’adaptation';
  const work = s.idea ? 'ton histoire' : 'l’adaptation';
  if (step === 0) {
    if (s.idea) return { title: 'Décris ton idée', sub: `Une phrase suffit. Choisis comment la développer, puis ${ask}.` };
    return s.video
      ? { title: 'Vérifie la source', sub: 'Relis la transcription et les images clés, puis choisis tes personnages.' }
      : { title: stepTitles[0], sub: `Ajoute la transcription, choisis tes personnages, puis ${ask}.` };
  }
  if (step === 1) return { title: stepTitles[1], sub: `Prends un style dans la bibliothèque ou décris le tien, puis ${ask}.` };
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
