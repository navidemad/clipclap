<script lang="ts">
import { AVERTISSEMENTS, type Avertissement } from '@/lib/radarLecture';

// Un avertissement se lit en toutes lettres, avec le symbole « ! » : la couleur ne fait que le souligner.
let { liste }: { liste: readonly Avertissement[] } = $props();
</script>

{#if liste.length}
  <ul class="flex flex-wrap gap-1.5" aria-label="Avertissements lus par ChatGPT">
    {#each liste as a (a)}
      <li class="inline-flex w-fit items-center gap-1 rounded-full bg-warning-soft px-2 py-0.5 text-xs font-semibold whitespace-nowrap text-warning"><span aria-hidden="true">!</span>{AVERTISSEMENTS[a]}</li>
    {/each}
  </ul>
{/if}
