<script lang="ts">
import CreditCard from '@lucide/svelte/icons/credit-card';
import RefreshCw from '@lucide/svelte/icons/refresh-cw';
import { untrack } from 'svelte';
import { prixDollars, tarifValide } from '@/lib/bilan';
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
// Ce qu’on risque, en une ligne. La vidéo suivante part dès qu’une place se libère : quand le créateur voit la scène
// qui déçoit, autant de vidéos que le nombre choisi sont déjà parties.
const risques = {
  1: 'Le plus long. Si une scène te déçoit, une seule autre vidéo est déjà payée.',
  2: 'Plus rapide. Si une scène te déçoit, deux autres vidéos peuvent déjà être payées.',
  3: 'Le plus rapide. Si une scène te déçoit, trois autres vidéos peuvent déjà être payées.',
} as const;
let dialog = $state<HTMLDialogElement>();
let prix = $state<PrixConfirmes>();
let erreur = $state('');
let alertes = $state<string[]>([]);
let relu = $state(false);
let controle = 0;
const autorise = $derived(!!prix && (!alertes.length || relu));
const total = $derived(prix ? Object.values(prix.usd).reduce((t, usd) => t + usd, 0) : 0);

// Un prompt corrigé pendant le contrôle annule le devis et toute case déjà cochée.
const version = $derived(
  demande?.taches.map(({ n = 0 }) => {
    const prompt = production.state.magi?.[n];
    return [prompt?.texte, prompt?.source, production.urls[`scene:${n}`]];
  }),
);

async function chiffrer() {
  const pour = demande;
  if (!pour) return;
  const contenu = version;
  const tour = ++controle;
  const actuel = () => tour === controle && production.aConfirmer === pour && contenu === version;
  prix = undefined;
  erreur = '';
  relu = false;
  alertes = [];
  try {
    const avis = await untrack(() => production.verifierAvantPrix(pour.taches));
    if (!actuel()) return;
    alertes = avis;
    const service = window.studio?.higgsfield;
    if (!service) throw new Error('Les vidéos Higgsfield sont disponibles dans l’application de bureau ClipClap.');
    // Une estimation par durée suffit : le prix ne dépend que des secondes.
    const parDuree = new Map<number, number>();
    for (const { duration = 0 } of pour.taches)
      if (!parDuree.has(duration)) {
        const p = await service.estimer(duration, pour.moteur, pour.definition);
        if (!actuel()) return;
        if ('code' in p) throw new Error(p.message);
        if (!tarifValide(p.usd) || !(p.usd > 0)) throw new Error('Prix illisible. Redemande le prix.');
        parDuree.set(duration, p.usd);
      }
    if (actuel())
      prix = {
        moteur: pour.moteur,
        definition: pour.definition,
        usd: Object.fromEntries(pour.taches.map((j) => [j.id, parDuree.get(j.duration ?? 0) ?? 0])),
      };
  } catch (e) {
    if (actuel()) erreur = cause(e).message;
  }
}
$effect(() => {
  if (!demande) return;
  dialog?.showModal();
  void chiffrer();
  return () => {
    controle++;
  };
});
function confirmer() {
  if (!autorise) return;
  const lancer = demande?.lancer;
  const accepte = $state.snapshot(prix);
  prix = undefined;
  dialog?.close();
  if (accepte) void lancer?.(accepte);
}
</script>

<Dialog heading="Confirmer le prix" aria-label="Confirmer le prix" width="short" bind:element={dialog} onclose={() => { production.aConfirmer = undefined; }}>
  <div class="grid gap-4 text-sm">
    <div class="grid gap-2">
      <p class="font-semibold">{demande?.titre}</p>
      <p>{nombre} vidéo{nombre > 1 ? 's' : ''} {demande && siteName(demande.moteur)} · {secondes} s{demande?.moteur === 'wan' ? ` · ${demande.definition}` : ''}</p>
      <!-- Le bouton porte déjà le montant : seul un lecteur d’écran a besoin de l’entendre arriver. -->
      <p aria-live="polite" class="sr-only">{prix ? prixDollars(total) : erreur ? '' : 'Calcul du prix…'}</p>
      {#if nombre > 1}
        {#if !refaites}<p>Pour relire les prompts avant de payer, annule, puis ouvre « Prompt Higgsfield » dans la fiche de chaque scène.</p>{/if}
        <details class="text-xs text-fg-muted">
          <summary class="w-fit cursor-pointer text-link">Ce qui est facturé et envoyé</summary>
          <ul class="mt-1 grid list-disc gap-1 pl-5">
            <li>Le montant est un maximum : une promotion en cours n’est pas déduite.</li>
            <li>Une vidéo en échec ou refusée n’est pas facturée.</li>
            <li>Si le prix augmente avant l’envoi, ClipClap s’arrête.</li>
            <li>Les images de ces scènes, les planches et les prompts partent chez Higgsfield.</li>
          </ul>
        </details>
      {:else}
        <p class="text-fg-muted">L’image, les planches et le prompt partent chez Higgsfield.</p>
      {/if}
      {#if enAttente}<p class="text-warning">! Une demande précédente n’a pas rendu son résultat. Elle peut déjà être facturée, et cette nouvelle vidéo la remplacera.</p>{/if}
      {#if refaites}<p>{nombre > 1 ? 'Les vidéos actuelles restent' : 'La vidéo actuelle reste'} dans les prises. Le montage sera à refaire.</p>{/if}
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
            {risques[prix.simultanees ?? 1]}
          </p>
        </div>
      {/if}
      {#if alertes.length}
        <div class="grid gap-2 rounded-control bg-input p-3">
          <p class="font-semibold text-warning">À vérifier avant de payer · {alertes.length} {alertes.length > 1 ? 'points' : 'point'}</p>
          <!-- svelte-ignore a11y_no_noninteractive_tabindex (défilement clavier des alertes du lot) -->
          <ul aria-label="Points à vérifier avant de payer" tabindex="0" class="grid max-h-60 gap-1 overflow-y-auto text-sm wrap-anywhere">
            {#each alertes as alerte (alerte)}<li>{alerte}</li>{/each}
          </ul>
          <p class="text-fg-muted">Pour corriger, annule et ouvre la scène. Ce contrôle est gratuit et ne modifie rien.</p>
          <label class="flex min-h-8 items-center gap-2">
            <input type="checkbox" class="size-5 shrink-0 accent-link" bind:checked={relu} />
            J’ai vérifié ces points et je garde mes choix
          </label>
        </div>
      {/if}
      {#if erreur}<p role="alert" class="text-danger">{erreur}</p>{/if}
    </div>
    <div class={dialogActions}>
      <Button onclick={() => dialog?.close()}>Annuler</Button>
      {#if erreur}<Button variant="primary" onclick={chiffrer}><RefreshCw size={16} aria-hidden="true" />Redemander le prix</Button>
      {:else}<Button variant="primary" disabled={!autorise} title={!prix ? 'Attends le prix' : !autorise ? 'Vérifie les points signalés' : undefined} onclick={confirmer}>{#if prix}<CreditCard size={16} aria-hidden="true" />{/if}{prix ? `Payer ${prixDollars(total)} et générer` : 'Calcul du prix…'}</Button>{/if}
    </div>
  </div>
</Dialog>
