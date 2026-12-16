<script lang="ts">
import FilmPlayer from './FilmPlayer.svelte';
/* Aperçu TikTok : le film monté scène après scène dans un écran de téléphone, avec les sous-titres
   du montage, ou la miniature telle qu'elle apparaîtra sur le profil. Une scène sans vidéo montre son
   image de départ pendant sa durée, une scène sans rien un cadre vide : on juge le rythme avant la fin. */

import { production } from '@/lib/production.svelte';
import PhonePreview from './PhonePreview.svelte';
import Button from './ui/Button.svelte';
import Dialog from './ui/Dialog.svelte';

// onscene : quitter l'aperçu pour travailler sur la scène qu'on regarde
let { open = $bindable(false), onscene }: { open: boolean; onscene?: (n: number) => void } = $props();
let dlg = $state<HTMLDialogElement>();
let mode = $state<'film' | 'mini'>('film');
let safe = $state(false);
let selected = $state<number>();
$effect(() => {
  if (open && dlg && !dlg.open) dlg?.showModal();
  if (!open && dlg?.open) dlg?.close();
});

const P = $derived(production.pkg);
const mini = $derived(production.ready.mini ? production.urls.mini : '');
function close() {
  open = false;
}
</script>

<Dialog heading="Aperçu TikTok" width="gallery"
  bind:element={dlg}
  onclose={close}
  aria-labelledby="tTik"
>
  <div class="grid gap-5">
    <div class="flex items-center gap-3">
      <div class="flex rounded-md bg-sunk p-1" role="group" aria-label="Que montrer">
        {#each [['film', 'Le film'], ['mini', 'La miniature']] as const as [m, name] (m)}
          <button
            type="button"
            aria-pressed={mode === m}
            class="min-h-9 rounded-sm px-3 text-sm font-semibold {mode === m ? 'bg-raised text-fg' : 'text-fg-muted'}"
            onclick={() => {
              mode = m;
            }}>{name}</button
          >
        {/each}
      </div>
    </div>

    {#if !P}
      <p class="text-fg-muted">Importe ou génère d'abord un scénario.</p>
    {:else if mode === 'film'}
      {#if open}<FilmPlayer bind:safe bind:selected onscene={onscene?n=>{close();onscene?.(n)}:undefined}/>{/if}
    {:else}
      <div class="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-6">
        <PhonePreview {safe} caption={P.title} chrome>
          {#if mini}<img src={mini} alt="Miniature du film" />{:else}<div class="grid size-full place-items-center text-sm text-fg-muted">Miniature à venir</div>{/if}
        </PhonePreview>
        <div class="grid content-start gap-3">
          <p class="text-lg font-semibold">Sur ton profil</p>
          <p class="text-sm text-fg-muted">La miniature est vue en petit, au milieu des autres vidéos : le titre doit se lire à cette taille.</p>
          <div class="grid w-[300px] grid-cols-3 gap-0.5" aria-label="Grille du profil">
            {#each [0, 1, 2, 3, 4, 5] as i (i)}
              <div class="relative aspect-[3/4] overflow-hidden bg-sunk">
                {#if i === 0 && mini}<img src={mini} alt="" class="size-full object-cover" />{/if}
                {#if i === 0}<span class="absolute bottom-1 left-1 rounded-sm bg-sunk/85 px-1 text-xs font-semibold text-fg">▷ 0</span>{/if}
              </div>
            {/each}
          </div>
          <label class="flex min-h-11 items-center gap-2.5 text-sm"
            ><input type="checkbox" class="size-5 accent-link" bind:checked={safe} /> Montrer les zones que l'application recouvre</label
          >
          {#if !mini}<p class="text-sm text-warning">Génère la miniature dans Produire pour la voir ici.</p>{/if}
          <Button variant="ghost" size="sm" class="justify-self-start" onclick={() => (mode = 'film')}>Revenir au film</Button>
        </div>
      </div>
    {/if}
  </div>
</Dialog>
