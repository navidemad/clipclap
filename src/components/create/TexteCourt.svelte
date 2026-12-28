<script lang="ts">
import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
import type { texteCourt } from '@/lib/creation';

// Sa ligne est gardée, même vide : la phrase arrive pendant la saisie et ne doit rien pousser.
let {
  ecart,
  id,
  conseil,
}: { ecart: ReturnType<typeof texteCourt>; id?: string /** Quoi faire, sur l’écran où le texte se complète. */; conseil?: string } =
  $props();
</script>

<p {id} class="flex min-h-6 items-center gap-2 text-sm">
  {#if ecart}
    <TriangleAlert size={16} class="shrink-0 text-warning" aria-hidden="true" />
    <span>Ton texte se dit en {ecart.parole} s environ, pour un film de {ecart.film}. L’IA inventera le reste. {conseil}</span>
  {/if}
</p>
