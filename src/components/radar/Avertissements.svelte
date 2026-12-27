<script lang="ts">
import { AVERTISSEMENTS, type Avertissement } from '@/lib/radarLecture';
import { pastille } from '../ui';

// Un avertissement se lit en toutes lettres, avec le symbole « ! » : la couleur ne fait que le souligner.
let { liste }: { liste: readonly Avertissement[] } = $props();
</script>

{#if liste.length}
  <ul class="flex flex-wrap gap-2" aria-label="Avertissements lus par ChatGPT">
    {#each liste as a (a)}
      <li class="{pastille} bg-warning-soft text-warning"><span aria-hidden="true">!</span>{AVERTISSEMENTS[a]}</li>
    {/each}
  </ul>
{/if}
