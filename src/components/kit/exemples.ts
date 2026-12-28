import type { StateKey } from '@/lib/states';

export const sections = {
  kAdapt: 'Adaptation',
  kCover: 'Illustration',
  kBrand: 'Marque',
  kColors: 'Couleurs',
  kType: 'Typographie',
  kSpace: 'Espacements et largeurs',
  kProjects: 'Projets et comptes',
  kControls: 'Commandes',
  kBtn: 'Boutons',
  kField: 'Champs',
  kState: 'États',
  kLoading: 'Ouverture des projets',
  kFilm: 'Le film',
  kPills: 'Pastilles et progression',
  kMore: 'Repliables, dialogue, message',
  kTik: 'Aperçu TikTok',
  kEdit: 'Scénario et montage',
};

// Frise d'exemple : le package de démonstration « La Robe Volée »
export const FILM: { title: string; n: number; dur: number; img: StateKey; vid: StateKey; line: string }[] = [
  { title: 'La robe disparue', n: 1, dur: 6, img: 'ready', vid: 'ready', line: 'Ma robe ?! Qui a fait ça ?' },
  { title: 'Le témoin', n: 2, dur: 6, img: 'ready', vid: 'err', line: "Je n'ai rien vu." },
  { title: 'La vérité', n: 3, dur: 10, img: 'blocked', vid: 'todo', line: "C'était toi. Depuis le début." },
];

/** Première réponse d’un scénario, avant une relance. */
export const scenarioRecu = `# HISTOIRE : La Robe Volée
Scènes : 3
## PERSONNAGES DE RÉFÉRENCE
## MAËLLE — Framboise, la mariée trahie
## SCÈNE 1 — La robe disparue — 6 secondes
### PROMPT IMAGE
\`\`\`
Maëlle devant un portant vide.
\`\`\`
### Version normale : 6 s
\`\`\`
RÉPLIQUE 1 — MAËLLE : "Qui a pris ma robe ?"
\`\`\`
`;
