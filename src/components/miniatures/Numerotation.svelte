<script lang="ts">
import SkipForward from '@lucide/svelte/icons/skip-forward';
import type { Atelier } from '@/lib/atelier.svelte';
import { badgeText, type Cover, nextCover, validCover } from '@/lib/thumbnail';
import { field, hint, label } from '../ui';
import Button from '../ui/Button.svelte';

// Le titre et le numéro écrits sur la miniature. Chaque mention montre exactement ce qu’elle écrira.
let {
  atelier,
  fige = false,
  suite = false,
}: { atelier: Atelier /** Le titre vient de l’affiche de la série. */; fige?: boolean; suite?: boolean } = $props();
const cover = $derived(atelier.cover);
const mentions = [
  ['long', 'Partie X'],
  ['short', 'P.X'],
  ['full', 'Épisode complet'],
] as const;
const exemple = (badge: Cover['badge']) =>
  badgeText({ title: '', badge, episode: badge === 'full' ? '' : cover.episode, part: badge === 'full' ? '' : cover.part || '1' });
</script>

<section class="grid gap-bloc">
  <label class={label}>Titre sur l’image
    <input class="{field} text-sm read-only:text-fg-muted" placeholder="Ex. Le secret du lycée" readonly={fige} title={fige ? 'Le titre vient de l’affiche de la série.' : undefined} bind:value={() => cover.title, (titre) => { cover.title = titre; atelier.titrer(); }} />
  </label>
  <div class="grid grid-cols-3 gap-controle" role="group" aria-label="Mention">
    {#each mentions as [cle, nom] (cle)}
      <button type="button" aria-label={nom} aria-pressed={(cover.badge ?? 'long') === cle} onclick={() => atelier.regler({ badge: cle, ...(cle === 'full' && { part: '' }) })}
        class="grid min-h-10 place-items-center rounded-control border border-border-strong bg-input px-2 text-center text-xs font-bold hover:border-accent aria-pressed:border-link aria-pressed:bg-accent-soft">{exemple(cle)}</button>
    {/each}
  </div>
  {#if !badgeText(cover)}<p class={hint}>Sans numéro, aucune mention n’est écrite.</p>{/if}
  <div class="grid grid-cols-2 gap-controle">
    <label class={label}>Épisode<input class="{field} text-sm" inputmode="numeric" placeholder="Facultatif" bind:value={cover.episode} /></label>
    <label class={label}>Partie<input class="{field} text-sm" inputmode="numeric" placeholder="Facultatif" disabled={cover.badge === 'full'} bind:value={cover.part} /></label>
    {#if suite}
      <Button size="sm" disabled={!validCover(cover)} title={atelier.invalide || undefined} onclick={() => atelier.regler(nextCover(cover, 'episode'))}><SkipForward size={16} aria-hidden="true" />Épisode suivant</Button>
      <Button size="sm" disabled={!validCover(cover)} title={atelier.invalide || undefined} onclick={() => atelier.regler(nextCover(cover, 'part'))}><SkipForward size={16} aria-hidden="true" />Partie suivante</Button>
    {/if}
  </div>
</section>
