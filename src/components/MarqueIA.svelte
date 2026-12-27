<script lang="ts">
import type { Site } from '@/lib/tabs';

// Un monogramme maison : le dépôt n’a aucun logo officiel, et un logo redessiné de mémoire serait un faux.
const sigles: Record<Site, string> = { claude: 'Cl', gpt: 'GPT', grok: 'Gk', wan: 'HW', magi: 'M2' };
let { site }: { site: Site } = $props();
</script>

<span aria-hidden="true" class="grid size-10 shrink-0 place-items-center rounded-control bg-accent/12 text-xs font-bold text-link ring-1 ring-link/30 ring-inset">{sigles[site]}</span>
