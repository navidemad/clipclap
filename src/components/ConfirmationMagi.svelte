<script lang="ts">
import CreditCard from '@lucide/svelte/icons/credit-card';
import Pencil from '@lucide/svelte/icons/pencil';
import RefreshCw from '@lucide/svelte/icons/refresh-cw';
import Sparkles from '@lucide/svelte/icons/sparkles';
import { untrack } from 'svelte';
import { prixAffiche, prixDollars } from '@/lib/bilan';
import { prixExact } from '@/lib/estimation';
import { log } from '@/lib/feedback.svelte';
import { cause } from '@/lib/platform/electron';
import { montants, type PrixConfirmes, prixMinimum } from '@/lib/platform/travaux';
import { production } from '@/lib/production.svelte';
import { storyWriter, writerName } from '@/lib/settings.svelte';
import { fournisseur, siteName } from '@/lib/tabs';
import CeQuiEstFacture from './CeQuiEstFacture.svelte';
import DialogueEditor from './DialogueEditor.svelte';
import { dialogActions, segment, segmentGroup } from './ui';
import Button from './ui/Button.svelte';
import Dialog from './ui/Dialog.svelte';

// Dernier écran avant de payer : le prix vient d'Higgsfield ou de Dreamina au moment du clic, jamais d'un tarif recopié ici.
const demande = $derived(production.aConfirmer);
const secondes = $derived(demande?.taches.reduce((t, j) => t + (j.duration ?? 0), 0) ?? 0);
const enAttente = $derived(demande?.taches.some((j) => production.st(j).pendingResult));
const refaites = $derived(demande?.taches.some((j) => production.ready[j.out]));
const nombre = $derived(demande?.taches.length ?? 0);
const choix = [1, 2, 3, 4] as const;
// Ce qu’on risque, en une ligne. La vidéo suivante part dès qu’une place se libère : quand le créateur voit la scène
// qui déçoit, autant de vidéos que le nombre choisi sont déjà parties.
const risques = {
  1: 'Le plus long. Si une scène te déçoit, une seule autre vidéo est déjà payée.',
  2: 'Plus rapide. Si une scène te déçoit, deux autres vidéos peuvent déjà être payées.',
  3: 'Si une scène te déçoit, trois autres vidéos peuvent déjà être payées.',
  4: 'Si une scène te déçoit, quatre autres vidéos peuvent déjà être payées.',
} as const;
let dialog = $state<HTMLDialogElement>();
let prix = $state<PrixConfirmes>();
const maximum = $derived(demande ? production.maxVideos(demande.moteur, demande.taches, prix?.decors) : 1);
let decors = $state<Awaited<ReturnType<typeof production.decorsDuLot>>>([]);
let erreur = $state('');
let alertes = $state<string[]>([]);
let relu = $state(false);
// Une réplique signalée se corrige ici, sans perdre la demande. La consigne vidéo la cite mot pour mot : elle se réécrit
// ensuite, puis le contrôle et le prix repartent.
let corrigee = $state<number>();
const sceneCorrigee = $derived(production.pkg?.scenes.find((s) => s.n === corrigee));
const aReecrire = $derived(corrigee !== undefined && !production.magiAJour(corrigee));
const ecriture = $derived(corrigee !== undefined && production.ecritureMagi?.n === corrigee);
const erreurEcriture = $derived(production.erreurMagi?.n === corrigee ? production.erreurMagi?.texte : undefined);
const auteur = $derived(writerName(storyWriter()));
/** Scène dont la réplique peut encore changer : une vidéo déjà reçue garde son texte. */
function replique(alerte: string) {
  const n = Number(/^Scène (\d+) · /.exec(alerte)?.[1]);
  return n && /réplique/i.test(alerte) && !production.dialogueLock(n) ? n : undefined;
}
let controle = 0;
const autorise = $derived(!!prix && (!alertes.length || relu));
const total = $derived(prix ? Object.values(montants(prix)).reduce((t, p) => t + p, 0) : 0);
const montant = $derived(prix ? prixAffiche(prix.moteur, total) : '');
const chez = $derived(demande ? fournisseur(demande.moteur) : '');
const enCredits = $derived(demande?.moteur === 'seedance');
// Solde relevé avec le prix : un lot qui le dépasse s’arrêterait en route.
const solde = $derived(enCredits ? production.creditsDreamina : undefined);

// Un prompt corrigé pendant le contrôle annule le devis et toute case déjà cochée.
const version = $derived(
  demande?.taches.map(({ n = 0 }) => {
    const prompt = production.state.magi?.[n];
    return [
      prompt?.texte,
      prompt?.source,
      production.magiAJour(n),
      production.state.imagesApproved,
      production.ready[`video:${n}`],
      production.pkg?.scenes.find((s) => s.n === n)?.cont,
      production.referencesMagi(n).map(({ cle }) => production.urls[cle.replace('raccord:', 'scene:')]),
    ];
  }),
);

