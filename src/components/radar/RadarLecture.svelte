<script lang="ts">
import Sparkles from '@lucide/svelte/icons/sparkles';
import { radar } from '@/lib/radarEtat.svelte';
import { PAR_DEMANDE } from '@/lib/radarLecture';
import { hint } from '../ui';
import Button from '../ui/Button.svelte';
import Notice from '../ui/Notice.svelte';

// Lecture des légendes par ChatGPT : sur demande seulement, car chaque lot consomme le compte de l'utilisateur.
// `bref` : une fois la lecture connue, son bouton rejoint le bandeau de visite au lieu d'occuper une rangée.
let { bref = false }: { bref?: boolean } = $props();
const etat = $derived(radar.lecture);
const restantes = $derived(radar.restantes.length);
const lues = $derived(Object.keys(radar.lectures).length);
const lots = $derived(Math.ceil(restantes / PAR_DEMANDE));
const duree = $derived(`Compte environ une minute${lots > 1 ? ` par lot de ${PAR_DEMANDE}, ${lots} lots` : ''}.`);
</script>

{#snippet bouton()}
  <Button size="sm" title="ChatGPT lit le texte des légendes, sans voir les vidéos. {duree}" onclick={() => radar.lireLegendes()}><Sparkles size={16} aria-hidden="true" />Lire {restantes > 1 ? `les ${restantes} légendes` : 'la légende'} avec ChatGPT</Button>
{/snippet}

{#if bref}
  {#if restantes && !etat}{@render bouton()}{/if}
{:else}
<div aria-live="polite" class="empty:hidden">
  {#if etat && 'total' in etat}
    <Notice tone="info" title="ChatGPT lit les légendes">
      <p class="tabular-nums">{etat.lues} sur {etat.total} vidéos lues. Les lots terminés sont gardés.</p>
      {#snippet aside()}<Button size="sm" variant="ghost" onclick={() => radar.arreterLecture()}>Arrêter</Button>{/snippet}
    </Notice>
  {:else if etat}
    <Notice tone="danger" title="Lecture interrompue">
      <p>{etat.erreur}{etat.lues ? ` Les ${etat.lues} vidéos déjà lues sont gardées.` : ''}</p>
      {#snippet aside()}<Button size="sm" onclick={() => radar.lireLegendes()}>Reprendre la lecture</Button>{/snippet}
    </Notice>
  {:else if restantes && !(lues && radar.visite !== null)}
    <div class="flex flex-wrap items-center gap-3">
      <p class="{hint} mr-auto max-w-[720px]">ChatGPT résume les légendes en français, traduit les accroches et repère les idées communes, sans voir les vidéos. {duree}</p>
      {@render bouton()}
    </div>
  {/if}
</div>
{/if}
