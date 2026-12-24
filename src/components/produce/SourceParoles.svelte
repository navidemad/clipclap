<script lang="ts">
import type { Draft } from '@/lib/draft.svelte';
import { reportIssue, toast } from '@/lib/feedback.svelte';
import { paroles } from '@/lib/sourceFilm';
import { sectionHead, segment, segmentGroup } from '../ui';
import Button from '../ui/Button.svelte';

// Ce qui se dit dans la source. Avec la vidéo et des sous-titres calés, chaque réplique mène à son moment.
let {
  brouillon,
  instant,
  onaller,
}: {
  brouillon: Pick<Draft, 'transcript' | 'tsource' | 'sourceCues' | 'translation'>;
  /** Position du lecteur, en secondes */
  instant: number;
  onaller?: (secondes: number) => void;
} = $props();
const lu = $derived(paroles(brouillon));
let francais = $state(false);
const lignes = $derived((francais && lu.francais) || lu.original);
const courante = $derived(onaller ? lignes.findLastIndex((l) => l.debut !== undefined && l.debut <= instant) : -1);
const minute = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
async function copier() {
  try {
    await navigator.clipboard.writeText(lignes.map((l) => l.texte).join('\n'));
    toast('Texte copié.');
  } catch {
    reportIssue('Copie impossible. Sélectionne le texte pour le copier.');
  }
}
</script>

<section class="grid min-w-0 gap-3" aria-labelledby="tParoles">
  <div class={sectionHead}>
    <h3 id="tParoles" class="text-lg font-semibold">Transcription</h3>
    <span class="grow text-xs text-fg-muted">{lignes.length ? brouillon.tsource || 'Collée à la main' : ''}</span>
    {#if lu.francais}
      <div class={segmentGroup} role="group" aria-label="Langue de la transcription">
        {#each [false, true] as choix (choix)}<button type="button" class={segment} aria-pressed={francais === choix} onclick={() => (francais = choix)}>{choix ? 'Français' : 'Original'}</button>{/each}
      </div>
    {/if}
    {#if lignes.length}<Button size="sm" variant="ghost" onclick={copier}>Copier</Button>{/if}
  </div>
  {#if lignes.length}
    <ol class="grid gap-0.5 text-sm wrap-anywhere">
      {#each lignes as { debut, texte }, i (i)}
        <li>
          {#if onaller && debut !== undefined}
            <button type="button" class="flex w-full items-baseline gap-3 rounded-control px-2 py-1.5 text-left hover:bg-card-hover {i === courante ? 'bg-card-hover' : ''}"
              aria-current={i === courante ? 'true' : undefined} onclick={() => onaller(debut)}>
              <span class="w-10 shrink-0 text-xs tabular-nums text-link"><span class="sr-only">Aller à </span>{minute(debut)}</span><span>{texte}</span>
            </button>
          {:else}
            <p class="flex items-baseline gap-3 py-1.5">{#if debut !== undefined}<span class="w-10 shrink-0 text-xs tabular-nums text-fg-muted">{minute(debut)}</span>{/if}<span>{texte}</span></p>
          {/if}
        </li>
      {/each}
    </ol>
  {:else}
    <p class="text-sm text-fg-muted">Pas de dialogue enregistré. L’adaptation s’appuie sur les images clés.</p>
  {/if}
</section>