async function chiffrer() {
  const pour = demande;
  if (!pour) return;
  const contenu = version;
  const tour = ++controle;
  const actuel = () => tour === controle && production.aConfirmer === pour && contenu === version;
  prix = undefined;
  decors = [];
  erreur = '';
  relu = false;
  alertes = [];
  if (untrack(() => aReecrire)) return;
  corrigee = undefined;
  try {
    const avis = await untrack(() => production.verifierAvantPrix(pour.taches));
    if (!actuel()) return;
    alertes = avis;
    if (pour.moteur === 'wan' && pour.taches.length > 1) {
      const options = await production.decorsDuLot(pour.taches);
      if (!actuel()) return;
      decors = options;
    }
    // Une estimation par durée suffit : le prix ne dépend que des secondes.
    const parDuree = new Map<number, number>();
    for (const { duration = 0 } of pour.taches)
      if (!parDuree.has(duration)) {
        const p = await prixExact(pour.moteur, duration, pour.definition);
        if (!actuel()) return;
        parDuree.set(duration, p);
      }
    const parTache = Object.fromEntries(pour.taches.map((j) => [j.id, parDuree.get(j.duration ?? 0) ?? 0]));
    if (pour.moteur === 'seedance') {
      const compte = await window.studio?.dreamina?.compte();
      if (!actuel()) return;
      production.creditsDreamina = compte && !('code' in compte) ? compte.credits : undefined;
      prix = { moteur: pour.moteur, definition: pour.definition, credits: parTache };
    } else if (actuel()) prix = { moteur: pour.moteur, definition: pour.definition, usd: parTache };
  } catch (e) {
    if (!actuel()) return;
    erreur = cause(e).message;
    // La fenêtre se ferme avec son message : sans cette ligne, le rapport de Debug ne dirait rien d’un prix refusé.
    log(`Prix ${siteName(pour.moteur)} : ${erreur}`, true);
  }
}
// À part du calcul : il repart à chaque changement du film, et rouvrait la fenêtre qui venait d’être fermée par « Payer ».
$effect(() => {
  if (demande) dialog?.showModal();
});
$effect(() => {
  if (!demande) return;
  void chiffrer();
  return () => {
    controle++;
  };
});
function choisirDecor(id: string, accord: string, actif: boolean) {
  if (!prix) return;
  if (actif) prix.decors = { ...prix.decors, [id]: accord };
  else if (prix.decors) {
    delete prix.decors[id];
    if (!Object.keys(prix.decors).length) delete prix.decors;
    if ((prix.simultanees ?? 1) > maximum) delete prix.simultanees;
  }
  relu = false;
}
// Le navigateur annonce la fermeture après coup : une autre demande a pu ouvrir la fenêtre entre-temps.
function fermee() {
  if (dialog?.open) return;
  if (ecriture) production.arreterMagi();
  corrigee = undefined;
  production.aConfirmer = undefined;
}
function confirmer() {
  if (!autorise) return;
  const lancer = demande?.lancer;
  const accepte = $state.snapshot(prix);
  prix = undefined;
  dialog?.close();
  if (accepte) void lancer?.(accepte);
}
</script>

