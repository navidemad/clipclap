<script lang="ts">
import Circle from '@lucide/svelte/icons/circle';
import CircleAlert from '@lucide/svelte/icons/circle-alert';
import CircleCheck from '@lucide/svelte/icons/circle-check';
import CircleX from '@lucide/svelte/icons/circle-x';
import Loader from '@lucide/svelte/icons/loader-circle';
import type { ProjectStage } from '@/lib/refs';

// L’état d’un projet en un symbole : la forme change avec la couleur. Le mot est à la charge du parent.
let { tone }: { tone: ProjectStage['tone'] } = $props();
const Icon = $derived({ bad: CircleX, warn: CircleAlert, ok: CircleCheck, run: Loader, wait: Circle }[tone]);
const color = $derived({ bad: 'text-danger', warn: 'text-warning', ok: 'text-success', run: 'text-info', wait: 'text-fg-muted' }[tone]);
</script>

<Icon size={14} class="shrink-0 {color} {tone === 'run' ? 'animate-spin' : ''}" aria-hidden="true" />
