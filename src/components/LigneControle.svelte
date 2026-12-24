<script lang="ts">
import type { Snippet } from 'svelte';
import type { Controle } from '@/lib/controles';
import EtatControle from './EtatControle.svelte';

// Une ligne de « À vérifier » : l’état à gauche, son action à droite. L’action reçoit l’id du texte qui la décrit.
let { controle, detail, action }: { controle: Controle; detail?: Snippet; action?: Snippet<[string]> } = $props();
const id = $props.id();
</script>
<div class="flex min-h-12 items-center gap-3 border-b border-border-subtle py-2 text-sm">
  <div {id} class="grid min-w-0 flex-1 gap-0.5 wrap-anywhere">
    <div role="status"><EtatControle {controle} /></div>
    {#if detail}<div class="pl-6 text-xs text-fg-muted empty:hidden">{@render detail()}</div>{/if}
  </div>
  {#if action}<div class="shrink-0">{@render action(id)}</div>{/if}
</div>
