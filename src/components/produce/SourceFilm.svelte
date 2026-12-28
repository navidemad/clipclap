<script lang="ts">
import ArrowLeft from '@lucide/svelte/icons/arrow-left';
import ExternalLink from '@lucide/svelte/icons/external-link';
import UserRound from '@lucide/svelte/icons/user-round';
import { onMount } from 'svelte';
import { directions } from '@/lib/adaptation';
import { characterStyle } from '@/lib/characterStyles';
import { rangerFiche } from '@/lib/ficheFilm';
import { cap, norm, type Package } from '@/lib/parse';
import { production } from '@/lib/production.svelte';
import { ficheScenario, lireSource, presenterSource, type SourceFilm } from '@/lib/sourceFilm';
import { durationLabel } from '@/lib/text';
import StepHead from '../StepHead.svelte';
import { card, carteListe, lienIcone, sectionHead } from '../ui';
import Button from '../ui/Button.svelte';
import Notice from '../ui/Notice.svelte';
import { iconeFiche } from './iconesFiche';
import SourceParoles from './SourceParoles.svelte';

// Étape Source d’un film : ce dont il part, en lecture seule. La page suit ce que le projet a gardé
// (vidéo, images clés, texte, idée), pas un type unique ; sans rien de tout cela, le scénario prend la place.
// Les scènes se lisent dans Histoire, juste à côté : elles ne sont pas répétées ici.
let {
  film,
  retour,
  onretour,
  onview,
}: {
  film: Package;
  retour: string;
  onretour: () => void;
  onview: (src: string, video: boolean, imageKey?: string) => void;
} = $props();
let source = $state.raw<SourceFilm>();
let video = $state<string>();
let erreur = $state(false);
let lecteur = $state<HTMLVideoElement>();
let instant = $state(0);
onMount(() => {
  let actif = true;
  let url = '';
  lireSource(film.id)
    .then((lue) => {
      if (!actif) return;
      if (lue.video instanceof Blob) url = URL.createObjectURL(lue.video);
      video = url || (typeof lue.video === 'string' ? lue.video : undefined);
      source = lue;
    })
    .catch(() => (erreur = true));
  return () => {
    actif = false;
    if (url) URL.revokeObjectURL(url);
  };
});
const d = $derived(source?.brouillon);
const tete = $derived(source ? presenterSource(source) : { titre: 'Source du film', aide: '' });
const media = $derived(!!video || !!d?.frames.length);
const fiche = $derived(ficheScenario(film.meta));
const { faits, recit } = $derived(rangerFiche(fiche.lignes));
const style = $derived(characterStyle(d?.styleId));
const reglages = $derived(d ? directions.filter(({ id }) => d.options.includes(id)).map(({ label }) => label) : []);
function aller(secondes: number) {
  if (!lecteur) return;
  lecteur.currentTime = secondes;
  instant = secondes;
}
</script>

