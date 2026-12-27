<script lang="ts">
import { prixDollars } from '@/lib/bilan';
import { cause } from '@/lib/platform/electron';
import type { PrixConfirmes } from '@/lib/platform/travaux';
import { production } from '@/lib/production.svelte';
import { siteName } from '@/lib/tabs';
import { dialogActions, segment, segmentGroup } from './ui';
import Button from './ui/Button.svelte';
import Dialog from './ui/Dialog.svelte';

// Dernier écran avant de payer : le prix vient d'Higgsfield au moment du clic, jamais d'un tarif recopié ici.
const demande = $derived(production.aConfirmer);
const secondes = $derived(demande?.taches.reduce((t, j) => t + (j.duration ?? 0), 0) ?? 0);
const enAttente = $derived(demande?.taches.some((j) => production.st(j).pendingResult));
const refaites = $derived(demande?.taches.some((j) => production.ready[j.out]));
const nombre = $derived(demande?.taches.length ?? 0);
const maximum = $derived(demande ? production.maxVideos(demande.moteur, demande.taches) : 1);
const choix = [1, 2, 3] as const;
let dialog = $state<HTMLDialogElement>();
let prix = $state<PrixConfirmes>();
let erreur = $state('');
const total = $derived(prix ? Object.values(prix.usd).reduce((t, usd) => t + usd, 0) : 0);

async function chiffrer() {
  const pour = demande;
  if (!pour) return;
  prix = undefined;
  erreur = '';
  try {
    const service = window.studio?.higgsfield;
    if (!service) throw new Error('Les vidéos Higgsfield sont disponibles dans l’application de bureau ClipClap.');
    // Une estimation par durée suffit : le prix ne dépend que des secondes.
    const parDuree = new Map<number, number>();
    for (const { duration = 0 } of pour.taches)
      if (!parDuree.has(duration)) {
        const p = await service.estimer(duration, pour.moteur, pour.definition);
        if ('code' in p) throw new Error(p.message);
        parDuree.set(duration, p.usd);
      }
    if (production.aConfirmer === pour)
      prix = {
        moteur: pour.moteur,
        definition: pour.definition,
        usd: Object.fromEntries(pour.taches.map((j) => [j.id, parDuree.get(j.duration ?? 0) ?? 0])),
      };
  } catch (e) {
    if (production.aConfirmer === pour) erreur = cause(e).message;
  }
}
$effect(() => {
  if (!demande) return;
  dialog?.showModal();
  void chiffrer();
});
function confirmer() {
  const lancer = demande?.lancer;
  const accepte = $state.snapshot(prix);
  dialog?.close();
  if (accepte) void lancer?.(accepte);
}
</script>

<Dialog heading="Confirmer le prix" aria-label="Confirmer le prix" width="short" bind:element={dialog} onclose={() => { production.aConfirmer = undefined; }}>
  <div class="grid gap-4 text-sm">
    <div class="grid gap-2">
      <p class="font-semibold">{demande?.titre}</p>
      <p>{nombre} vidéo{nombre > 1 ? 's' : ''} {demande && siteName(demande.moteur)} · {secondes} s{demande?.moteur === 'wan' ? ` · ${demande.definition}` : ''}</p>
      <p aria-live="polite" class="text-lg font-semibold tabular-nums">{prix ? prixDollars(total) : erreur ? 'Prix indisponible' : 'Calcul du prix…'}</p>
      <p>Higgsfield débitera ton compte de ce montant au plus : une promotion en cours n’est pas déduite ici. Une vidéo en échec ou refusée n’est pas facturée. Si le prix augmente avant l’envoi, ClipClap s’arrête.</p>
      <p>Les images de {nombre > 1 ? 'ces scènes' : 'la scène'}, les planches et le prompt partiront chez Higgsfield.</p>
      {#if !refaites}<p>Pour relire {nombre > 1 ? 'les prompts' : 'le prompt'} avant de payer, annule, puis ouvre « Prompt Higgsfield » dans la fiche de {nombre > 1 ? 'chaque' : 'la'} scène.</p>{/if}
      {#if enAttente}<p class="text-warning">! Une demande précédente n’a pas rendu son résultat. Elle peut déjà être facturée, et cette nouvelle vidéo la remplacera.</p>{/if}
      {#if refaites}<p>La vidéo actuelle restera dans les prises. Il faudra refaire le montage et recaler les sous-titres de cette scène.</p>{/if}
      {#if prix && maximum > 1}
        <div class="grid gap-1">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="font-semibold">Vidéos à la fois</span>
            <div class={segmentGroup} role="group" aria-label="Vidéos à la fois">
              {#each choix.slice(0, maximum) as n (n)}
                <button type="button" class={segment} aria-pressed={(prix?.simultanees ?? 1) === n} onclick={() => { if (prix) prix.simultanees = n; }}>{n}</button>
              {/each}
            </div>
          </div>
          <p class="text-xs text-fg-muted" aria-live="polite">
            ClipClap attend les vidéos nécessaires aux raccords.
            {#if prix.simultanees === 3}Si une scène échoue, deux autres vidéos peuvent déjà être facturées.
            {:else if prix.simultanees === 2}Si une scène échoue, l’autre vidéo peut déjà être facturée.{/if}
          </p>
        </div>
      {/if}
      {#if erreur}<p role="alert" class="text-danger">{erreur}</p>{/if}
    </div>
    <div class={dialogActions}>
      <Button onclick={() => dialog?.close()}>Annuler</Button>
      {#if erreur}<Button variant="primary" onclick={chiffrer}>Redemander le prix</Button>
      {:else}<Button variant="primary" disabled={!prix} title={prix ? undefined : 'Attends le prix'} onclick={confirmer}>{prix ? `Payer ${prixDollars(total)} et générer` : 'Calcul du prix…'}</Button>{/if}
    </div>
  </div>
</Dialog>
