<script lang="ts">
import ChevronDown from '@lucide/svelte/icons/chevron-down';
import Film from '@lucide/svelte/icons/film';
import RefreshCw from '@lucide/svelte/icons/refresh-cw';
import Square from '@lucide/svelte/icons/square';
import { departDe } from '@/lib/creation';
import { draft } from '@/lib/draft.svelte';
import { FILM_SCRIPT } from '@/lib/sourceFilm';
import { card, voletTitre } from '../ui';
import Button from '../ui/Button.svelte';
import Notice from '../ui/Notice.svelte';
import FaconDeFaire from './FaconDeFaire.svelte';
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
    <Notice tone="info" title={writingStatus}>{#snippet aside()}<Button size="sm" onclick={() => draft.abort()}><Square size={14} aria-hidden="true" />Arrêter</Button>{/snippet}</Notice>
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
      <Button class="justify-self-start" size="sm" aria-expanded={changer} disabled={dis} title={dis ? draft.status : undefined} onclick={() => (changer = !changer)}><RefreshCw size={14} aria-hidden="true" />{changer ? 'Garder cette vidéo' : chat ? 'Changer la source' : 'Changer de vidéo'}</Button>
    {:else}
      {#if D.url.includes('tiktok.com/')}<p class="text-sm text-fg-muted">La vidéo n’a pas pu être téléchargée. Enregistre-la depuis TikTok, puis dépose-la ici.</p>
      {:else if D.tsource === FILM_SCRIPT}<p role="status" class="text-sm text-fg-muted">La vidéo source manque. Cette variante reprend les scènes et les répliques du film. Tu peux aussi ajouter la vidéo ici.</p>
      {:else}
        <p class="text-sm text-fg-muted">L’IA voit alors les décors et les gestes, pas seulement les mots.</p>
      {/if}
    {/if}
    {#if changer || !draft.videoUrl}
      {#if chat}<p class="text-sm text-fg-muted">Une nouvelle vidéo ouvre un nouveau projet. Celui-ci reste dans ta liste.</p>{/if}
      <!-- Même geste qu’au départ. TikTok a refusé la vidéo, ou elle manque : le lien et le fichier sont proposés. -->
      <SourceAcquire seul={draft.videoUrl && !chat && depart !== 'idee' && depart !== 'texte' ? depart : undefined} />
    {/if}
  </div>
{/snippet}
{#snippet dialogues()}
  <div class="grid min-w-0 gap-cartes">
    <section class="{card} grid gap-bloc"><Transcript {video} {modelSize} seul={texteSeul} /></section>
    <!-- Présent dès que la vidéo l’est, texte et images cochés ou non : rien ne bouge sous la souris. -->
    {#if !texteSeul && !chat}<FaconDeFaire />{/if}
    {#if D.frames.length}<ImagesCles {chat} {video} />{/if}
  </div>
{/snippet}

<section id="sourcePanel" tabindex="-1" aria-label="Aperçu de la source" class="grid min-w-0 gap-cartes">
  {@render avancement()}
  {#if vide}
    <div class="{card} grid max-w-[1040px] gap-bloc"><SourceAcquire seul={depart === 'video' ? 'video' : 'lien'} principal /></div>
  {:else if texteSeul}
    <div class="grid max-w-[1040px] gap-cartes">
      {@render dialogues()}
      <!-- Une variante sans sa vidéo d’origine le dit d’emblée. Sinon, la vidéo n’est qu’un complément. -->
      <details class="{card} group" open={D.tsource === FILM_SCRIPT}>
        <summary class={voletTitre}><Film size={16} class="text-link" aria-hidden="true" /><span class="font-semibold">J’ai aussi la vidéo</span><span class="text-fg-muted">Facultatif</span><ChevronDown size={16} class="ml-auto group-open:rotate-180" aria-hidden="true" /></summary>
        <div class="pt-bloc">{@render apport()}</div>
      </details>
      {#if !chat && draft.canAsk()}<FaconDeFaire />{/if}
    </div>
  {:else}
    <div class="grid grid-cols-[var(--panneau-etroit)_minmax(0,1fr)] items-start gap-cartes">{@render apport()}{@render dialogues()}</div>
  {/if}
</section>
