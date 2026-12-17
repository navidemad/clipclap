<script lang="ts">
import { onDestroy } from 'svelte';
import { acp } from '@/lib/acp';
import type { MediaProgress as Progress } from '@/lib/mediaProgress';
import { type Overlay, parseOverlay } from '@/lib/overlay';
import { enregistrer } from '@/lib/platform/fichiers';
import { writingTask } from '@/lib/settings.svelte';
import { type Cover, coverFilename, validCover } from '@/lib/thumbnail';
import { previewTitle } from '@/lib/thumbnailRender';
import MediaProgress from './MediaProgress.svelte';
import OverlayChoices from './OverlayChoices.svelte';
import { field, hint, label } from './ui';
import Button from './ui/Button.svelte';
import Notice from './ui/Notice.svelte';

let {
  cover = $bindable(),
  idea = $bindable(),
  onchoose,
  image,
  busy = $bindable(),
  disabled,
}: {
  cover: Cover;
  idea: string;
  onchoose: () => void;
  image?: Blob;
  busy: boolean;
  disabled: boolean;
} = $props();
const names = ['Cinéma', 'Pop', 'Mystère'];
type Choice = { name: string; overlay: Overlay; preview: Blob };
let proposals = $state<(Choice | undefined)[]>([]);
let choices = $derived(proposals.filter((c): c is Choice => !!c));
function choose(overlay: Overlay) {
  cover = { ...cover, overlay };
  onchoose();
  feedback = '';
}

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

const missing = $derived(names.filter((_, i) => !proposals[i]));
async function generate(retry = false) {
  if (disabled || busy || !validCover(cover)) return;
  busy = true;
  request = new AbortController();
  const { signal } = request;
  feedback = error = '';
  const total = retry ? missing.length : names.length;
  live = {
    title: retry ? 'Création · ' + missing.join(' et ') : 'Création des 3 calques',
    stage: 'Préparation du titre…',
    id: 'overlay',
    since: Date.now(),
  };
  try {
    const prompt = await fetch('/prompt-calque.txt', { signal });
    if (!prompt.ok) throw new Error('Consigne introuvable. Redémarre le Studio.');
    const [base, ...directions] = (await prompt.text()).split(/\r?\n---\r?\n/);
    if (directions.length !== names.length) throw new Error('Consigne incomplète. Redémarre le Studio.');
    const input = JSON.stringify({ mots: cover.title.trim().split(/\s+/u), ambiance: idea.trim() });
    const images = image ? [await reference(image)] : [];
    const { agent, writing } = writingTask('adaptationWriter');
    live.stage = 'Connexion à ChatGPT…';
    let finished = 0,
      received = 0;
    const batch = await Promise.allSettled(
      directions.map(async (direction, index) => {
        if (retry && proposals[index]) return;
        try {
          const text = [base, direction, input].join('\n');
          const { data, cut } = await acp(
            agent,
            { text, writing, images },
            {
              signal,
              started: () => {
                if (live && !finished) live.stage = 'ChatGPT dessine les calques…';
              },
            },
          );
          signal.throwIfAborted();
          const overlay = parseOverlay(cut ? '' : data, cover.title);
          const preview = await previewTitle({ title: cover.title, part: '', overlay });
          signal.throwIfAborted();
          // La première réussite remplace le lot précédent. Le dessin choisi reste appliqué.
          if (!received && !retry) proposals = [];
          received++;
          proposals[index] = { name: names[index], overlay, preview };
        } finally {
          finished++;
          if (live) live.stage = 'Demandes terminées · ' + finished + ' sur ' + total;
        }
      }),
    );
    signal.throwIfAborted();
    const failure = batch.find((r) => r.status === 'rejected');
    if (failure)
      error = received
        ? 'ChatGPT n’a pas pu créer tous les calques. Tu peux relancer ceux qui manquent.'
        : failure.reason?.message || 'Création impossible. Réessaie.';
  } catch (e) {
    if (signal.aborted) feedback = 'Création arrêtée. Tu gardes ton rendu et les calques reçus.';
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
    <Button disabled={disabled||busy||!validCover(cover)} title={!validCover(cover)?'Vérifie le titre et les numéros':disabled||busy?'Enregistrement en cours':undefined} onclick={()=>generate()}>
      Créer 3 calques avec ChatGPT
    </Button>
    </div>
    <p class={hint}>3 demandes en parallèle avec le titre, l’ambiance{image?' et une copie réduite de l’image':''}.</p>
  {/if}
  {#if choices.length}
    <OverlayChoices {choices} selected={cover.overlay} disabled={disabled||busy} {choose}/>
    {#if !live}<p class={hint} role="status">{choices.some(c=>c.overlay===cover.overlay)?'Calque appliqué.':'Choisis un calque pour le voir sur ta miniature.'} Clique sur « Mémoriser la série » pour le garder.</p>{/if}
  {/if}
  {#if !live && cover.overlay}
      <Button size="sm" disabled={disabled||busy||!validCover(cover)} title="PNG transparent · 1 080 × 1 920" onclick={download}>Exporter le calque en PNG</Button>
  {/if}
  {#if error}<Notice tone="danger"><p>{error}</p></Notice>{/if}
  {#if !live && choices.length && missing.length}
    <Button size="sm" disabled={disabled||busy||!validCover(cover)} title="Une demande ChatGPT par calque manquant" onclick={()=>generate(true)}>Relancer {missing.join(' et ')} · {missing.length} demande{missing.length>1?'s':''}</Button>
  {/if}
  {#if feedback}<p class={hint} role="status">{feedback}</p>
  {:else if cover.overlay && !choices.length && !live && !error}<p class={hint}>Mémorise la série pour réutiliser ce calque.</p>{/if}
</section>
