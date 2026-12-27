<script lang="ts">
import { departDe } from '@/lib/creation';
import { draft } from '@/lib/draft.svelte';
import { FILM_SCRIPT } from '@/lib/sourceFilm';
import { card } from '../ui';
import Button from '../ui/Button.svelte';
import Notice from '../ui/Notice.svelte';
import ImagesCles from './ImagesCles.svelte';
import SourceAcquire from './SourceAcquire.svelte';
import Transcript from './Transcript.svelte';

// La vidéo ou le texte de départ. Avant la source, une seule chose à faire ; ensuite, la vidéo, ce qui se dit et les images clés.
let { chat, writingStatus, modelSize }: { chat: boolean; writingStatus: string; modelSize: string } = $props();
const D = $derived(draft.d);
const depart = $derived(departDe(D));
const dis = $derived(draft.busy);
/** Rien à relire encore : ni vidéo, ni lien lu, ni texte. */
const vide = $derived(depart !== 'texte' && !draft.videoUrl && !D.url && !D.transcript && !D.frames.length);
/** Le texte est la source : il passe devant, la vidéo n’est qu’un complément. */
const texteSeul = $derived(depart === 'texte' && !draft.videoUrl);
let video = $state<HTMLVideoElement>();
let changer = $state(false);
</script>

{#snippet avancement()}
  {#if dis && writingStatus}
    <Notice tone="info" title={writingStatus}>{#snippet aside()}<Button size="sm" onclick={() => draft.abort()}>Arrêter</Button>{/snippet}</Notice>
  {/if}
{/snippet}

{#snippet apport()}
  <div class="grid min-w-0 gap-bloc">
    {#if draft.videoUrl}
      <!-- svelte-ignore a11y_media_has_caption -->
      <video bind:this={video} src={draft.videoUrl} controls playsinline class="aspect-[9/16] max-h-[58vh] w-full rounded-lg bg-sunk object-contain"></video>
      {#if D.author || D.desc}
        <p class="text-xs text-fg-muted wrap-anywhere">{#if D.author}@{D.author}{D.duration ? `, ${D.duration} s` : ''}. {/if}{D.desc}</p>
      {/if}
      <Button class="justify-self-start" size="sm" aria-expanded={changer} disabled={dis} title={dis ? draft.status : undefined} onclick={() => (changer = !changer)}>{changer ? 'Garder cette vidéo' : chat ? 'Changer la source' : 'Changer de vidéo'}</Button>
    {:else}
      {#if D.url.includes('tiktok.com/')}<p class="text-sm text-fg-muted">La vidéo n’a pas pu être téléchargée. Enregistre-la depuis TikTok, puis dépose-la ici.</p>
      {:else if D.tsource === FILM_SCRIPT}<p role="status" class="text-sm text-fg-muted">La vidéo source manque. Cette variante reprend les scènes et les répliques du film. Tu peux aussi ajouter la vidéo ici.</p>
      {:else}
        <h3 class="font-semibold">Tu as aussi la vidéo ?</h3>
        <p class="text-sm text-fg-muted">Facultatif. L’IA voit alors les décors et les gestes, pas seulement les mots.</p>
      {/if}
    {/if}
    {#if changer || !draft.videoUrl}
      {#if chat}<p class="text-sm text-fg-muted">Une nouvelle vidéo ouvre un nouveau projet. Celui-ci reste dans ta liste.</p>{/if}
      <SourceAcquire />
    {/if}
  </div>
{/snippet}
{#snippet dialogues()}
  <div class="grid min-w-0 gap-cartes">
    <section class="{card} grid gap-bloc"><Transcript {video} {modelSize} /></section>
    {#if D.frames.length}<ImagesCles {chat} {video} />{/if}
  </div>
{/snippet}

<section id="sourcePanel" tabindex="-1" aria-label="Aperçu de la source" class="grid min-w-0 gap-cartes">
  {@render avancement()}
  {#if vide}
    <div class="{card} grid gap-bloc"><SourceAcquire seul={depart === 'video' ? 'video' : 'lien'} principal /></div>
  {:else}
    {#if texteSeul}
      <div class="grid grid-cols-[minmax(0,1fr)_var(--panneau-large)] items-start gap-cartes">{@render dialogues()}{@render apport()}</div>
    {:else}
      <div class="grid grid-cols-[var(--panneau-etroit)_minmax(0,1fr)] items-start gap-cartes">{@render apport()}{@render dialogues()}</div>
    {/if}
  {/if}
</section>
