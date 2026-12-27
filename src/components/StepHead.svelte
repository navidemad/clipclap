<script lang="ts">
import type { Snippet } from 'svelte';

// En-tête d’étape (DESIGN.md, section 4) : où l’on est, ce que l’étape demande, et à droite la seule action principale.
// Pendant un travail en cours, le titre dit le suivi ; l’avancement reste un Notice sous l’en-tête.
let {
  path,
  title,
  sub,
  id,
  children,
  extra,
}: { path: string; title: string; sub?: string; id?: string; children?: Snippet; extra?: Snippet } = $props();
</script>

<div class="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-border-subtle pb-bloc">
  <div class="grid min-w-64 flex-1 gap-1">
    <p class="text-xs text-fg-muted">{path}</p>
    <h2 {id} tabindex="-1" class="text-xl font-semibold">{title}</h2>
    {#if sub}<p class="text-sm text-fg-muted">{sub}</p>{/if}
  </div>
  {#if children}<div class="flex shrink-0 flex-wrap items-center justify-end gap-2 empty:hidden">{@render children()}</div>{/if}
  {#if extra}<div class="basis-full empty:hidden">{@render extra()}</div>{/if}
</div>
