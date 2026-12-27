<script lang="ts">
import HardDrive from '@lucide/svelte/icons/hard-drive';
import { onMount } from 'svelte';
import { card, hint } from './ui';
import Button from './ui/Button.svelte';
import Notice from './ui/Notice.svelte';

let mesure = $state.raw<{ total: number; horsProjets: number }>();
let calcul = $state(false);
let echec = $state(false);
function taille(n: number) {
  const i = n >= 1e9 ? 3 : n >= 1e6 ? 2 : n >= 1e3 ? 1 : 0;
  return (n / 1000 ** i).toLocaleString('fr-FR', { maximumFractionDigits: 1 }) + ' ' + ['o', 'ko', 'Mo', 'Go'][i];
}
async function mesurer() {
  if (calcul) return;
  calcul = true;
  echec = false;
  try {
    mesure = await window.studio.projets.espace();
  } catch {
    echec = true;
  } finally {
    calcul = false;
  }
}
// La mesure lit la taille des fichiers sans les ouvrir : la demander d’un clic n’apportait rien.
onMount(() => void mesurer());
</script>

<section class="{card} grid gap-bloc" aria-labelledby="tSpace">
  <h2 id="tSpace" class="flex items-center gap-2 text-lg font-semibold"><HardDrive size={20} class="shrink-0 text-link" aria-hidden="true" />Espace disque</h2>
  {#if echec}
    <Notice tone="warning"><p>Impossible de mesurer tes médias. Vérifie le disque et réessaie.</p>
      {#snippet aside()}<Button size="sm" onclick={mesurer}>Réessayer</Button>{/snippet}
    </Notice>
  {:else}
    <p role="status">{#if mesure}Tes images et tes vidéos occupent <strong>{taille(mesure.total)}</strong> sur cet ordinateur.{:else}Calcul en cours…{/if}</p>
    {#if mesure?.horsProjets}<p class={hint}>Dont {taille(mesure.horsProjets)} hors de tes projets actuels. Ils peuvent encore servir aux copies de secours : garde-les.</p>{/if}
  {/if}
</section>
