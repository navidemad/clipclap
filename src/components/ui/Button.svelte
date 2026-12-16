<script lang="ts">
import Loader2 from '@lucide/svelte/icons/loader-circle';
import type { HTMLButtonAttributes } from 'svelte/elements';

const variants = {
  primary: 'bg-drama hover:brightness-110 text-on-accent font-semibold',
  secondary: 'bg-card hover:bg-card-hover border border-border-strong text-fg',
  ghost: 'bg-transparent hover:bg-white/6 text-fg-muted hover:text-fg',
  'danger-ghost': 'bg-transparent hover:bg-danger/12 text-red-400 hover:text-red-300',
};
let {
  variant = 'secondary',
  size = 'md',
  disabled = false,
  loading = false,
  type = 'button',
  align = 'center',
  fullWidth = false,
  children,
  ...attrs
}: Omit<HTMLButtonAttributes, 'class'> & {
  variant?: keyof typeof variants;
  size?: 'sm' | 'md';
  loading?: boolean;
  align?: 'start' | 'center';
  fullWidth?: boolean;
} = $props();
const inactive = $derived(disabled || loading);
</script>

<button
  {...attrs}
  {type}
  disabled={inactive}
  aria-busy={loading}
  class="inline-flex items-center {align === 'start' ? 'justify-start' : 'justify-center'} gap-2 rounded-control font-medium whitespace-nowrap press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-app
    {fullWidth ? 'w-full' : ''} {size === 'sm' ? 'h-8 px-3 text-xs' : 'h-10 px-4 text-sm'}
    {inactive ? 'bg-disabled-bg text-disabled-fg border border-border-subtle cursor-not-allowed opacity-100 pointer-events-none' : variants[variant]}"
>
  {#if loading}<Loader2 size={16} class="animate-spin" aria-hidden="true" />{/if}
  {@render children?.()}
</button>
