<script lang="ts">
import Gauge from '@lucide/svelte/icons/gauge';
import Share2 from '@lucide/svelte/icons/share-2';
import Users from '@lucide/svelte/icons/users';
import type { Preuve } from '@/lib/radarTendances';

// Les icônes doublent toujours un texte : elles aident à balayer la liste, sans porter le sens seules.
let { liste }: { liste: Preuve[] } = $props();
const ICONES = { ecart: Gauge, partage: Share2, theme: Users };
</script>

<ul class="grid gap-1 text-xs" aria-label="Ce qui la distingue">
  {#each liste as preuve (preuve.type)}
    {const Icone = $derived(ICONES[preuve.type])}
    <li class="flex items-start gap-1.5"><Icone size={14} aria-hidden="true" class="mt-px shrink-0 text-success" /><span class="min-w-0 [overflow-wrap:anywhere]">{preuve.texte}</span></li>
  {/each}
</ul>
