/* Classes partagées des contrôles (Tailwind, jetons du thème) */
const base =
  'inline-flex items-center justify-center gap-2 min-h-11 px-4 rounded-md border font-semibold text-sm press disabled:bg-disabled-bg disabled:text-disabled-fg disabled:border-border-subtle disabled:cursor-not-allowed disabled:pointer-events-none';
export const btn = `${base} border-border-strong bg-transparent text-fg hover:border-link`;
export const btnPri = `${base} border-transparent enabled:bg-drama text-on-accent enabled:hover:brightness-110`;
export const btnQuiet = `${base} border-transparent bg-transparent text-fg-muted hover:text-fg`;
export const btnSm = 'min-h-9 px-3 text-xs';
const fieldBase =
  'min-h-11 px-3 py-2 rounded-control border border-border-strong bg-input text-fg placeholder:text-fg-subtle focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25';
export const field = `w-full ${fieldBase}`;
/** Champ à sa largeur naturelle (listes courtes dans une rangée) */
export const fieldInline = fieldBase;
export const card = 'rounded-card border border-border-subtle bg-card p-5';
export const label = 'grid gap-1.5 text-xs font-semibold';
export const hint = 'text-xs font-normal text-fg-muted';

export const segmentGroup = 'inline-flex gap-1 rounded-control border border-border-subtle bg-input p-1';
export const segment =
  'min-h-8 rounded-md border border-transparent px-3 text-xs font-semibold text-fg-muted hover:text-fg aria-pressed:border-border-strong aria-pressed:bg-card-hover aria-pressed:text-fg';
