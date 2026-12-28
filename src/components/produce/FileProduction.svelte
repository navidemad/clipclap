<script lang="ts">
import Check from '@lucide/svelte/icons/check';
import ChevronDown from '@lucide/svelte/icons/chevron-down';
import ChevronUp from '@lucide/svelte/icons/chevron-up';
import Eye from '@lucide/svelte/icons/eye';
import RefreshCw from '@lucide/svelte/icons/refresh-cw';
import Square from '@lucide/svelte/icons/square';
import Trash2 from '@lucide/svelte/icons/trash-2';
import { type ComponentProps, tick } from 'svelte';
import { coutFilm, dureeMesuree } from '@/lib/bilan';
import { activity, clock, type Entry, markRead } from '@/lib/feedback.svelte';
import type { EtatMontage } from '@/lib/platform/montage';
import { type Job, production } from '@/lib/production.svelte';
import { discardLabel, type problemGroups, recoveryLabel, verdict } from '@/lib/refs';
import { serviceMessage } from '@/lib/tabs';
import DiscardDialog from '../DiscardDialog.svelte';
import GenerationDialog from '../GenerationDialog.svelte';
import ImageReview from '../ImageReview.svelte';
import MediaProgress from '../MediaProgress.svelte';
import RemplacementDialog from '../RemplacementDialog.svelte';
import Button from '../ui/Button.svelte';
import FileButton from '../ui/FileButton.svelte';
import Notice from '../ui/Notice.svelte';
import ArretProduction from './ArretProduction.svelte';
import FichiersLot from './FichiersLot.svelte';
import JournalFilm from './JournalFilm.svelte';
import LigneProduction from './LigneProduction.svelte';
import ProblemList from './ProblemList.svelte';