{#snippet ligne(nom: string, valeur: string)}
  <div class="grid gap-1"><dt class="text-xs text-fg-muted">{nom}</dt><dd>{valeur}</dd></div>
{/snippet}

{#snippet enBref()}
  <section class="{card} grid gap-cartes" aria-labelledby="tFiche">
    <h3 id="tFiche" class="text-lg font-semibold">Le scénario en bref</h3>
    {#if fiche.phrase}<p>{fiche.phrase}</p>{/if}
    <dl class="grid gap-bloc text-sm">
      {#each faits as { nom, valeur }, i (i)}
        {const Icone = $derived(iconeFiche(nom))}
        <div class="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-bloc">
          <Icone size={20} class="row-span-2 mt-0.5 text-link" aria-hidden="true" />
          <dt class="text-xs text-fg-muted">{nom}</dt>
          <dd>{valeur}</dd>
        </div>
      {/each}
    </dl>
    {#each fiche.notes as note, i (i)}<p class="text-sm text-fg-muted">{note}</p>{/each}
  </section>
{/snippet}

{#snippet personnages()}
  {#if film.chars.length}
    <section class="grid gap-bloc" aria-labelledby="tSourcePersos">
      <div class={sectionHead}><h3 id="tSourcePersos" class="text-lg font-semibold">Personnages</h3><span class="text-sm text-fg-muted">{film.chars.length}</span></div>
      <!-- Trois à six en général : ils tiennent sur une ligne, en vignettes verticales. -->
      <ul class="flex flex-wrap gap-bloc">
        {#each film.chars as c (c.name)}
          {const cle = $derived(`char:${norm(c.name)}`)}
          <li class="{carteListe} grid max-w-80 min-w-0 grow basis-[150px] content-start gap-bloc">
            {#if production.ready[cle] && production.urls[cle]}
              <button type="button" class="aspect-[3/4] w-full overflow-hidden rounded-md bg-sunk" aria-label="Agrandir : planche de {cap(c.name)}" onclick={() => onview(production.urls[cle], false, cle)}><img src={production.urls[cle]} alt="" class="size-full object-cover object-top" /></button>
            {:else}
              <div class="grid aspect-[3/4] w-full place-items-center rounded-md border border-dashed border-border-strong bg-sunk text-fg-subtle"><UserRound size={32} strokeWidth={1.25} aria-hidden="true" /><span class="sr-only">Planche à venir</span></div>
            {/if}
            <div class="grid gap-1 text-sm"><h4 class="font-semibold">{cap(c.name)}</h4><p class="text-fg-muted">{c.desc}</p></div>
          </li>
        {/each}
      </ul>
    </section>
  {/if}
{/snippet}

{#snippet histoire()}
  {#if recit.length}
    <section class="grid gap-bloc" aria-labelledby="tRecit">
      <div class={sectionHead}><h3 id="tRecit" class="text-lg font-semibold">L’histoire en détail</h3></div>
      <dl class="grid grid-cols-[repeat(auto-fit,minmax(300px,1fr))] gap-bloc text-sm">
        {#each recit as { nom, valeur }, i (i)}
          {const Icone = $derived(iconeFiche(nom))}
          <div class="{carteListe} grid content-start gap-2">
            <dt class="flex items-center gap-2 font-semibold"><Icone size={18} class="shrink-0 text-link" aria-hidden="true" />{nom}</dt>
            <dd class="text-fg-muted">{valeur}</dd>
          </div>
        {/each}
      </dl>
    </section>
  {/if}
{/snippet}

<div class="grid gap-cartes">
  <StepHead path="Source" title={tete.titre} sub={tete.aide}><Button onclick={onretour}><ArrowLeft size={16} aria-hidden="true" />{retour}</Button></StepHead>
  {#if erreur}
    <Notice tone="danger"><p>Source illisible. Redémarre ClipClap, puis rouvre cette page.</p></Notice>
  {:else if !source}
    <p role="status" class="text-sm text-fg-muted">Lecture de la source…</p>
  {:else}
    <div class="grid items-start gap-cartes wrap-anywhere {media ? 'grid-cols-[var(--panneau-etroit)_minmax(0,1fr)_var(--panneau-etroit)]' : 'grid-cols-[minmax(0,1fr)_var(--panneau-large)]'}">
      {#if d && media}
          <section class="sticky top-sous-bandeau grid gap-bloc" aria-label="Vidéo source">
            {#if video}
              <!-- svelte-ignore a11y_media_has_caption -->
              <video bind:this={lecteur} src={video} controls playsinline class="aspect-[9/16] max-h-[52vh] w-full rounded-lg bg-sunk object-contain" ontimeupdate={() => (instant = lecteur?.currentTime ?? 0)}></video>
            {/if}
            {#if d.frames.length}
              <div class="grid gap-2">
                <h3 class="text-sm font-semibold">Images clés</h3>
                <div class="grid gap-2 {video ? 'grid-cols-6' : 'grid-cols-3'}">
                  {#each d.frames as f, i (i)}
                    {#snippet image()}
                      <img src={f.data} alt="Image clé {i + 1}" class="aspect-[9/16] w-full rounded-sm object-cover" />
                      <span class="mt-1 block text-center text-xs tabular-nums text-fg-muted">{durationLabel(f.t)}</span>
                    {/snippet}
                    {#if video}<button type="button" class="min-w-0 rounded-sm hover:ring-2 hover:ring-link" title="Aller à ce moment de la vidéo" onclick={() => aller(f.t)}>{@render image()}</button>
                    {:else}<div class="min-w-0">{@render image()}</div>{/if}
                  {/each}
                </div>
              </div>
            {/if}
          </section>
      {/if}
      <div class="grid min-w-0 gap-sections">
        {#if d}
          {#if d.url || d.desc}
            <section class="grid justify-items-start gap-2 text-sm" aria-label="Publication d’origine">
              {#if d.desc}<p class="whitespace-pre-line">{d.desc}</p>{/if}
              {#if d.duration}<p class="text-fg-muted">{durationLabel(d.duration)}</p>{/if}
              {#if /^https:\/\//i.test(d.url)}<a class="{lienIcone} text-link" target="_blank" rel="noopener noreferrer" href={d.url}>Voir sur TikTok<ExternalLink size={14} aria-hidden="true" /></a>{/if}
            </section>
          {/if}
          {#if d.idea != null}
            <section class="grid gap-bloc" aria-labelledby="tIdee">
              <div class={sectionHead}><h3 id="tIdee" class="text-lg font-semibold">Ton idée</h3></div>
              <p class="max-w-[70ch] whitespace-pre-line">{d.idea}</p>
            </section>
          {:else}
            <SourceParoles brouillon={d} {instant} onaller={video ? aller : undefined} />
          {/if}
        {/if}
        {#if !media}{@render personnages()}{@render histoire()}{/if}
      </div>
      <div class="grid min-w-0 gap-sections">
        {#if d}
          <section class="grid gap-bloc" aria-labelledby="tDemande">
            <div class={sectionHead}><h3 id="tDemande" class="text-lg font-semibold">Ta demande</h3></div>
            <div class="flex gap-bloc">
              {#if style}<img src={style.image} alt="" class="aspect-[3/4] w-16 shrink-0 self-start rounded-sm object-cover" />{/if}
              <dl class="grid min-w-0 content-start gap-bloc text-sm">
                {@render ligne('Personnages', style?.label || d.ctype?.trim() || 'Fruit humanoïde')}
                {@render ligne('Façon de faire', d.idea != null ? (d.reinvent ? 'Trois pistes au choix' : 'Idée développée directement') : d.reinvent ? 'Concept réinventé' : 'Adaptation fidèle')}
                {#if d.cible}{@render ligne('Durée demandée', durationLabel(d.cible))}{/if}
                {#if reglages.length}{@render ligne('Réglages', reglages.join(', '))}{/if}
                {#if d.changes?.trim()}{@render ligne('Précisions', d.changes.trim())}{/if}
                {#if d.pistesRadar?.actions.length}{@render ligne('Pistes du Radar', d.pistesRadar.actions.join(' '))}{/if}
              </dl>
            </div>
          </section>
        {/if}
        {@render enBref()}
      </div>
    </div>
    {#if media}{@render personnages()}{@render histoire()}{/if}
  {/if}
</div>
