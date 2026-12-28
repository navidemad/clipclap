<script lang="ts">
import Copy from '@lucide/svelte/icons/copy';
import FolderPen from '@lucide/svelte/icons/folder-pen';
import { downloadMediaLabel } from '@/lib/delivery';
import { production } from '@/lib/production.svelte';
import { card, hint } from '../ui';
import Button from '../ui/Button.svelte';
import Notice from '../ui/Notice.svelte';

// Copier les médias dans le dossier du film. Pendant la production, la carte n’apparaît qu’après une copie ratée, avec de quoi
// la terminer. Dans Publication (`montage`), la copie sert à remonter le film ailleurs. La sauvegarde du projet est dans le bandeau.
let { montage = false, outLabel = '' }: { montage?: boolean; outLabel?: string } = $props();
// Une fois le film monté, la copie ajoute les sous-titres et les scripts de secours : le dossier suffit pour remonter le film ailleurs.
async function copier() {
  await production.saveAll();
  if (montage && !production.state.copyMissing) await production.exportMontage();
}
const hasMedia = $derived(production.jobs.some((job) => production.ready[job.out]));
</script>

{#snippet echec()}
  {#if production.state.copyMissing}
    <Notice tone="warning" title="Copie à terminer">ClipClap n’a pas pu écrire dans le dossier. Tes médias restent dans ClipClap. Vérifie l’espace libre et les droits d’écriture, ou change le dossier où ClipClap range tous tes films. Relance ensuite la copie.
      {#snippet extra()}<Button size="sm" class="justify-self-start" onclick={() => production.chooseOutDir()}><FolderPen size={16} aria-hidden="true" />Changer le dossier des films</Button>{/snippet}
    </Notice>
  {/if}
{/snippet}
{#snippet copie()}
  {#if hasMedia}
    <Button size="sm" class="justify-self-start" disabled={production.running} aria-describedby={production.running ? 'mediaBusy' : undefined} onclick={copier}><Copy size={16} aria-hidden="true" />{downloadMediaLabel}</Button>
    {#if production.running}<p id="mediaBusy" class={hint}>Attends la fin de la production pour enregistrer les médias.</p>
    {:else if montage}<p class={hint}>Avec les sous-titres et un script pour remonter le film sans ClipClap.</p>{/if}
  {/if}
{/snippet}

{#if montage}
  <aside class="grid gap-bloc" aria-label="Fichiers du film">
    {@render echec()}
    <div class="grid gap-1">{@render copie()}</div>
  </aside>
{:else}
  <section aria-labelledby="tFiles" class="{card} col-start-1 grid min-w-0 gap-bloc [overflow-wrap:anywhere]">
    <h2 id="tFiles" tabindex="-1" class="text-lg font-semibold">Fichiers du film</h2>
    {@render echec()}
    <p class="select-text font-mono text-xs text-fg-muted">{outLabel}</p>
    {@render copie()}
  </section>
{/if}
