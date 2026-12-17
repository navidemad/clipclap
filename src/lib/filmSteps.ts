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

export const stepOf = (name: (typeof stages)[number]) => stages.indexOf(name);

export function productionStage(clips: boolean, sheets: boolean, images: boolean, approved: boolean) {
  if (clips) return stepOf('Montage');
  if (!sheets) return stepOf('Planches');
  if (!images) return stepOf('Images');
  return stepOf(approved ? 'Vidéos' : 'Validation');
}
