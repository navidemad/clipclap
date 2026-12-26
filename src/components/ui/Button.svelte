<script lang="ts">
import Loader2 from '@lucide/svelte/icons/loader-circle';
import type { HTMLButtonAttributes } from 'svelte/elements';

const variants = {
  primary: 'bg-drama hover:brightness-110 text-on-accent font-semibold',
  secondary: 'bg-card hover:bg-card-hover border border-border-strong text-fg',
  // Création dans le panneau Projets : contour lilas et halo, le dégradé reste à l'action de l'écran
  halo: 'bg-accent/12 hover:bg-accent/20 border border-link text-link shadow-halo',
  ghost: 'bg-transparent hover:bg-fg/6 text-fg-muted hover:text-fg',
  danger: 'bg-card hover:bg-danger-soft border border-border-strong text-danger',
  'danger-ghost': 'bg-transparent hover:bg-danger/12 text-danger hover:text-danger-fg',
};
let {
  variant = 'secondary',
  size = 'md',
  disabled = false,
  loading = false,
  type = 'button',
  align = 'center',
  fullWidth = false,
  class: place = '',
  children,
  ...attrs
}: Omit<HTMLButtonAttributes, 'class'> & {
  variant?: keyof typeof variants;
  /** `rail` et `ligne` : une commande de la barre latérale, réduite ou large */
  size?: 'sm' | 'md' | 'rail' | 'ligne';
  loading?: boolean;
  align?: 'start' | 'center';
  fullWidth?: boolean;
  /** Placement dans le parent seulement (`ml-auto`, `shrink-0`, `justify-self-start`) : test/design.test.js refuse le reste */
  class?: string;
} = $props();
const inactive = $derived(disabled || loading);
</script>

<button
  {...attrs}
  {type}
  disabled={inactive}
  aria-busy={loading}
  class="inline-flex items-center {align === 'start' || size === 'ligne' ? 'justify-start' : 'justify-center'} {size === 'rail' ? 'gap-1' : size === 'ligne' ? 'gap-3' : 'gap-2'} rounded-control font-medium whitespace-nowrap press current:bg-accent/12 current:text-link {place}
    {fullWidth ? 'w-full' : ''} {size === 'rail' ? 'h-15 w-20 shrink-0 flex-col text-xs' : size === 'ligne' ? 'h-10 w-full shrink-0 px-3 text-sm' : size === 'sm' ? 'h-8 px-3 text-xs' : 'h-10 px-4 text-sm'}
    {inactive ? (variant==='ghost'||variant==='danger-ghost' ? 'text-disabled-fg bg-transparent border border-dashed border-border-strong cursor-not-allowed' : 'bg-disabled-bg text-disabled-fg border border-border-subtle cursor-not-allowed opacity-100') : variants[variant]}"
>
  {#if loading}<Loader2 size={16} class="animate-spin" aria-hidden="true" />{/if}
  {@render children?.()}
</button>
