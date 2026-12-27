<script lang="ts">
import { onDestroy } from 'svelte';
import { atelierLibre as atelier } from '@/lib/atelier.svelte';
import { projects } from '@/lib/production.svelte';
import { badgeText, voisinsDuProfil } from '@/lib/thumbnail';
import StepHead from '../StepHead.svelte';
import Button from '../ui/Button.svelte';
import ChoixVue from './ChoixVue.svelte';
import OutilTitre from './OutilTitre.svelte';
import Versions from './Versions.svelte';
import type { Vue } from './versions';

// Page « Miniatures » de la barre latérale : une image, un titre et une série, sans film ouvert.
let vue = $state<Vue>('tiktok');
void atelier.charger();
onDestroy(() => void atelier.garder());
const series = $derived(
  atelier.series.map((serie, i) => ({ cle: String(i), nom: serie.title, etat: badgeText(serie) || undefined, titre: serie })),
);
</script>

<div class="grid h-fenetre-libre min-h-[640px] grid-rows-[auto_minmax(0,1fr)] gap-cartes">
  <StepHead id="tStudio" path="Miniatures" title="Studio de miniatures" sub="Pour une vidéo montée ailleurs. Ton travail reste ici quand tu quittes la page."><ChoixVue bind:vue /></StepHead>
  <div inert={!atelier.pret} class="min-h-0">
    <OutilTitre {atelier} bind:vue legende={atelier.cover.title} voisins={voisinsDuProfil(projects.list)} suite>
      {#snippet colonne()}
        {#if series.length}<Versions titre="Mes séries" versions={series} choisie="" onchoisir={(cle) => atelier.reprendre(atelier.series[Number(cle)])} />{/if}
      {/snippet}
      {#snippet actions()}
        <Button size="sm" class="justify-self-start" disabled={!!atelier.invalide || atelier.occupe} title={atelier.invalide || undefined} onclick={() => atelier.memoriser()}>Mémoriser la série</Button>
        <p class="text-xs text-fg-muted">Garde le titre, le style et le numéro pour les prochains épisodes. 20 séries au plus.</p>
      {/snippet}
    </OutilTitre>
  </div>
  {#if !atelier.pret && atelier.erreur}<p role="alert" class="text-sm text-danger">{atelier.erreur}</p>{/if}
</div>
