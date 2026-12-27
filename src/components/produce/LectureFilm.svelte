<script lang="ts">
import type { Package } from '@/lib/parse';
import HistoireFilm from './HistoireFilm.svelte';
import SourceFilm from './SourceFilm.svelte';

// Les deux étapes d’écriture d’un film déjà en production : elles se relisent, avec le même retour au travail.
let {
  source,
  film,
  onview,
  retour,
  onretour,
}: {
  source: boolean;
  film: Package;
  onview: (src: string, video: boolean, imageKey?: string) => void;
  retour: string;
  onretour: () => void;
} = $props();
</script>

{#if source}<SourceFilm {film} {onview} {retour} {onretour} />{:else}<HistoireFilm {film} {onview} {retour} {onretour} />{/if}
