<script lang="ts">
import type { Site } from '@/lib/tabs';

// Des initiales, pas un logo : Anthropic et OpenAI demandent un accord avant tout usage du leur (DESIGN.md, « Carte de choix »).
const marques: Record<Site, [initiales: string, couleurs: string]> = {
  claude: ['Cl', 'bg-marque-claude text-on-accent'],
  gpt: ['GPT', 'bg-marque-gpt text-on-accent'],
  grok: ['Gk', 'bg-marque-grok text-on-accent'],
  wan: ['HW', 'bg-marque-wan text-fg'],
  magi: ['M2', 'bg-marque-magi text-fg'],
};
let { site }: { site: Site } = $props();
const [initiales, couleurs] = $derived(marques[site]);
</script>

<span aria-hidden="true" class="grid shrink-0 place-items-center rounded-control size-10 text-xs font-bold {couleurs}">{initiales}</span>