<Dialog heading="Confirmer le prix" aria-label="Confirmer le prix" width={decors.length ? 'review' : 'short'} bind:element={dialog} onclose={fermee}>
  <div class="grid gap-4 text-sm">
    <div class="grid gap-2">
      <p class="font-semibold">{demande?.titre}</p>
      <p>{nombre} vidéo{nombre > 1 ? 's' : ''} {demande && siteName(demande.moteur)} · {secondes} s{demande && demande.moteur !== 'magi' ? ` · ${demande.definition}` : ''}</p>
      <!-- Le bouton porte déjà le montant : seul un lecteur d’écran a besoin de l’entendre arriver. -->
      <p aria-live="polite" class="sr-only">{prix ? montant : erreur ? '' : 'Calcul du prix…'}</p>
      {#if nombre > 1}
        {#if !refaites}<p>Pour relire les consignes avant de payer, annule, puis ouvre « Consigne vidéo » dans la fiche de chaque scène.</p>{/if}
        {#if demande}<CeQuiEstFacture moteur={demande.moteur} />{/if}
      {:else}
        <p class="text-fg-muted">L’image, les planches et la consigne partent chez {chez}.{#if enCredits}{' '}Dreamina ne dit pas s’il rend les crédits d’une vidéo en échec.{/if}</p>
      {/if}
      {#if prix && solde !== undefined && solde < total}<p class="text-warning">! Il te reste {prixAffiche('seedance', solde)} sur Dreamina. {nombre > 1 ? 'Le lot s’arrêtera avant la fin.' : 'Recharge ton compte avant de lancer cette vidéo.'}</p>{/if}
      {#if enAttente}<p class="text-warning">! Une demande précédente n’a pas rendu son résultat. Elle peut déjà être facturée, et cette nouvelle vidéo la remplacera.</p>{/if}
      {#if refaites}<p>{nombre > 1 ? 'Les vidéos actuelles restent' : 'La vidéo actuelle reste'} dans les prises. Il faudra recaler {nombre > 1 ? 'ces scènes' : 'cette scène'} et recréer le MP4.</p>{/if}
      {#if prix && decors.length}
        <details class="rounded-control bg-input p-3">
          <summary class="cursor-pointer font-semibold">Raccords de décor · {prix.decors ? `${Object.keys(prix.decors).length} sur image fixe` : 'vidéo par défaut'}</summary>
          <p class="mt-2 text-fg-muted">Avec une image fixe, Happy Wan peut démarrer et facturer la scène plus tôt. Garde la vidéo si un geste se poursuit ou si un objet change de main.</p>
          {#each decors as option (option.id)}
            <div class="mt-3 flex items-center gap-4">
              <div class="flex shrink-0 gap-2">
                {#each [option.parent, option.n] as n (n)}
                  <figure>
                    <img class="h-44 w-25 rounded-control object-contain" src={production.urls[`scene:${n}`]} alt={`Image de départ de la scène ${n}`} />
                    <figcaption class="mt-1 text-center text-xs text-fg-muted">Scène {n}</figcaption>
                  </figure>
                {/each}
              </div>
              <div class="grid min-w-0 gap-3 wrap-anywhere">
                <p>Vérifie que ce repère reste identique · {option.repere}</p>
                <label class="flex min-h-8 items-center gap-2">
                  <input type="checkbox" class="size-5 shrink-0 accent-link" checked={!!prix.decors?.[option.id]} onchange={(e) => choisirDecor(option.id, option.accord, e.currentTarget.checked)} />
                  Pour la scène {option.n}, envoyer l’image de départ de la scène {option.parent} comme décor
                </label>
              </div>
            </div>
          {/each}
        </details>
      {/if}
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
            {#if prix.simultanees === 4}
              La quatrième place est réservée aux scènes les moins chères du lot ({prixDollars(prixMinimum(prix))} par scène).
            {/if}
            {risques[prix.simultanees ?? 1]}
          </p>
        </div>
      {/if}
      {#if alertes.length}
        <div class="grid gap-2 rounded-control bg-input p-3">
          <p class="font-semibold text-warning">À vérifier avant de payer · {alertes.length} {alertes.length > 1 ? 'points' : 'point'}</p>
          <!-- svelte-ignore a11y_no_noninteractive_tabindex (défilement clavier des alertes du lot) -->
          <ul aria-label="Points à vérifier avant de payer" tabindex="0" class="grid {decors.length ? 'max-h-48' : 'max-h-60'} gap-1 overflow-y-auto text-sm wrap-anywhere">
            {#each alertes as alerte (alerte)}
              {const n = $derived(replique(alerte))}
              <li class="flex flex-wrap items-center justify-between gap-2">
                <span class="min-w-0 flex-1">{alerte}</span>
                {#if n}<Button size="sm" aria-label="Corriger la réplique · Scène {n}" onclick={() => (corrigee = n)}><Pencil size={16} aria-hidden="true" />Corriger la réplique</Button>{/if}
              </li>
            {/each}
          </ul>
          <p class="text-fg-muted">Pour corriger autre chose, annule et ouvre la scène. Ce contrôle est gratuit et ne modifie rien.</p>
          <label class="flex min-h-8 items-center gap-2">
            <input type="checkbox" class="size-5 shrink-0 accent-link" bind:checked={relu} />
            J’ai vérifié ces points et je garde mes choix
          </label>
        </div>
      {/if}
      {#if sceneCorrigee}
        <section aria-label="Réplique à corriger" class="grid gap-2 rounded-control bg-input p-3">
          {#if aReecrire}
            <p class="font-semibold">Réplique corrigée · Scène {corrigee}</p>
            <p>{auteur} doit réécrire la consigne vidéo avec ces mots, avec ton abonnement. Le prix s’affichera ensuite, sans rien envoyer.</p>
            {#if erreurEcriture}<p role="alert" class="text-danger">{erreurEcriture}</p>{/if}
            <Button class="justify-self-start" disabled={ecriture} title={ecriture ? 'Attends la fin de l’écriture.' : undefined} onclick={() => corrigee !== undefined && production.ecrireMagi([corrigee], true)}><Sparkles size={16} aria-hidden="true" />{ecriture ? 'Écriture en cours…' : 'Réécrire la consigne'}</Button>
          {:else}
            {#key corrigee}<DialogueEditor scene={sceneCorrigee} demo={false} />{/key}
          {/if}
        </section>
      {/if}
      {#if erreur}<p role="alert" class="text-danger">{erreur}</p>{/if}
    </div>
    <div class={dialogActions}>
      <Button onclick={() => dialog?.close()}>Annuler</Button>
      {#if erreur}<Button variant="primary" onclick={chiffrer}><RefreshCw size={16} aria-hidden="true" />Redemander le prix</Button>
      {:else}<Button variant="primary" disabled={!autorise} title={aReecrire ? 'Réécris d’abord la consigne de la scène corrigée' : !prix ? 'Attends le prix' : !autorise ? 'Vérifie les points signalés' : undefined} onclick={confirmer}>{#if prix}<CreditCard size={16} aria-hidden="true" />{/if}{prix ? `Payer ${montant} et générer` : 'Calcul du prix…'}</Button>{/if}
    </div>
  </div>
</Dialog>
