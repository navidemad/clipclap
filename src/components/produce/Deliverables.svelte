<script lang="ts">
import Archive from '@lucide/svelte/icons/archive';
import Copy from '@lucide/svelte/icons/copy';
import FolderPen from '@lucide/svelte/icons/folder-pen';
import { backupLabel, downloadMediaLabel } from '@/lib/delivery';
import { production } from '@/lib/production.svelte';
import { card, hint } from '../ui';
import Button from '../ui/Button.svelte';
import Notice from '../ui/Notice.svelte';
import ProductionCounts from './ProductionCounts.svelte';

// Les fichiers à garder : sous le film pendant la production, dans l’onglet Publication (`montage`) une fois le MP4 créé. La miniature a son studio (`StudioFilm`).
let { filmReady, montage = false, outLabel }: { montage?: boolean; filmReady: boolean; outLabel: string } = $props();
// Une fois le film monté, la copie ajoute les sous-titres et les scripts de secours : le dossier suffit pour remonter le film ailleurs.
async function copier() {
  await production.saveAll();
  if (montage && !production.state.copyMissing) await production.exportMontage();
}
const hasMedia = $derived(production.jobs.some((job) => production.ready[job.out]));
</script>

<aside class="{montage?'':'col-start-1'} grid grid-cols-[repeat(auto-fit,minmax(min(100%,440px),1fr))] items-start gap-cartes [overflow-wrap:anywhere]" aria-label="Fichiers du film">
  <section aria-labelledby="tFiles" class="{card} grid min-w-0 gap-bloc">
    <h2 id="tFiles" tabindex="-1" class="text-lg font-semibold">Fichiers du film</h2>
    {#if production.state.copyMissing}
      <Notice tone="warning" title="Copie à terminer">ClipClap n’a pas pu écrire dans le dossier. Tes médias restent dans ClipClap. Vérifie l’espace libre et les droits d’écriture, ou change le dossier où ClipClap range tous tes films. Relance ensuite la copie.
        {#snippet extra()}<Button size="sm" class="justify-self-start" onclick={() => production.chooseOutDir()}><FolderPen size={16} aria-hidden="true" />Changer le dossier des films</Button>{/snippet}
      </Notice>
    {/if}
    <div class="grid gap-bloc {montage ? 'grid-cols-[3fr_2fr] items-start gap-x-sections' : ''}">
      <dl class="grid grid-cols-[auto_auto] gap-x-4 gap-y-2 whitespace-nowrap rounded-control bg-input p-3 text-xs text-fg-muted">
        <div class="flex justify-between gap-2"><dt>Scénario</dt><dd class="text-fg">Disponible</dd></div>
        {#if montage}<ProductionCounts compact />{/if}
        <div class="flex justify-between gap-2"><dt>Film MP4</dt><dd class="text-fg">{filmReady ? 'Prêt' : 'À exporter'}</dd></div>
      </dl>
      <div class="grid gap-bloc">
        {#if !hasMedia}<p class="text-sm text-fg-muted">Tu pourras copier les images et les vidéos dès que tu en auras ajouté ou généré une.</p>{/if}
        <p class="select-text font-mono text-xs text-fg-muted wrap-anywhere">{outLabel}</p>
        {#if hasMedia}<Button size="sm" class="justify-self-start" disabled={production.running} aria-describedby={production.running?'mediaBusy':undefined} onclick={copier}><Copy size={16} aria-hidden="true" />{downloadMediaLabel}</Button>{/if}
        {#if montage && hasMedia}<p class={hint}>La copie contient aussi les sous-titres et un script pour remonter le film sans ClipClap.</p>{/if}
        {#if production.running}<p id="mediaBusy" class="text-xs text-fg-muted">Attends la fin de la production pour enregistrer les médias.</p>{/if}
      </div>
      <div class="{montage ? 'col-span-2 flex items-center gap-bloc' : 'grid justify-items-start gap-2'} border-t border-border-strong pt-3">
        <Button size="sm" disabled={production.running || production.backingUp} aria-describedby="backupHint" title="Sauvegarder le projet et ses médias" onclick={() => production.backup()}><Archive size={16} aria-hidden="true" />{backupLabel}</Button>
        <p id="backupHint" role={production.backingUp ? "status" : undefined} class="text-xs text-fg-muted">{production.backingUp ? 'Sauvegarde en cours…' : production.running ? 'Attends la fin de la production pour sauvegarder.' : `Le fichier .studio regroupe ton scénario, tes médias et tes réglages de montage.${filmReady || montage ? '' : ' Pour publier la vidéo, crée le MP4 dans l’onglet Export du montage.'}`}</p>
      </div>
    </div>
  </section>
</aside>
