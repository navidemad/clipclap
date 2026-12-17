export const stages = [
  'Source',
  'Personnages',
  'Adaptation',
  'Scénario',
  'Planches',
  'Images',
  'Validation',
  'Vidéos',
  'Montage',
  'Export',
] as const;

/** Les trois temps du film : le bandeau n’en déplie qu’un dans une fenêtre large. */
export const phases = [
  { name: 'Préparer', from: 0, to: 3 },
  { name: 'Produire', from: 4, to: 7 },
  { name: 'Finir', from: 8, to: 9 },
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
  if (!images) return stepOf('Images');
  return stepOf(approved ? 'Vidéos' : 'Validation');
}
