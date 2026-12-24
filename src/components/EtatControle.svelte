<script lang="ts">
import Check from '@lucide/svelte/icons/check';
import CircleAlert from '@lucide/svelte/icons/circle-alert';
import LoaderCircle from '@lucide/svelte/icons/loader-circle';
import type { Controle } from '@/lib/controles';

let { controle }: { controle: Controle } = $props();
const styles = { attention: [CircleAlert, 'text-warning'], cours: [LoaderCircle, 'text-info'], ok: [Check, 'text-success'] } as const;
const [Icon, couleur] = $derived(styles[controle.ton]);
</script>
<p class="flex items-start gap-2 text-sm {controle.ton === 'attention' ? 'text-warning' : ''}">
  <Icon size={16} class="mt-0.5 shrink-0 {couleur} {controle.ton === 'cours' ? 'animate-spin' : ''}" aria-hidden="true" />{controle.texte}
</p>
