<script lang="ts">
import Check from '@lucide/svelte/icons/check';
import Copy from '@lucide/svelte/icons/copy';
import type { Ecran } from '@/lib/creation';
import { draft } from '@/lib/draft.svelte';
import { reportIssue } from '@/lib/feedback.svelte';
import { catalogue } from '@/lib/musiques';
import { card, field, label, sectionHead } from '../ui';
import Button from '../ui/Button.svelte';
import Recapitulatif from './Recapitulatif.svelte';
import Vignette from './Vignette.svelte';

// Dernier écran avant l’envoi : tout ce qui part, relu d’un coup d’œil. La demande elle-même est dans l’en-tête.
let { chat, writer, onmodifier }: { chat: boolean; writer: string; onmodifier: (e: Ecran) => void } = $props();
const D = $derived(draft.d);
const original = $derived(D.idea != null);
const dis = $derived(draft.busy);
const busy = $derived(dis ? draft.status || 'Opération en cours' : undefined);
const son = $derived(catalogue.find((s) => s.id === D.pistesRadar?.musique));
const save = () => draft.save().catch(() => reportIssue('Brouillon non enregistré. Vérifie l’espace libre et réessaie.'));
const facons = $derived(
  original
    ? [
        {
          libre: false,
          titre: 'Développer mon idée',
          detail: `${writer} propose directement les personnages et le déroulé.`,
          trames: [['Ton idée', 'Ton histoire']],
        },
        {
          libre: true,
          titre: 'Explorer trois pistes',
          detail: 'Choisis une piste avant de détailler les scènes.',
          trames: [
            ['Ton idée', 'Piste 1'],
            ['', 'Piste 2'],
            ['', 'Piste 3'],
          ],
        },
      ]
    : [
        {
          libre: false,
          titre: 'Adaptation fidèle',
          detail: 'Garde l’histoire, l’accroche et la chute. Donne un nouveau look aux personnages.',
          trames: [['Même histoire', 'Nouveaux personnages']],
        },
        {
          libre: true,
          titre: 'Réinventer le concept',
          detail: 'Garde la trame et la chute. Choisis entre trois idées inédites.',
          trames: [
            ['Même trame', 'Idée 1'],
            ['', 'Idée 2'],
            ['', 'Idée 3'],
          ],
        },
      ],
);
let copied = $state(false);
let copying = $state(false);
async function copier() {
  copying = true;
  copied = await draft.copyBrief();
  copying = false;
}
$effect(() => {
  if (!copied) return;
  const timer = setTimeout(() => (copied = false), 2000);
  return () => clearTimeout(timer);
});
</script>

<Recapitulatif {writer} {onmodifier} />

<div class="grid items-start gap-cartes grid-cols-[minmax(0,1fr)_var(--panneau-large)]">
  <section class="grid gap-bloc" aria-labelledby="tFacon">
    <div class={sectionHead}><h3 id="tFacon" class="text-lg font-semibold">{original ? 'Comment développer ton idée ?' : 'Comment adapter la vidéo ?'}</h3></div>
    <div class="grid grid-cols-2 gap-bloc" role="group" aria-labelledby="tFacon">
      {#each facons as f (f.titre)}
        <Vignette titre={f.titre} detail={f.detail} choisi={!!D.reinvent === f.libre} {busy} onclick={() => { draft.d.reinvent = f.libre; void save(); }}>
          {#snippet visuel()}
            <span class="grid h-30 content-center gap-1 bg-sunk px-4 text-xs" aria-hidden="true">
              {#each f.trames as [avant, apres] (apres)}
                <span class="grid grid-cols-2 items-center gap-2"><span class="truncate text-right text-fg-muted">{avant}{avant ? ' →' : '→'}</span><span class="truncate rounded-sm bg-card-hover px-2 py-1">{apres}</span></span>
              {/each}
            </span>
          {/snippet}
        </Vignette>
      {/each}
    </div>
  </section>
  <section class="{card} grid gap-bloc" aria-labelledby="tMessage">
    <h3 id="tMessage" class="text-lg font-semibold">Une précision ?</h3>
    <label class={label}>Une instruction en plus
      <textarea class="{field} text-sm font-normal" rows="4" placeholder="Ex. La dernière scène se passe à un mariage." disabled={dis} bind:value={draft.d.changes} onchange={save}></textarea>
    </label>
    {#if !chat && D.pistesRadar}
      <div class="grid gap-1 text-sm wrap-anywhere">
        <p class="font-semibold">Pistes du Radar</p>
        {#each D.pistesRadar.actions as action (action)}<p>{action}</p>{/each}
        {#if son}<p class="text-fg-muted">Suggestion pour TikTok · {son.titre}</p>{/if}
        <div><Button size="sm" variant="ghost" disabled={dis} title={busy} onclick={() => { delete draft.d.pistesRadar; void save(); }}>Retirer les pistes du Radar</Button></div>
      </div>
    {/if}
    <details class="border-t border-border-strong pt-3">
      <summary class="cursor-pointer text-sm text-link">Voir ma demande</summary>
      <!-- svelte-ignore a11y_no_noninteractive_tabindex (défilement clavier) -->
      <div role="region" aria-label="Message pour {writer}" tabindex="0" class="mt-2 max-h-[40vh] overflow-auto rounded-control bg-input p-3 text-xs whitespace-pre-wrap text-fg-muted wrap-anywhere">{draft.firstMessage()}</div>
    </details>
    <Button variant="ghost" size="sm" class="justify-self-start" aria-live="polite" disabled={copying || !draft.canAsk()} title={copying ? 'Copie en cours' : draft.canAsk() ? undefined : 'Ajoute d’abord ta source.'} onclick={copier}>
      {#if copied}<Check size={16} class="text-success" aria-hidden="true" />Copié
      {:else}<Copy size={16} aria-hidden="true" />Copier le message pour {writer}{/if}
    </Button>
  </section>
</div>
