<script lang="ts">
import type { Snippet } from 'svelte';
import { get } from '@/lib/db';
import { field, hint } from './ui';
import FileButton from './ui/FileButton.svelte';

// Colonne de gauche de l’éditeur : l’affiche du film ou de la série, ou une image choisie sous son titre provisoire (`simple`).
let {
  image = $bindable(),
  simple,
  preview,
  scenes,
  saving,
  vue,
  onerreur,
  children,
}: {
  image?: Blob;
  simple: boolean;
  preview: string;
  scenes: { key: string; label: string }[];
  saving: boolean;
  /** Affiche à montrer, par son adresse ou par sa clé dans les médias. */
  vue?: { nom: string; url?: string; cle?: string };
  /** Un texte vide efface l’erreur affichée. */
  onerreur: (texte: string) => void;
  children?: Snippet;
} = $props();

let profile = $state(false);
let background = $state('');
let affiche = $state('');
let selected = $state('');
$effect(() => {
  if (!image) return;
  const url = URL.createObjectURL(image);
  background = url;
  return () => {
    URL.revokeObjectURL(url);
    background = '';
  };
});
const cle = $derived(vue?.cle);
$effect(() => {
  if (!cle) return;
  let url = '';
  let active = true;
  void get<Blob>('media', cle)
    .then((blob) => {
      if (!blob) throw new Error();
      if (active) affiche = url = URL.createObjectURL(blob);
    })
    .catch(() => {
      if (active) onerreur('Affiche de la série indisponible. Ferme et rouvre la fenêtre.');
    });
  return () => {
    active = false;
    if (url) URL.revokeObjectURL(url);
    affiche = '';
  };
});
async function chooseScene(key: string) {
  selected = key;
  image = undefined;
  if (!key) return;
  try {
    const blob = await get<Blob>('media', key);
    if (!blob) throw new Error();
    if (selected === key) image = blob;
  } catch {
    if (selected === key) onerreur('Image indisponible. Choisis une autre scène.');
  }
}
</script>

<div class="grid justify-items-center gap-3">
  <div class="relative aspect-[9/16] w-full overflow-hidden rounded-card bg-sunk">
    <div class="absolute inset-0" style:clip-path={profile ? 'inset(12.5% 0)' : 'none'}>
      {#if simple}
        <img src={background || '/affiche.svg'} alt="" class="size-full object-cover" onerror={() => {image = undefined; onerreur('Image illisible. Choisis une autre image.')}} />
        {#if preview}<img src={preview} alt="Aperçu de la miniature" class="absolute inset-0 size-full object-cover" />{/if}
      {:else}
        <img src={vue?.url || affiche || '/affiche.svg'} alt={vue?.nom ?? ''} class="size-full object-cover" />
      {/if}
    </div>
  </div>
  <label class="flex min-h-8 items-center gap-2 text-sm"><input type="checkbox" class="size-5 accent-link" bind:checked={profile} />Cadrage du profil · 3:4</label>
  {#if simple}
    <p class={hint}>{image ? 'PNG · 1 080 × 1 920' : 'Fond d’exemple · 9:16'}</p>
    {#if scenes.length}
      <select class="{field} text-sm" aria-label="Image du film" value={selected} disabled={saving} onchange={(e) => chooseScene(e.currentTarget.value)}>
        <option value="">Choisir une scène</option>
        {#each scenes as scene (scene.key)}<option value={scene.key}>{scene.label}</option>{/each}
      </select>
    {/if}
    <FileButton disabled={saving} title={saving ? 'Enregistrement en cours' : undefined} size="sm" accept="image/png,image/jpeg,image/webp" onpick={(file) => {selected = ''; image = file; onerreur('')}}>{image ? 'Changer l’image' : 'Choisir une image'}</FileButton>
    {@render children?.()}
  {:else}
    <p class={hint}>{vue?.nom ?? 'Image d’exemple. ChatGPT dessinera l’affiche entière, titre compris.'}</p>
  {/if}
</div>
