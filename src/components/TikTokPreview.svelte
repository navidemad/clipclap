<script lang="ts">
import ImageIcon from '@lucide/svelte/icons/image';
import { previewTitle } from '@/lib/thumbnailRender';
import FilmPlayer from './FilmPlayer.svelte';
/* Aperçu TikTok : le film monté scène après scène dans un écran de téléphone, avec les sous-titres
   du montage, ou la miniature telle qu'elle apparaîtra sur le profil. Une scène sans vidéo montre son
   image de départ pendant sa durée, une scène sans rien son storyboard : on juge le rythme avant la fin. */

import { production } from '@/lib/production.svelte';
import PhonePreview from './PhonePreview.svelte';
import { segment, segmentGroup } from './ui';
import Button from './ui/Button.svelte';
import Dialog from './ui/Dialog.svelte';

// onscene : quitter l'aperçu pour travailler sur la scène qu'on regarde
// profil : au montage et à l'export, le film se lit déjà dans son habillage : il ne reste que la miniature à montrer.
let {
  open = $bindable(false),
  profil = false,
  onthumbnail,
  onscene,
}: { open: boolean; profil?: boolean; onthumbnail: () => void; onscene?: (n: number) => void } = $props();
let dlg = $state<HTMLDialogElement>();
let choix = $state<'film' | 'mini'>('film');
const mode = $derived(profil ? 'mini' : choix);
let safe = $state(false);
let selected = $state<number>();
$effect(() => {
  if (open && dlg && !dlg.open) dlg?.showModal();
  if (!open && dlg?.open) dlg?.close();
});

const P = $derived(production.pkg);
const mini = $derived(production.ready.mini ? production.urls.mini : '');
const settings = $derived(production.thumbnail);
const job = $derived(production.producer('mini'));
const reason = $derived(
  production.running ? 'Attends la fin de la production.' : job && production.awaitingResult(job) ? 'Récupère d’abord la miniature.' : '',
);
let layer = $state('');
$effect(() => {
  if (!open || mode !== 'mini' || mini || !settings) return;
  let active = true;
  let url = '';
  previewTitle(settings)
    .then((blob) => {
      if (active) layer = url = URL.createObjectURL(blob);
    })
    .catch(() => {
      // Si le dessin est indisponible, le titre reste lisible en texte.
    });
  return () => {
    active = false;
    if (url) URL.revokeObjectURL(url);
    layer = '';
  };
});
function editThumbnail() {
  close();
  onthumbnail();
  // Depuis le montage, attendre que la production ait remonté son éditeur.
  requestAnimationFrame(() => {
    const button = document.getElementById('edit-thumbnail');
    button?.focus();
    button?.click();
  });
}
function close() {
  open = false;
}
</script>

{#snippet cover(small: boolean)}
  {#if mini}
    <img src={mini} alt={small ? '' : 'Miniature du film'} class="size-full object-cover" />
  {:else}
    <div class="relative size-full bg-linear-to-b from-accent-soft to-sunk">
      <ImageIcon class="absolute top-1/3 left-1/2 -translate-1/2 text-fg-muted" size={small ? 20 : 54} strokeWidth={1.25} aria-hidden="true" />
      {#if layer}
        <img src={layer} alt={small ? '' : settings?.title ?? ''} class="absolute inset-0 size-full object-cover" />
      {:else}
        <p class="absolute left-[16%] right-[16%] top-1/2 line-clamp-3 text-center text-sm font-bold wrap-anywhere">{settings?.title ?? P?.title}</p>
      {/if}
    </div>
  {/if}
{/snippet}

<Dialog heading={profil ? 'Miniature sur ton profil' : 'Aperçu TikTok'} width="gallery"
  bind:element={dlg}
  onclose={close}
  aria-labelledby="tTik"
>
  <div class="grid gap-cartes">
    {#if !profil}
      <div class="{segmentGroup} justify-self-start" role="group" aria-label="Que montrer">
        {#each [['film', 'Le film'], ['mini', 'La miniature']] as const as [m, name] (m)}
          <button
            type="button"
            aria-pressed={mode === m}
            class={segment}
            onclick={() => {
              choix = m;
            }}>{name}</button
          >
        {/each}
      </div>
    {/if}

    {#if !P}
      <p class="text-fg-muted">Importe ou génère d'abord un scénario.</p>
    {:else if mode === 'film'}
      {#if open}<FilmPlayer bind:safe bind:selected onscene={onscene?n=>{close();onscene?.(n)}:undefined}/>{/if}
    {:else}
      <div class="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-sections">
        <PhonePreview {safe} caption={P.title} chrome>
          {@render cover(false)}
        </PhonePreview>
        <div class="grid content-start gap-3">
          <p class="text-lg font-semibold">Sur ton profil</p>
          <p class="text-sm text-fg-muted">La miniature est vue en petit, au milieu des autres vidéos : le titre doit se lire à cette taille.</p>
          <div class="grid w-[300px] grid-cols-3 gap-1" aria-label="Grille du profil">
            {#each [0, 1, 2, 3, 4, 5] as i (i)}
              <div class="relative aspect-[3/4] overflow-hidden bg-sunk">
                 {#if i === 0}
                  {@render cover(true)}
                {:else}
                  <div class="grid size-full place-items-center rounded-sm border border-dashed border-border-strong bg-surface" aria-hidden="true">
                    <ImageIcon size={20} class="text-disabled-fg" />
                  </div>
                {/if}
                {#if i === 0}<span class="absolute bottom-1 left-1 rounded-sm bg-sunk/85 px-1 text-xs font-semibold text-fg">▷ 0</span>{/if}
              </div>
            {/each}
          </div>
          <label class="flex min-h-11 items-center gap-2 text-sm"
            ><input type="checkbox" class="size-5 accent-link" bind:checked={safe} /> Montrer les zones que l'application recouvre</label
          >
           {#if !mini}
            <p class="text-sm text-fg-muted">Aperçu provisoire · ChatGPT dessinera l’affiche et son titre.</p>
            {#if reason}
              <p class="text-sm text-warning">{reason}</p>
            {:else if settings}
              <Button size="sm" class="justify-self-start" onclick={editThumbnail}>Régler la miniature</Button>
            {/if}
          {/if}
          {#if !profil}<Button variant="ghost" size="sm" class="justify-self-start" onclick={() => (choix = 'film')}>Revenir au film</Button>{/if}
        </div>
      </div>
    {/if}
  </div>
</Dialog>