// File de production : collée en bas de Produire à toutes les étapes, montage compris (DESIGN.md, « File de production »).
// Produire est en colonne (`App`) : `mt-auto` la cale aussi en bas de la fenêtre sous un film court.
// Elle porte ce qui tourne, la demande à récupérer, les causes à régler, puis les étapes récentes et le coût du film.
// Tant que rien n’attend le créateur, elle tient sur une ligne et ses détails s’ouvrent par-dessus l’écran.
let {
  rendu,
  late,
  problems,
  suite: reprise,
  onview,
  onshow,
}: {
  title?: string; // Déjà montré par le bandeau.
  rendu?: EtatMontage;
  late?: Job;
  problems: ReturnType<typeof problemGroups<Job>>;
  /** Relancer le reste du film, sous les tâches à régler. */
  suite?: ComponentProps<typeof ProblemList>['suite'];
  onview: (src: string, video: boolean, imageKey?: string) => void;
  onshow: (job: Job) => void;
} = $props();
const montage = window.studio?.montage;
const cout = $derived(coutFilm(production.state.bilan));
const active = $derived(Object.values(production.progress));
const lot = $derived(production.lot?.ids.length ? production.lot : undefined);
// Une prise refaite garde l’ancienne vidéo en place pendant sa génération : elle n’est pas encore reçue.
const suite = $derived.by(() => {
  if (!lot) return;
  const taches = production.jobs.filter((j) => lot.ids.includes(j.id));
  const [premiere] = taches;
  if (!premiere) return;
  const cours = active.filter((l) => lot.ids.includes(l.id));
  const libres = taches.filter((j) => !cours.some((l) => l.id === j.id));
  return {
    recus: libres.filter((j) => production.ready[j.out]).length,
    departs: cours.map((l) => l.since),
    // Un arrêt demandé laisse finir ce qui est parti, rien d’autre. Une tâche en échec n’attend plus.
    aVenir: production.pausing ? 0 : libres.filter((j) => !production.ready[j.out] && production.st(j).st !== 'err').length,
    mesure: dureeMesuree(production.state.bilan, production.site(premiere), (sortie) => !!production.ready[sortie]),
    video: premiere.kind === 'video',
  };
});
const running = $derived(production.running || !!rendu?.etape || !!production.progress.montage);
/** Des demandes tournent, hors montage : la ligne de la file les suit et porte les deux arrêts. */
const enProduction = $derived(production.running && !rendu?.etape && !production.progress.montage);
const groupe = $derived(production.brouillon ? 'ces tâches' : active[0]?.id.startsWith('vid:') ? 'ces vidéos' : 'ces images');
const video = $derived(!!active[0]?.id.startsWith('vid:'));
const apres = $derived(active.length + Number(!!production.brouillon) > 1 ? groupe : 'cette tâche');
const visible = $derived(running || !!late || problems.length > 0 || active.length > 0);
const entries = $derived(activity.entries.filter((e) => e.filmId === production.pkg?.id));
// La cause s’annonce avant le geste : « Production à l’arrêt : 1 tâche attend ton intervention. »
const bilan = $derived(problems.length > 0 || (production.running && !active.length));
const calme = $derived(enProduction && !late && !problems.length);
// Sans choix, elle s’ouvre dès qu’il y a quelque chose à régler. Un clic décide, et le badge du bandeau la rouvre.
let choix = $state<boolean>();
// Les détails se demandent lot par lot : les masquer ne doit pas garder fermée une file où une tâche échoue ensuite.
let detailsDe = $state<number>();
const cleLot = $derived(production.lot?.since ?? 0);
const ouverte = $derived(calme ? detailsDe === cleLot : (choix ?? visible));
function poser(ouvrir: boolean) {
  if (calme) detailsDe = ouvrir ? cleLot : undefined;
  else choix = ouvrir;
}
// Une scène corrigée depuis ne reste pas en rouge : le bilan qui la signalait n’a plus rien à dire.
const toutRegle = $derived(!problems.length && !late && !production.running);
const enErreur = (e: Entry) => !!e.error && !(e.bilan && toutRegle);
const nonLues = $derived(entries.filter((e) => enErreur(e) && !e.seen));
const RECENTES = 8;
/** Erreurs encore non lues à l’ouverture : même anciennes, elles restent dans la liste tant que la file est ouverte. */
let signalees = $state.raw<Entry[]>([]);
const etapes = $derived(entries.filter((e, i) => i < RECENTES || nonLues.includes(e) || signalees.includes(e)));
function basculer() {
  const ouvrir = !ouverte;
  poser(ouvrir);
  signalees = ouvrir ? nonLues : [];
  markRead(entries);
  if (ouvrir) void production.releverCouts();
}
let discard = $state<DiscardDialog>();
let confirmation = $state<GenerationDialog>();
let review = $state<ImageReview>();
const openReview = () => review?.open();
const needsApproval = $derived(production.imagesReady && !production.state.imagesApproved);
const focusAfterRelease = (missing?: Job) => () => {
  if (missing && production.jobs.includes(missing)) onshow(missing);
};
let corps = $state<HTMLElement>();
let hauteur = $state(0);
// Comme le bandeau en haut : un élément qui reçoit le focus défile au-dessus de la file, jamais dessous.
$effect(() => {
  const { style } = document.documentElement;
  // La frise du montage se colle juste au-dessus (`--file`) et ajoute sa propre hauteur (`--frise`).
  style.setProperty('--file', `${hauteur}px`);
  style.scrollPaddingBottom = `calc(${hauteur + 16}px + var(--frise, 0px))`;
  return () => {
    style.removeProperty('--file');
    style.removeProperty('scroll-padding-bottom');
  };
});
/** Ouvre la file et place le focus sur le premier remède. */
export async function ouvrir() {
  poser(true);
  await tick();
  corps?.scrollTo({ top: 0 });
  corps?.querySelector<HTMLElement>('[id^="recover-"], [aria-label="À régler"] button, button')?.focus();
}
</script>

