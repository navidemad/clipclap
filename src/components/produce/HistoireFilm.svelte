<script lang="ts">
import UserRound from '@lucide/svelte/icons/user-round';
import { histoire, verrouCommun } from '@/lib/histoire';
import type { Package } from '@/lib/parse';
import { production } from '@/lib/production.svelte';
import { durationLabel, sceneCount, sentenceStart } from '@/lib/text';
import DialogueEditor from '../DialogueEditor.svelte';
import { carteListe, sectionHead } from '../ui';
import Button from '../ui/Button.svelte';

// Page Histoire d’un film en production (DESIGN.md, « Histoire du film ») : personnages à gauche, scènes à droite,
// sans onglets. Les trois onglets Personnages, Adaptation et Scénario restent ceux de l’écriture, dans Créer.
let {
  film,
  onview,
  retour,
  onretour,
}: { film: Package; onview: (src: string, video: boolean, imageKey?: string) => void; retour: string; onretour: () => void } = $props();

const { personnages, scenes } = $derived(histoire(film));
const durees = $derived(new Map(production.timeline.map((s) => [s.n, s.dur])));
const verrou = $derived(verrouCommun(scenes.filter((s) => s.lines.length).map((s) => production.dialogueLock(s.scene.n))));
let repere = $state('');
</script>

{#snippet vignette(out: string, nom: string, forme: string)}
  {const src = $derived(production.ready[out] ? production.urls[out] : undefined)}
  {#if src}
    <button type="button" class="{forme} overflow-hidden rounded-md bg-sunk" aria-label="Agrandir : {nom}" onclick={() => onview(src, false, out)}>
      <img {src} alt="" class="size-full object-cover" />
    </button>
  {:else}
    <div class="{forme} grid place-items-center rounded-md border border-dashed border-border-strong bg-sunk p-1 text-center text-xs text-fg-subtle">
      {#if out.startsWith('char:')}<UserRound size={24} strokeWidth={1.25} aria-hidden="true" /><span class="sr-only">Planche à venir</span>{:else}Image à venir{/if}
    </div>
  {/if}
{/snippet}

<section aria-labelledby="tHistoire" class="grid gap-3 [overflow-wrap:anywhere]">
  <div class={sectionHead}>
    <h2 id="tHistoire" tabindex="-1" class="text-lg font-semibold">Histoire</h2>
    <span class="grow text-sm text-fg-muted">{sceneCount(scenes.length)} · {production.durationSummary}</span>
    <Button size="sm" onclick={onretour}>{retour}</Button>
  </div>
  {#if verrou}<p class="text-sm text-fg-muted">{verrou}</p>{/if}
  <div class="grid grid-cols-[var(--panneau-etroit)_minmax(0,1fr)] items-start gap-cartes">
    <!-- svelte-ignore a11y_no_noninteractive_tabindex (défilement clavier quand la distribution dépasse la fenêtre) -->
    <section aria-label="Personnages de l’histoire" tabindex="0"
      class="sticky top-sous-bandeau grid max-h-fenetre-libre gap-bloc overflow-y-auto">
      <h3 class="text-sm font-semibold">Personnages</h3>
      {#each personnages as { nom, char, out, repliques } (out)}
        <article class="{carteListe} grid grid-cols-[var(--colonne-vignette)_minmax(0,1fr)] items-start gap-bloc text-sm">
          {@render vignette(out, `planche de ${nom}`, 'aspect-[3/4] w-full')}
          <div class="grid justify-items-start gap-2">
            <h4 class="font-semibold">{nom}</h4>
            <p class="text-fg-muted">{char.desc}</p>
            {#if repliques}
              <Button size="sm" onclick={() => (repere = repere === nom ? '' : nom)}>{repere === nom ? 'Ne plus repérer' : 'Repérer'} ses répliques · {repliques}</Button>
            {:else}<p class="text-xs text-fg-muted">Aucune réplique à son nom</p>{/if}
          </div>
          {#if char.voice}
            <details class="col-span-2 text-xs text-fg-muted"><summary class="cursor-pointer">Voix</summary><p class="mt-1">{char.voice}</p></details>
          {/if}
        </article>
      {:else}<p class="text-sm text-fg-muted">Ce scénario ne précise pas les personnages.</p>{/each}
    </section>
    <ol class="@container grid min-w-0 gap-bloc" aria-label="Scènes de l’histoire">
      {#each scenes as { scene, lines, notes } (scene.n)}
        <li>
          <article class="{carteListe} grid grid-cols-[var(--colonne-vignette)_minmax(0,1fr)] items-start gap-bloc text-sm">
            {@render vignette(`scene:${scene.n}`, `image de départ, scène ${scene.n}`, 'aspect-[9/16] w-full')}
            <div class="grid content-start gap-bloc @min-[840px]:grid-cols-2 @min-[840px]:gap-x-sections">
              <div class="grid content-start gap-2">
                <h3 class="font-semibold">Scène {scene.n} · {scene.title} · <span class="text-fg-muted">{durationLabel(durees.get(scene.n) ?? scene.dur)}</span></h3>
                {#if scene.change}<p class="text-fg-muted">{sentenceStart(scene.change)}</p>{/if}
              </div>
              <div class="grid content-start gap-2">
                {#each lines as { name, text }, i (i)}
                  <p class="-ml-2 border-l-4 pl-1 {repere && repere === name ? 'border-accent bg-card-hover' : 'border-transparent'}">{#if name}<strong>{name}</strong>{' · '}{/if}{text}</p>
                {:else}<p class="text-fg-muted">Aucune réplique reconnue.</p>{/each}
                {#if lines.length && !verrou}<DialogueEditor {scene} demo={false} />{/if}
              </div>
              {#if notes.length}
                <details class="text-fg-muted @min-[840px]:col-span-2">
                  <summary class="cursor-pointer">Consignes pour l’IA</summary>
                  {#each notes as note, i (i)}<p class="mt-1 max-w-[80ch] whitespace-pre-wrap">{note}</p>{/each}
                </details>
              {/if}
            </div>
          </article>
        </li>
      {/each}
    </ol>
  </div>
</section>
