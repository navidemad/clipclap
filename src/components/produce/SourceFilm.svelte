<script lang="ts">
import ExternalLink from '@lucide/svelte/icons/external-link';
import { onMount } from 'svelte';
import { directions } from '@/lib/adaptation';
import { characterStyle } from '@/lib/characterStyles';
import { norm, type Package, repliques } from '@/lib/parse';
import { production } from '@/lib/production.svelte';
import { ficheScenario, lireSource, presenterSource, type SourceFilm } from '@/lib/sourceFilm';
import { durationLabel } from '@/lib/text';
import StepHead from '../StepHead.svelte';
import { sectionHead } from '../ui';
import Button from '../ui/Button.svelte';
import Notice from '../ui/Notice.svelte';
import SourceParoles from './SourceParoles.svelte';

// Étape Source d’un film : ce dont il part, en lecture seule. La page suit ce que le projet a gardé
// (vidéo, images clés, texte, idée), pas un type unique ; sans rien de tout cela, le scénario prend la place.
let { film, retour, onretour }: { film: Package; retour: string; onretour: () => void } = $props();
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
const style = $derived(characterStyle(d?.styleId));
const reglages = $derived(d ? directions.filter(({ id }) => d.options.includes(id)).map(({ label }) => label) : []);
function aller(secondes: number) {
  if (!lecteur) return;
  lecteur.currentTime = secondes;
  instant = secondes;
}
const colonnes = $derived(
  media
    ? 'grid-cols-[clamp(300px,24vw,420px)_minmax(0,1fr)_clamp(300px,26vw,440px)]'
    : d
      ? 'grid-cols-[minmax(0,1fr)_clamp(336px,30vw,520px)]'
      : 'grid-cols-[clamp(336px,30vw,520px)_minmax(0,1fr)]',
);
</script>