{#if production.pkg}
<section aria-label="Avancement" bind:offsetHeight={hauteur} class="sticky bottom-0 z-20 -mx-page mt-auto grid gap-2 border-t border-border-strong bg-surface px-page py-2">
  <div class="flex flex-wrap items-center gap-3">
    <h2 class={enProduction ? 'sr-only' : 'text-sm font-semibold'}>File de production</h2>
    <p role="status" aria-live="polite" class={bilan ? 'text-sm font-semibold' : 'sr-only'}>{#if bilan}{verdict(production.running, [], problems.length)}{/if}</p>
    {#if !visible}<span class="text-sm text-fg-muted">Aucune tâche en cours</span>
    {:else if enProduction}
      <LigneProduction {active} {video} {apres} {suite} />
    {:else if !ouverte && active[0]}<span class="min-w-0 flex-1 truncate text-sm text-fg-muted">{active[0].title} · {active[0].stage}</span>{/if}
    <span class="ml-auto"></span>
    {#if cout}<span class="text-sm text-fg-muted tabular-nums">Coût du film · {cout}</span>{/if}
    {#if enProduction}<ArretProduction {apres} {video} />{/if}
    <Button size="sm" aria-expanded={ouverte} aria-controls="fileCorps" onclick={basculer}>
      {#if ouverte}<ChevronDown size={16} aria-hidden="true" />{:else}<ChevronUp size={16} aria-hidden="true" />{/if}{calme ? (ouverte ? 'Masquer les détails' : 'Détails') : ouverte ? 'Replier la file' : 'Déplier la file'}
      {#if nonLues.length}<span class="text-danger">· {nonLues.length} erreur{nonLues.length > 1 ? 's' : ''} non lue{nonLues.length > 1 ? 's' : ''}</span>{/if}
    </Button>
  </div>
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <section bind:this={corps} id="fileCorps" hidden={!ouverte} tabindex="0" aria-label="Détail de la file de production"
    class="grid max-h-[30vh] gap-2 overflow-y-auto {calme ? 'absolute inset-x-0 bottom-full border-t border-border-strong bg-surface px-page py-3' : 'pb-1'}">
  {#if visible}
  <div class="flex flex-wrap items-center gap-3">
    {#if rendu?.etape}
      <Notice tone="info" title="Montage · {rendu.progression} %" class="grow"><p>{rendu.etape}</p></Notice>
      <Button onclick={()=>montage.annuler(rendu?.projet ?? '').catch(e=>production.report(e))}><Square size={16} aria-hidden="true" />Arrêter le montage</Button>
    {:else if production.progress.montage}
      <p class="text-sm text-fg-muted">Garde ClipClap ouvert pendant la préparation des fichiers. Tu lanceras ensuite le montage sur ton ordinateur.</p>
    {:else if production.running}
      <p class="text-sm text-fg-muted">Tu peux ouvrir un autre film ou fermer la fenêtre. Laisse l’ordinateur allumé.</p>
    {:else if late}
      {const task = $derived(late)}
      {const state = $derived(production.st(task))}
      {const failed = $derived(state.collectionFailed)}
      {const images = $derived(production.missingImages(task))}
      {const missing = $derived(images[0])}
      {const reason = $derived(production.blockedJob(task))}
      {const video = $derived(task.kind === 'video')}
      <div class="grid w-full gap-3">
        {#if failed}
          <Notice tone="warning" title="{task.label} · Résultat introuvable">
            <p>Le résultat peut encore arriver. Réessaie dans quelques minutes, sans nouvelle génération.</p>
            {#if state.lastCollection}<p class="text-xs">Dernière recherche · {new Date(state.lastCollection).toLocaleString('fr-FR', {dateStyle:'short',timeStyle:'short'})}</p>{/if}
          </Notice>
        {:else if !state.request}
          <Notice tone="warning" title={task.label}>ClipClap ne peut plus rechercher cette ancienne demande.</Notice>
        {:else}
          <Notice tone="warning" title="{task.label} · Résultat en attente">
            {serviceMessage(state.err ?? '') || 'ClipClap n’a pas encore reçu le fichier.'}
          </Notice>
        {/if}
        <p class="text-sm">Pour éviter un double envoi, ClipClap suspend les autres générations du film. {state.request ? 'Rechercher ou ajouter le fichier ne consomme aucune génération.' : 'Si tu as reçu le fichier, ajoute-le ici.'}</p>
        <div class="flex flex-wrap items-center gap-3">
          {#if state.request}
            <div class="min-w-0 max-w-full"><Button fullWidth id="recover-{task.id}" variant="primary" title={task.label} onclick={() => production.collectOne(task.id)}><span class="truncate">{recoveryLabel(task.kind,failed)}{failed ? '' : video ? ' de la scène ' + task.n : ' · '+ task.label}</span></Button></div>
          {/if}
          <FileButton accept={video ? 'video/*' : 'image/*'} onpick={(file) => production.proposerFichier(task, file)}>Ajouter le fichier à la main</FileButton>
          <Button size="sm" variant="danger-ghost" aria-haspopup="dialog" onclick={()=>discard?.open()}><Trash2 size={14} aria-hidden="true" />{discardLabel(task.kind)}</Button>
        </div>
        {#key task}
          <DiscardDialog bind:this={discard} job={task} onrelease={focusAfterRelease(missing)}/>
        {/key}
        {#if failed && state.request}
          <details class="border-t border-border-subtle pt-3">
            <summary class="cursor-pointer text-sm text-link">Refaire cette {video?'vidéo':'image'} · 1 génération de plus</summary>
            <div class="mt-3 grid justify-items-start gap-3">
              <ol class="grid list-decimal gap-2 pl-5 text-sm">
                <li>Recherche le résultat ou ajoute ton fichier. Si tu abandonnes la recherche, tu pourras lancer les autres générations.</li>
                {#if missing}
                  <li>Prépare {video ? 'toutes les images du film' : 'les planches'} · {#each images as image,i (image.id)}{i ? ' · ' : ''}<b>{image.label}</b>{/each}.
                    <div class="mt-2 flex flex-wrap items-center gap-2">
                      <Button size="sm" variant="ghost" onclick={() => onshow(missing)}><Eye size={14} aria-hidden="true" />Voir l’image à ajouter</Button>
                      <FileButton size="sm" accept="image/*" onpick={file=>production.proposerFichier(missing,file)}>Ajouter · {missing.label}</FileButton>
                    </div>
                  </li>
                {/if}
                {#if video && !production.state.imagesApproved}
                  <li>Une fois toutes les images prêtes, clique sur « Valider les images », à l’étape Visuels, avant de refaire la vidéo.</li>
                {/if}
              </ol>
              {#if !missing}
                {#if video && needsApproval && !production.propositions.length}
                  <Button size="sm" onclick={openReview}><Check size={14} aria-hidden="true" />Valider les images</Button>
                {/if}
                {#if reason}<p id="retryReason" class="text-sm">{reason}</p>{/if}
                <Button disabled={!!reason} aria-describedby={reason ? 'retryReason' : undefined} title={reason} onclick={() => confirmation?.open()}><RefreshCw size={16} aria-hidden="true" />Nouvelle {video ? 'vidéo' : 'image'} · 1 génération de plus</Button>
              {/if}
            </div>
          </details>
          {#key task}
            <GenerationDialog bind:this={confirmation} label={task.label} {video} pending ready={!!production.ready[task.out]} suite={production.suites(task)} onconfirm={() => production.runOne(task.id)} />
          {/key}
        {/if}
      </div>
    {/if}
  </div>
  <div class={active.length > 1 ? 'grid grid-cols-2 gap-2' : 'contents'}>
    {#each active as live (live.id)}<MediaProgress {live} ligne />{/each}
  </div>
  {#if lot}
    <div class="flex flex-wrap items-center gap-x-cartes gap-y-2">
      <FichiersLot ids={lot.ids} />
      {#if lot.ids.length > 1}<span class="text-xs text-fg-muted tabular-nums">Lot commencé à {clock(lot.since)}</span>{/if}
    </div>
  {/if}
  <ProblemList {problems} suite={reprise} late={production.running ? undefined : late} {onshow} />
  {/if}
  <!-- Pendant une production, la place va à ce qui tourne : le journal et le coût se déplient. -->
  {#if running}
    <details>
      <summary class="w-fit cursor-pointer text-xs font-semibold text-link">Étapes récentes et coût du film</summary>
      <div class="mt-2"><JournalFilm {etapes} {enErreur} /></div>
    </details>
  {:else if visible}
    <div class="border-t border-border-subtle pt-3"><JournalFilm {etapes} {enErreur} /></div>
  {:else}<JournalFilm {etapes} {enErreur} />{/if}
  </section>
</section>
{/if}
<RemplacementDialog />
{#if needsApproval && late}
  <ImageReview bind:this={review} {onview} />
{/if}
