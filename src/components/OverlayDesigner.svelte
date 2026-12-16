<script lang="ts">
import { onDestroy } from 'svelte';
import { acp } from '@/lib/acp';
import type { MediaProgress as Progress } from '@/lib/mediaProgress';
import { parseOverlay } from '@/lib/overlay';
import { enregistrer } from '@/lib/platform/fichiers';
import { writingTask } from '@/lib/settings.svelte';
import { type Cover, coverFilename, validCover } from '@/lib/thumbnail';
import { previewTitle } from '@/lib/thumbnailRender';
import MediaProgress from './MediaProgress.svelte';
import { field, hint, label } from './ui';
import Button from './ui/Button.svelte';
import Notice from './ui/Notice.svelte';

let {
  cover = $bindable(),
  image,
  busy = $bindable(),
  disabled,
}: {
  cover: Cover;
  image?: Blob;
  busy: boolean;
  disabled: boolean;
} = $props();
let idea = $state('');
let live = $state<Progress>();
let feedback = $state('');
let error = $state('');
let request: AbortController | undefined;
onDestroy(() => request?.abort());

async function reference(blob: Blob) {
  const bitmap = await createImageBitmap(blob);
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 432;
    canvas.height = 768;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Image illisible. Choisis une autre image.');
    const zoom = Math.max(canvas.width / bitmap.width, canvas.height / bitmap.height);
    const w = bitmap.width * zoom,
      h = bitmap.height * zoom;
    ctx.drawImage(bitmap, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
    return canvas.toDataURL('image/jpeg', 0.82);
  } finally {
    bitmap.close();
  }
}

async function generate() {
  if (disabled || busy || !validCover(cover)) return;
  busy = true;
  request = new AbortController();
  const { signal } = request;
  feedback = error = '';
  live = { title: 'Création du calque', stage: 'Préparation du titre…', id: 'overlay', since: Date.now() };
  try {
    const prompt = await fetch('/prompt-calque.txt', { signal });
    if (!prompt.ok) throw new Error('Consigne introuvable. Redémarre le Studio.');
    const text = (await prompt.text()) + '\n' + JSON.stringify({ mots: cover.title.trim().split(/\s+/u), ambiance: idea.trim() });
    const images = image ? [await reference(image)] : [];
    const { agent, writing } = writingTask('adaptationWriter');
    live.stage = 'Connexion à ChatGPT…';
    const { data, cut } = await acp(
      agent,
      { text, writing, images },
      {
        signal,
        started: () => {
          if (live) live.stage = 'ChatGPT dessine le calque…';
        },
      },
    );
    signal.throwIfAborted();
    const overlay = parseOverlay(cut ? '' : data, cover.title);
    await previewTitle({ ...cover, overlay });
    signal.throwIfAborted();
    cover = { ...cover, overlay };
  } catch (e) {
    if (signal.aborted) feedback = 'Création arrêtée. Ton rendu est conservé.';
    else error = e instanceof Error ? e.message : 'Création impossible. Réessaie.';
  } finally {
    live = undefined;
    busy = false;
    request = undefined;
  }
}
async function download() {
  busy = true;
  error = feedback = '';
  try {
    const result = await enregistrer(
      await previewTitle($state.snapshot(cover)),
      coverFilename(cover).replace(/^Miniature/, 'Calque'),
      'uniquify',
    );
    feedback = result.nom + ' enregistré dans Téléchargements.';
  } catch {
    error = 'Export impossible. Vérifie le dossier Téléchargements.';
  } finally {
    busy = false;
  }
}
</script>

<section class="grid w-full gap-2 rounded-card bg-sunk p-3" aria-label="Calque de série">
  {#if live}
    <MediaProgress {live}/>
    <Button size="sm" onclick={()=>request?.abort()}>Arrêter la création</Button>
  {:else}
    <div class="flex items-end gap-2">
    <label class="{label} grow">Ambiance du calque
      <input class="{field} text-sm" disabled={disabled||busy} bind:value={idea} placeholder="Ex. Thriller, métal et éclairs" maxlength="400"/>
    </label>
    <Button disabled={disabled||busy||!validCover(cover)} title={!validCover(cover)?'Vérifie le titre et les numéros':disabled||busy?'Enregistrement en cours':undefined} onclick={generate}>
      {cover.overlay?'Recréer le calque avec ChatGPT':'Créer le calque avec ChatGPT'}
    </Button>
    </div>
    <p class={hint}>Une demande envoie le titre, l’ambiance{image?' et une copie réduite de l’image':''} à ChatGPT.</p>
    {#if cover.overlay}
      <Button size="sm" disabled={disabled||busy||!validCover(cover)} title="PNG transparent · 1 080 × 1 920" onclick={download}>Exporter le calque en PNG</Button>
    {/if}
  {/if}
  {#if error}<Notice tone="danger"><p>{error}</p></Notice>{/if}
  {#if feedback}<p class={hint} role="status">{feedback}</p>
  {:else if cover.overlay && !live && !error}<p class={hint}>Mémorise la série pour réutiliser ce calque.</p>{/if}
</section>
