<script lang="ts">
import type { Snippet } from 'svelte';
import { dansLeBandeau } from '@/lib/barreEtape.svelte';

// En-tête d’étape (DESIGN.md, section 4) : ce que l’écran demande, sur une ligne. Le bandeau dit déjà où l’on est,
// et reçoit les actions au bout de sa troisième ligne.
// Pendant un travail en cours, le titre dit le suivi ; l’avancement reste un Notice sous l’en-tête.
let {
  title,
  sub,
  subId,
  id,
  children,
  rappel,
  discret = false,
}: {
  title: string;
  sub?: string;
  /** Pour une action décrite par cette phrase (`aria-describedby`). */
  subId?: string;
  id?: string;
  children?: Snippet;
  /** Message d’une ligne qui peut arriver seul, après la phrase d’aide : rien ne descend sous la souris. */
  rappel?: Snippet;
  /** La production se suit ailleurs : le titre n’est plus que lu, et le rappel rejoint les actions du bandeau. */
  discret?: boolean;
} = $props();
</script>

<div class={discret ? 'sr-only' : 'flex min-h-8 flex-wrap items-center gap-x-3 gap-y-1'}>
  <h2 {id} tabindex="-1" class="text-lg font-semibold">{title}</h2>
  {#if sub}<p id={subId} class="text-sm text-fg-muted">{sub}</p>{/if}
  {#if rappel && !discret}<div class="flex items-center gap-2 text-xs empty:hidden">{@render rappel()}</div>{/if}
  <div class="ml-auto empty:hidden">
    <div {@attach dansLeBandeau} class="flex flex-wrap items-center justify-end gap-2 empty:hidden">{#if rappel && discret}<div class="flex items-center gap-2 text-xs empty:hidden">{@render rappel()}</div>{/if}{@render children?.()}</div>
  </div>
</div>
