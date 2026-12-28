/* Classes partagées des contrôles (Tailwind, jetons du thème) */
const fieldBase =
  'min-h-10 px-3 py-1 zone:py-2 rounded-control border border-border-field bg-input text-fg placeholder:text-fg-subtle focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25 disabled:bg-disabled-bg disabled:text-disabled-fg disabled:cursor-not-allowed disabled:opacity-100';
export const field = `w-full ${fieldBase}`;
/** Champ à sa largeur naturelle (listes courtes dans une rangée) */
export const fieldInline = fieldBase;
export const card = 'rounded-card border border-border-subtle bg-card p-cartes';
/** Carte d’une liste, avec sa vignette ou deux lignes de texte : même cadre, 12 px de marge */
export const carteListe = 'rounded-card border border-border-subtle bg-card p-bloc';
/** Titre de section posé sur un trait : une section regroupe, seule une carte se manipule (DESIGN.md, section 4) */
export const sectionHead = 'flex flex-wrap items-center gap-3 border-b border-border-subtle pb-3';
/** Ligne d’un volet de l’inspecteur (`<details class="group">`) : le titre, puis un chevron qui pivote à l’ouverture */
export const voletTitre = 'flex cursor-pointer list-none items-center gap-2 text-sm [&::-webkit-details-marker]:hidden';
/** Pastille d’une ligne : 24 px de haut, sans marge verticale. Lui ajouter son fond et sa couleur, et une bordure si elle en a une. */
export const pastille = 'inline-flex min-h-6 w-fit items-center gap-1 rounded-full px-2 text-xs font-semibold whitespace-nowrap';
/** Choix à cocher en forme de puce (`aria-pressed`), dans une rangée `gap-controle` qui passe à la ligne */
export const puce =
  'inline-flex min-h-8 items-center gap-1 rounded-full border border-border-strong bg-card px-3 text-left text-xs font-medium hover:border-accent aria-pressed:border-accent aria-pressed:bg-accent-soft';
/** Lien ou action discrète avec son icône, dans un texte */
export const lienIcone = 'inline-flex min-h-6 items-center gap-1 underline-offset-4 hover:underline';
export const dialogActions = 'flex flex-wrap items-center justify-end gap-3';
export const label = 'grid gap-1 text-xs font-semibold';
export const hint = 'text-xs font-normal text-fg-muted';

export const segmentGroup = 'inline-flex gap-1 rounded-control bg-input p-1 ring-1 ring-border-subtle ring-inset';
export const segment =
  'min-h-8 rounded-md border border-transparent px-3 text-xs font-semibold text-fg-muted hover:text-fg aria-pressed:border-border-strong aria-pressed:bg-card-hover aria-pressed:text-fg';
/** Onglet dans une carte (parties du scénario en cours d’écriture) : même dessin qu’un segment, l’onglet ouvert porte `aria-current="step"`. */
export const onglet =
  'inline-flex min-h-8 items-center gap-1 rounded-md border border-transparent px-3 text-xs font-semibold text-fg-muted hover:text-fg onglet-ouvert:border-border-strong onglet-ouvert:bg-card-hover onglet-ouvert:text-fg';