{#snippet ligne(nom: string, valeur: string)}
  <div class="grid gap-0.5"><dt class="text-xs text-fg-muted">{nom}</dt><dd>{valeur}</dd></div>
{/snippet}

{#snippet scenario()}
  <section class="grid gap-3" aria-labelledby="tFiche">
    <div class={sectionHead}><h3 id="tFiche" class="text-lg font-semibold">Le scénario</h3></div>
    {#if fiche.phrase}<p>{fiche.phrase}</p>{/if}
    <dl class="grid gap-2.5 text-sm">{#each fiche.lignes as { nom, valeur }, i (i)}{@render ligne(nom, valeur)}{/each}</dl>
    {#each fiche.notes as note, i (i)}<p class="text-sm text-fg-muted">{note}</p>{/each}
  </section>
{/snippet}

{#snippet vignette(cle: string, titre: string, detail: string, texte: string)}
  <li class="flex min-w-0 gap-3 rounded-card border border-border-subtle bg-card p-3">
    {#if production.ready[cle] && production.urls[cle]}<img src={production.urls[cle]} alt="" class="{cle.startsWith('char:') ? 'aspect-[3/4]' : 'aspect-[9/16]'} w-20 shrink-0 self-start rounded-sm bg-sunk object-cover" />{/if}
    <div class="grid min-w-0 content-start gap-1 text-sm">
      <h4 class="font-semibold">{titre}</h4>
      {#if detail}<p class="text-xs text-fg-muted">{detail}</p>{/if}
      {#if texte}<p>{texte}</p>{/if}
    </div>
  </li>
{/snippet}

{#snippet contenu()}
  {#if film.chars.length}
    <section class="grid gap-3" aria-labelledby="tSourcePersos">
      <div class={sectionHead}><h3 id="tSourcePersos" class="text-lg font-semibold">Personnages</h3><span class="text-sm text-fg-muted">{film.chars.length}</span></div>
      <ul class="grid grid-cols-[repeat(auto-fill,minmax(300px,1fr))] gap-3">
        {#each film.chars as c (c.name)}{@render vignette(`char:${norm(c.name)}`, c.name, '', c.desc)}{/each}
      </ul>
    </section>
  {/if}
  <section class="grid gap-3" aria-labelledby="tSourceScenes">
    <div class={sectionHead}><h3 id="tSourceScenes" class="text-lg font-semibold">Scènes</h3><span class="text-sm text-fg-muted">{film.scenes.length}</span></div>
    <ul class="grid grid-cols-[repeat(auto-fill,minmax(300px,1fr))] gap-3">
      {#each film.scenes as s (s.n)}{@render vignette(`scene:${s.n}`, s.title, `Scène ${s.n} · ${durationLabel(s.dur)}`, s.change || repliques(s.vid).join(' '))}{/each}
    </ul>
  </section>
{/snippet}

<div class="grid gap-4">
  <StepHead path="Source" title={tete.titre} sub={tete.aide}><Button onclick={onretour}>{retour}</Button></StepHead>
  {#if erreur}
    <Notice tone="danger"><p>Source illisible. Redémarre le Studio, puis rouvre cette page.</p></Notice>
  {:else if !source}
    <p role="status" class="text-sm text-fg-muted">Lecture de la source…</p>
  {:else}
    <div class="grid items-start gap-5 wrap-anywhere {colonnes}">
      {#if d}
        {#if media}
          <section class="sticky top-[calc(var(--bandeau,0px)+12px)] grid gap-3" aria-label="Vidéo source">
            {#if video}
              <!-- svelte-ignore a11y_media_has_caption -->
              <video bind:this={lecteur} src={video} controls playsinline class="aspect-[9/16] max-h-[52vh] w-full rounded-lg bg-sunk object-contain" ontimeupdate={() => (instant = lecteur?.currentTime ?? 0)}></video>
            {/if}
            {#if d.frames.length}
              <div class="grid gap-1.5">
                <h3 class="text-sm font-semibold">Images clés</h3>
                <div class="grid gap-1.5 {video ? 'grid-cols-6' : 'grid-cols-3'}">
                  {#each d.frames as f, i (i)}
                    {#snippet image()}
                      <img src={f.data} alt="Image clé {i + 1}" class="aspect-[9/16] w-full rounded-sm object-cover" />
                      <span class="mt-0.5 block text-center text-xs tabular-nums text-fg-muted">{durationLabel(f.t)}</span>
                    {/snippet}
                    {#if video}<button type="button" class="min-w-0 rounded-sm hover:ring-2 hover:ring-link" title="Aller à ce moment de la vidéo" onclick={() => aller(f.t)}>{@render image()}</button>
                    {:else}<div class="min-w-0">{@render image()}</div>{/if}
                  {/each}
                </div>
              </div>
            {/if}
          </section>
        {/if}
        <div class="grid min-w-0 gap-5">
          {#if d.url || d.desc}
            <section class="grid justify-items-start gap-1.5 text-sm" aria-label="Publication d’origine">
              {#if d.desc}<p class="whitespace-pre-line">{d.desc}</p>{/if}
              {#if d.duration}<p class="text-fg-muted">{durationLabel(d.duration)}</p>{/if}
              {#if /^https:\/\//i.test(d.url)}<a class="inline-flex items-center gap-1.5 text-link hover:underline" target="_blank" rel="noopener noreferrer" href={d.url}>Voir sur TikTok<ExternalLink size={14} aria-hidden="true" /></a>{/if}
            </section>
          {/if}
          {#if d.idea != null}
            <section class="grid gap-3" aria-labelledby="tIdee">
              <div class={sectionHead}><h3 id="tIdee" class="text-lg font-semibold">Ton idée</h3></div>
              <p class="max-w-[70ch] whitespace-pre-line">{d.idea}</p>
            </section>
          {:else}
            <SourceParoles brouillon={d} {instant} onaller={video ? aller : undefined} />
          {/if}
          {#if !media}{@render contenu()}{/if}
        </div>
        <div class="grid min-w-0 gap-5">
          <section class="grid gap-3" aria-labelledby="tDemande">
            <div class={sectionHead}><h3 id="tDemande" class="text-lg font-semibold">Ta demande</h3></div>
            <div class="flex gap-3">
              {#if style}<img src={style.image} alt="" class="aspect-[3/4] w-16 shrink-0 self-start rounded-sm object-cover" />{/if}
              <dl class="grid min-w-0 content-start gap-2.5 text-sm">
                {@render ligne('Personnages', style?.label || d.ctype?.trim() || 'Fruit humanoïde')}
                {@render ligne('Façon de faire', d.idea != null ? (d.reinvent ? 'Trois pistes au choix' : 'Idée développée directement') : d.reinvent ? 'Concept réinventé' : 'Adaptation fidèle')}
                {#if d.cible}{@render ligne('Durée demandée', durationLabel(d.cible))}{/if}
                {#if reglages.length}{@render ligne('Réglages', reglages.join(', '))}{/if}
                {#if d.changes?.trim()}{@render ligne('Précisions', d.changes.trim())}{/if}
                {#if d.pistesRadar?.actions.length}{@render ligne('Pistes du Radar', d.pistesRadar.actions.join(' '))}{/if}
              </dl>
            </div>
          </section>
          {@render scenario()}
        </div>
      {:else}
        {@render scenario()}
        <div class="grid min-w-0 gap-5">{@render contenu()}</div>
      {/if}
    </div>
  {/if}
</div>
