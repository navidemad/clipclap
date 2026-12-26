<script lang="ts">
import Sparkles from '@lucide/svelte/icons/sparkles';
import { nombre } from '@/lib/radar';
import { radar } from '@/lib/radarEtat.svelte';
import { PAR_CLIC, PAR_DEMANDE } from '@/lib/radarLecture';
import { hint } from '../ui';
import Button from '../ui/Button.svelte';
import Notice from '../ui/Notice.svelte';

// La recherche de séries : sur demande seulement, car elle ouvre des pages TikTok et consomme le compte ChatGPT.
// `bref` : une fois la lecture connue, son bouton rejoint le bandeau de visite au lieu d'occuper une rangée.
let { bref = false }: { bref?: boolean } = $props();
const etat = $derived(radar.lecture);
const restantes = $derived(radar.restantes.length);
const prises = $derived(Math.min(restantes, PAR_CLIC));
const lues = $derived(Object.keys(radar.lectures).length);
// Mesuré le 27 décembre 2026 sur 80 vidéos : 18 s de lecture sur TikTok, puis 70 s par demande à ChatGPT.
const minutes = $derived(Math.ceil((prises * 0.25 + Math.ceil(prises / PAR_DEMANDE) * 70) / 60));
const duree = $derived(`Compte environ ${minutes > 1 ? `${minutes} minutes` : 'une minute'}.`);
const quoi = $derived(
  restantes > PAR_CLIC
    ? `${prises} vidéos sur ${nombre(restantes)}, les chaînes les plus vues d’abord`
    : prises > 1
      ? `${prises} vidéos`
      : 'une vidéo',
);
</script>

{#snippet bouton()}
  <Button size="sm" variant={lues || radar.onglet !== 'series' ? 'secondary' : 'primary'} title="Lit {quoi}. {duree}" onclick={() => radar.lireLegendes()}><Sparkles size={16} aria-hidden="true" />{lues ? `Lire ${prises > 1 ? `${prises} autres vidéos` : 'une autre vidéo'}` : 'Chercher des séries'}</Button>
{/snippet}

{#if bref}
  {#if restantes && !etat}{@render bouton()}{/if}
{:else}
<div aria-live="polite" class="empty:hidden">
  {#if etat && 'total' in etat}
    <Notice tone="info" title={etat.etape === 'textes' ? 'Lecture des textes sur TikTok' : 'ChatGPT cherche les séries'}>
      <p class="tabular-nums">{etat.lues} sur {etat.total} vidéos lues. {etat.etape === 'textes' ? 'ChatGPT cherche ensuite les séries.' : 'Les séries s’affichent au fur et à mesure.'} Ce qui est lu est gardé.</p>
      {#snippet aside()}<Button size="sm" variant="ghost" onclick={() => radar.arreterLecture()}>Arrêter</Button>{/snippet}
    </Notice>
  {:else if etat}
    <Notice tone="danger" title="Recherche interrompue">
      <p>{etat.erreur}{etat.lues ? ` Les ${etat.lues} vidéos déjà lues sont gardées.` : ''}</p>
      {#snippet aside()}<Button size="sm" onclick={() => radar.lireLegendes()}>Reprendre la recherche</Button>{/snippet}
    </Notice>
  {:else if restantes && !(lues && radar.visite !== null)}
    <div class="flex flex-wrap items-center gap-3">
      <p class="{hint} mr-auto max-w-[720px]">ClipClap lit sur TikTok la légende et les sous-titres de {quoi}, puis ChatGPT les résume en français et réunit les parties d’une même histoire. {duree}</p>
      {@render bouton()}
    </div>
  {/if}
</div>
{/if}
