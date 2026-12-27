<script lang="ts">
import type { Site } from '@/lib/tabs';

// Un monogramme dessiné par ClipClap, jamais une imitation de logo. Un logo officiel fourni en SVG se place ici, et nulle part ailleurs.
let { site }: { site: Site } = $props();
const lettres: Record<Site, string> = { claude: 'Cl', gpt: 'GPT', grok: 'Gr', wan: 'HW', magi: 'M2' };
</script>

<span aria-hidden="true" class="grid size-12 shrink-0 place-items-center rounded-control bg-accent/12 font-semibold text-link">{lettres[site]}</span>
