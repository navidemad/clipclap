<script lang="ts">
import Check from '@lucide/svelte/icons/check';
import Clock from '@lucide/svelte/icons/clock';
import Flame from '@lucide/svelte/icons/flame';
import MapPin from '@lucide/svelte/icons/map-pin';
import MessageSquare from '@lucide/svelte/icons/message-square';
import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
import Shuffle from '@lucide/svelte/icons/shuffle';
import SkipForward from '@lucide/svelte/icons/skip-forward';
import Smile from '@lucide/svelte/icons/smile';
import type { Snippet } from 'svelte';
import { type Direction, directions, instructions } from '@/lib/adaptation';
import { characterStyle } from '@/lib/characterStyles';
import { decoupage } from '@/lib/decoupage';
import { scenesLongues, settings, storyWriter, writerName } from '@/lib/settings.svelte';
import { siteName } from '@/lib/tabs';
import CharacterIdeas from './CharacterIdeas.svelte';
import CharacterLibrary from './CharacterLibrary.svelte';
import { card, dialogActions, field, label } from './ui';
import Button from './ui/Button.svelte';
import Dialog from './ui/Dialog.svelte';

let {
  styleId = $bindable(),
  ctype = $bindable(''),
  options = $bindable<Direction[]>([]),
  cible = $bindable<number | undefined>(),
  changes = $bindable(''),
  busy,
  onchange,
  actions,
  besideVideo,
  choosing,
  onnavigate,
}: {
  styleId?: string;
  ctype?: string;
  options?: Direction[];
  cible?: number;
  changes?: string;
  busy?: string;
  onchange?: () => void;
  actions?: Snippet;
  besideVideo?: Snippet;
  choosing?: boolean;
  onnavigate?: (index: number, target?: string) => void;
} = $props();

const selectedStyle = $derived(characterStyle(styleId));
const icons = {
  france: MapPin,
  trash: MessageSquare,
  drama: Flame,
  humour: Smile,
  twist: Shuffle,
  suite: SkipForward,
  courte: Clock,
  longue: Clock,
};
let library: CharacterLibrary;
let optionsPanel: HTMLDivElement;
function skipLibrary() {
  const first = optionsPanel.querySelector<HTMLElement>('button:enabled, textarea:enabled, summary');
  first?.focus();
}
let description = $state<HTMLDialogElement>();
let idea = $state('');
function describe() {
  idea = ctype;
  description?.showModal();
}
function pick(id?: string, type = ctype) {
  styleId = id;
  ctype = type;
  onchange?.();
}
let duree = $state<HTMLDialogElement>();
let secondes = $state<number>();
const plan = $derived(secondes === undefined ? undefined : decoupage(secondes, scenesLongues()));
function appliquer(total?: number) {
  cible = total;
  options = options.filter((id) => id !== 'courte' && id !== 'longue');
  onchange?.();
  duree?.close();
}
function choose(ids: Direction[]) {
  if (ids.includes('courte') || ids.includes('longue')) cible = undefined;
  options = ids;
  onchange?.();
}
</script>

{#snippet choice()}
    <section class="flex min-h-24 items-center gap-3 rounded-card border border-accent/40 bg-accent-soft/50 p-3" aria-label="Personnage choisi" aria-live="polite">
      {#if selectedStyle}
        <img src={selectedStyle.image} class="max-h-20 max-w-24 rounded-md object-contain" alt="" />
      {/if}
      <div class="grid min-w-0 flex-1 justify-items-start gap-1">
        <p class="flex items-center gap-1 text-xs text-accent-hover">
          {#if selectedStyle || ctype.trim()}<Check size={15} aria-hidden="true" />{/if}
          {selectedStyle ? 'Style choisi' : ctype.trim() ? 'Description libre' : 'Personnage par défaut'}
        </p>
        <p class="line-clamp-2 font-semibold wrap-anywhere">{selectedStyle?.label || ctype.trim() || 'Fruit humanoïde'}</p>
        {#if selectedStyle}
          {const current = $derived(selectedStyle)}
          <button type="button" class="text-xs text-link hover:underline" aria-haspopup="dialog" onclick={() => library.show(current)}>Voir le détail</button>
        {:else if ctype.trim()}
          <button type="button" class="text-xs text-link hover:underline" aria-haspopup="dialog" disabled={!!busy} title={busy} onclick={describe}>Modifier ma description</button>
        {/if}
      </div>
      {#if selectedStyle || ctype.trim()}
        {const reset = $derived(selectedStyle && ctype.trim() ? 'Revenir au type libre' : 'Rétablir le personnage par défaut · Fruit humanoïde')}
        <button type="button" class="p-1 text-link hover:text-fg" disabled={!!busy} title={busy || reset} onclick={() => pick(undefined, selectedStyle ? ctype : '')}>
          <RotateCcw size={17} aria-hidden="true" /><span class="sr-only">{reset}</span>
        </button>
      {/if}
    </section>
{/snippet}

{#snippet request()}
  <a class="line-clamp-2 text-sm text-link underline wrap-anywhere" href="#adaptOptions" onclick={e=>{if(onnavigate){e.preventDefault();onnavigate(1,'adaptOptions')}}}>
    Ton et durée{#if cible} · {cible} s{/if}{#each directions.filter(o => options.includes(o.id)) as option (option.id)}{' · '}{option.label}{/each} · Modifier
  </a>
  {#if changes.trim()}
    <!-- svelte-ignore a11y_no_noninteractive_tabindex (défilement clavier) -->
    <p role="region" aria-label="Consigne" tabindex="0" class="max-h-24 overflow-auto text-sm wrap-anywhere">{changes}</p>{/if}
  {@render actions?.()}
{/snippet}

{#if besideVideo && !choosing}
  <section class="{card} grid min-w-0 gap-2">
    <h2 class="text-lg font-semibold">Ton adaptation</h2>
    {@render besideVideo()}
    {@render choice()}
    {@render request()}
  </section>
{/if}
<div id="styleChoices" tabindex="-1" class={besideVideo ? choosing ? 'min-w-0' : 'hidden' : 'contents'}>
<button type="button" class="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-control focus:bg-raised focus:p-3 focus:text-link" onclick={skipLibrary}>Passer la bibliothèque de personnages</button>
<!-- Deux colonnes : la bibliothèque, puis la demande qui reste sous les yeux pendant le choix. -->
<div class="grid grid-cols-[minmax(0,1fr)_clamp(360px,32vw,520px)] items-start gap-3">
  <CharacterLibrary bind:this={library} value={styleId} {busy} onpick={pick} ondescribe={describe} />
  <div class="sticky top-[calc(var(--bandeau,0px)+0.75rem)] grid min-w-0 grid-cols-1 gap-3">
    {#if !besideVideo || choosing}{@render choice()}{/if}
    <div bind:this={optionsPanel} class="grid grid-cols-1 gap-2 rounded-card border border-border-strong bg-surface p-3">
      {#if !besideVideo}{@render request()}{/if}
      {#if besideVideo && choosing}
        <h2 class="text-lg font-semibold">Ta demande</h2>
        {@render besideVideo()}
      {/if}
      <div class="flex items-center justify-between gap-2">
        <h3 id="adaptOptions" tabindex="-1" class="scroll-mt-4 text-lg font-semibold">Les réglages</h3>
        {#if options.length || cible}
          <button type="button" class="flex items-center gap-1 text-xs text-fg-muted hover:text-fg" disabled={!!busy} title={busy} onclick={() => {cible=undefined; choose([])}}>
            <RotateCcw size={14} aria-hidden="true" />Tout décocher
          </button>
        {/if}
      </div>
      <div role="group" aria-label="Réglages de l’adaptation" class="flex flex-wrap gap-1.5">
        {#each directions as option (option.id)}
          {const Icon = $derived(icons[option.id])}
          {const active = $derived(options.includes(option.id))}
          <button type="button" disabled={!!busy} title={busy || option.text} aria-pressed={active}
            class="flex min-h-8 items-center gap-1.5 rounded-full border border-border-strong bg-card px-2.5 py-1 text-left text-xs font-medium hover:border-accent aria-pressed:border-accent aria-pressed:bg-accent-soft"
            onclick={() => choose(active ? options.filter(id => id !== option.id) : [...options.filter(id=>!(id==='courte'&&option.id==='longue'||id==='longue'&&option.id==='courte')), option.id])}>
            <!-- La coche remplace le pictogramme : le choix ne se lit pas à la couleur seule. -->
            {#if active}<Check size={16} strokeWidth={3} class="shrink-0 text-accent" aria-hidden="true" />
            {:else}<Icon size={16} class="shrink-0 text-fg-muted" aria-hidden="true" />{/if}
            {option.label}
          </button>
        {/each}
      </div>
      <div>
        <Button size="sm" aria-haspopup="dialog" disabled={!!busy} title={busy} onclick={()=>{secondes=cible??75; duree?.showModal()}}>
          {cible?'Durée personnalisée · '+cible+' s':'Durée personnalisée'}
        </Button>
      </div>
      <label class={label}>Une instruction en plus
        <textarea class="{field} text-sm font-normal" rows="2" placeholder="Ex. La dernière scène se passe à un mariage." disabled={!!busy} bind:value={changes} {onchange}></textarea>
      </label>
      <details class="border-t border-border-strong pt-3">
        <summary class="cursor-pointer text-xs text-link">Voir ma demande</summary>
        <div class="mt-2 grid gap-2 text-xs text-fg-muted">
          <p class="font-semibold wrap-anywhere text-fg">{selectedStyle?.label || ctype.trim() || 'Fruit humanoïde'}</p>
          {#if selectedStyle}<p>{selectedStyle.prompt}</p>{/if}
          {#if options.length}<p class="whitespace-pre-line">{instructions(options)}</p>{/if}
          {#if cible}<p>Durée cible · {cible} s</p>{/if}
          {#if changes.trim()}<p class="wrap-anywhere whitespace-pre-wrap">{changes}</p>{/if}
        </div>
      </details>
      {#if besideVideo && choosing}
        {@render actions?.()}
        <div class="flex flex-wrap items-center justify-between gap-2 text-sm">
          <a class="text-link underline" href="#sourcePanel" onclick={e=>{e.preventDefault();onnavigate?.(0)}}>Revoir la source</a>
          {#if !busy}<a class="font-semibold text-link hover:underline" href="#askAdaptation" onclick={e=>{e.preventDefault();onnavigate?.(1,'askAdaptation')}}>Aller au bouton d’envoi</a>{/if}
        </div>
      {/if}
    </div>
  </div>
</div>
</div>

<Dialog heading="Décris ton personnage" width="short" bind:element={description} aria-labelledby="describeTitle" onclick={(e) => { if (e.target === description) description?.close(); }}>
  <div class="grid gap-4">
    {#if selectedStyle}<p class="text-sm text-fg-muted">Ta description remplacera le style « {selectedStyle.name} ».</p>{/if}
    <label class={label}>Type de personnage
      <textarea class="{field} font-normal" rows="3" placeholder="Ex. Un flacon de parfum en costume de soirée" bind:value={idea}></textarea>
    </label>
    <CharacterIdeas value={idea} {busy} onpick={(value) => idea = value} />
    <div class={dialogActions}>
      <Button onclick={() => description?.close()}>Annuler</Button>
      <Button variant="primary" disabled={!!busy || !idea.trim()} title={busy || (!idea.trim() ? 'Décris ton personnage ou choisis une idée' : undefined)}
        onclick={() => { pick(undefined, idea.trim()); description?.close(); }}>Utiliser ma description</Button>
    </div>
  </div>
</Dialog>

<Dialog heading="Durée personnalisée" aria-label="Durée personnalisée" width="short" bind:element={duree}>
  <form class="grid gap-4 text-sm" onsubmit={e=>{e.preventDefault();if(plan&&!busy)appliquer(plan.total)}}>
    <label class={label}>Durée du film en secondes
      <input class={field} type="number" min="6" max="600" step="1" required bind:value={secondes}/>
    </label>
    <div aria-live="polite" class="grid gap-1">
      {#if plan}
        {#if secondes!==plan.total}<p class="text-warning">Avec des scènes de 6, 10 ou 15 s, la durée la plus proche est de {plan.total} s.</p>{/if}
        <p class="font-semibold">{plan.scenes.length} scène{plan.scenes.length>1?'s':''} · {plan.repartition}</p>
        <p class="text-fg-muted">{writerName(storyWriter())} répartira ces durées selon l’histoire. La durée finale dépendra des clips reçus de {siteName(settings.moteurVideo)}.</p>
      {:else}
        <p>Indique un nombre entier de 6 à 600 secondes.</p>
      {/if}
    </div>
    <div class={dialogActions}>
      {#if cible}<Button disabled={!!busy} title={busy} onclick={()=>appliquer()}>Retirer la cible</Button>{/if}
      <Button onclick={()=>duree?.close()}>Annuler</Button>
      <Button variant="primary" type="submit" disabled={!plan||!!busy} title={busy||(!plan?'Vérifie la durée.':undefined)}>{plan?'Appliquer '+plan.total+' s':'Appliquer'}</Button>
    </div>
  </form>
</Dialog>
