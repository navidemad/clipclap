<script lang="ts">
import { type ComponentProps, onDestroy, type Snippet } from 'svelte';
import { imagesIndependantes } from '@/lib/jobOrder';
import type { EtatMontage } from '@/lib/platform/montage';
import { type Job, production } from '@/lib/production.svelte';
import { qualitySummary } from '@/lib/quality';
import { discardLabel, imageBatchLabel, type problemGroups, recoveryLabel, remaining, verdict, videoBatchLabel } from '@/lib/refs';
import { storyWriter, writerName } from '@/lib/settings.svelte';
import { estHiggsfield, serviceMessage } from '@/lib/tabs';
import { voiceSample } from '@/lib/voice';
import AccountGuide from '../AccountGuide.svelte';
import ConfirmationMagi from '../ConfirmationMagi.svelte';
import GenerationDialog from '../GenerationDialog.svelte';
import ImageReview from '../ImageReview.svelte';
import QualityReview from '../QualityReview.svelte';
import StepHead from '../StepHead.svelte';
import { lienIcone } from '../ui';
import Button from '../ui/Button.svelte';
import FileButton from '../ui/FileButton.svelte';
import Notice from '../ui/Notice.svelte';
import Lot from './Lot.svelte';

let {
  children,
  head,
  gallery = false,
  animation = false,
  onmontage,
  rendu,
  d1,
  d3,
  late,
  problems,
  reviewed,
  onview,
  onshow,
  onselect,
}: {
  children: Snippet;
  head: { path: string; title: string; sub?: string };
  gallery?: boolean;
  /** Les compteurs du bandeau suffisent alors : seules les vidéos avancent encore. */
  animation?: boolean;
  onmontage?: () => void;
  rendu?: EtatMontage;
  d1: boolean;
  d3: boolean;
  /** Demande partie sans résultat reçu : la retrouver passe avant toute nouvelle génération */
  late?: Job;
  problems: ReturnType<typeof problemGroups<Job>>;
  reviewed: ComponentProps<typeof QualityReview>['clips'];
  onview: (src: string, video: boolean, imageKey?: string) => void;
  onshow: (job: Job) => void;
  onselect: (scene: number) => void;
} = $props();
const P = $derived(production.pkg);
const heading = $derived(
  late || problems.length
    ? 'À faire maintenant'
    : production.progress.montage || rendu?.etape
      ? 'Suivi du montage'
      : production.running
        ? 'Suivi de la production'
        : head.title,
);
const J = $derived(production.jobs);
const montage = window.studio?.montage;
const active = $derived(Object.values(production.progress));
const left = $derived(remaining(J, production.ready));
// Étapes : 1 planches, 2 scènes + miniature, 3 vidéos ; chacune ne s'ouvre qu'une fois la précédente prête
const has1 = $derived(production.hasStep(1));
const d2 = $derived(production.stepDone(2));
let review = $state<ImageReview>();
const openReview = () => review?.open();
const needsApproval = $derived(production.imagesReady && !production.state.imagesApproved);
// Avec Higgsfield, chaque scène a besoin de son prompt avant le lot. L’écrire ne lance aucune vidéo.
const prompts = $derived(production.imagesReady ? production.promptsManquants : []);
const ecriture = $derived(production.ecritureMagi?.projet === P?.id ? production.ecritureMagi : undefined);
const clips = $derived(J.filter((j) => j.kind === 'video'));
let quitte = false;
onDestroy(() => {
  quitte = true;
});
// Un seul geste : les prompts, puis le prix. Rien n’est payé avant l’accord donné dans la fenêtre du prix.
async function preparer() {
  const film = P?.id;
  await production.ecrireMagi(prompts);
  if (!quitte && P?.id === film && !prompts.length) await production.runStep(3);
}
const next = $derived.by(() => {
  // Un film peut déjà avoir tous ses clips sans planches ni miniature (import manuel).
  if (d3 && onmontage) return { label: 'Retour au montage', run: onmontage, n: 0 };
  const film = rendu?.film;
  if (d3 && film && !rendu?.erreur) return { label: 'Regarder le film', run: () => onview('/films/' + film.jeton, true), n: 0 };
  if (d3 && montage) return { label: film ? 'Recréer le MP4' : 'Créer le MP4', run: () => production.creerFilm(), n: 0 };
  if (d3) return { label: 'Exporter les fichiers pour un montage manuel', run: () => production.exportMontage(), n: 0 };
  if (has1 && !d1) return { label: 'Générer les planches', run: (duo = false) => production.runStep(1, undefined, duo), n: 1 };
  if (!d2)
    return {
      label: imageBatchLabel(J, production.ready),
      run: (duo = false, avecClaude = false) =>
        avecClaude ? production.runStep(2, undefined, duo, true) : production.runStep(2, undefined, duo),
      n: 2,
    };
  const [mini] = production.propositions;
  if (needsApproval && mini) return { label: 'Choisir la miniature', run: () => onshow(mini), n: 2 };
  if (needsApproval && gallery) {
    const count = J.filter((j) => j.kind === 'image' && j.group !== 'char').length;
    return {
      label: count === 1 ? 'Valider cette image' : count ? 'Valider ces ' + count + ' images' : 'Valider les références',
      run: () => production.approveImages(),
      n: 2,
    };
  }
  if (needsApproval) return { label: 'Valider les images', run: openReview, n: 2 };
  const count = clips.filter((j) => !production.ready[j.out]).length;
  if (prompts.length)
    return {
      label: count === 1 ? 'Préparer la vidéo' : `Préparer les ${count} vidéos`,
      run: preparer,
      n: 3,
    };
  return {
    label: videoBatchLabel(count, clips.length),
    run: () => production.runStep(3),
    n: 3,
  };
});
// Le moteur reprend uniquement les fichiers manquants de l’étape lancée.
const aEcrire = $derived(next.n === 3 && !needsApproval && prompts.length > 0);
const batch = $derived(
  next.n && !aEcrire && !(next.n === 2 && d2) ? J.filter((j) => production.steps[next.n].f(j) && !production.ready[j.out]) : [],
);
const parallele = $derived(next.n !== 3 && imagesIndependantes(batch));
const confirmBatch = $derived(parallele || batch.length >= 3 || (next.n === 3 && batch.length > 0));
const site = $derived(next.n === 3 ? production.prochainMoteur : 'gpt');
const retries = $derived(batch.filter((j) => production.st(j).st === 'err'));
let approval = $state<GenerationDialog>();
const jobOf = (id: string) => J.find((j) => j.id === id);
const sample = $derived(next.n === 3 && P ? voiceSample(P.scenes, production.ready) : undefined);
const { pending, flagged, total } = $derived(qualitySummary(reviewed));
const pilot = $derived(sample ? jobOf(`vid:${sample}`) : undefined);
</script>

{#if P}
<section aria-label="Étape en cours" class="grid gap-bloc">
  <StepHead path={head.path} title={heading} sub={heading === head.title ? head.sub : undefined}>{#if !rendu?.etape && !production.progress.montage && !production.running && !late}{@render primary()}{/if}</StepHead>
  <p role="status" aria-live="polite" class="sr-only">
    {#if !production.progress.montage && (!active.length || problems.length)}
      {#if d3 && !production.running && !problems.length}
        {#if pending}Analyse en cours · {total - pending} sur {total}{:else if flagged}{flagged} vidéo{flagged > 1 ? 's' : ''} à vérifier.{/if}
      {:else if next.n && !needsApproval && !production.running && !problems.length && production.conn[site]!=='ok'}Vérifie le compte avant de lancer ce lot.
      {:else if !production.running && !problems.length}{verdict(false, [], 0)}{/if}
    {/if}
  </p>
  <div class="flex flex-wrap items-center gap-3" hidden={!!onmontage && !pending && !flagged && !needsApproval}>
    {#if !rendu?.etape && !production.progress.montage && !production.running && !late}
      {#if next.n && !needsApproval && !problems.length}
        <div class="w-full"><AccountGuide {site} target="nextStep" /></div>
      {/if}
      {#if batch.length}
        <p id="stepRetry" class="text-sm">{batch.length} génération{batch.length>1?'s':''} sur {production.service(batch[0])} · {estHiggsfield(site)?'Payant. Le prix s’affiche avant l’envoi.':'Durée variable selon le service.'}
          {#if retries.length}Cette étape relance aussi {#if retries.length === 1}« {retries[0].label} »{:else}les {retries.length} tâches en échec, dont « {retries[0].label} »{/if}.{/if}
        </p>
        {#if confirmBatch}
          {#key batch.map(j=>j.id).join(',')}
            <GenerationDialog bind:this={approval} {parallele} anticiper={next.n===2 && production.peutAnticiper} kept={next.n===3?J.filter(j=>j.kind==='video'&&production.ready[j.out]).map(j=>j.n).join(', '):''} count={batch.length} label={next.label} video={next.n===3} pending={false} ready={false} onconfirm={next.run}/>
          {/key}
        {/if}
      {/if}
      {#if aEcrire && !ecriture}
        <p class="w-full text-sm">{writerName(storyWriter())} écrit {prompts.length>1?`${prompts.length} prompts`:'le prompt'} d’après tes images, avec ton abonnement. Le prix s’affiche ensuite et rien n’est payé sans ton accord.</p>
      {/if}
      {#if production.erreurMagi?.projet === P.id && !ecriture}
        <p role="alert" class="w-full text-sm text-danger">Scène {production.erreurMagi.n} · {production.erreurMagi.texte}</p>
      {/if}
      {#if needsApproval && !d3}
        <span class="text-sm text-fg-muted">Cette validation ne lance aucune vidéo.</span>
      {:else if d3 && !onmontage && rendu?.film && !rendu.erreur}
        <!-- Le titre annonce déjà le film prêt : ni contrôle ni montage à redemander. -->
      {:else if d3 && pending}
        <span class="text-sm text-fg-muted">Analyse en cours · {total - pending} sur {total}</span>
      {:else if d3 && flagged}
        <span class="text-sm text-fg-muted">Vérifie les dialogues et les raccords.</span>
      {:else if d3 && left && !onmontage}
        <span class="text-sm text-fg-muted">Tes vidéos sont prêtes à assembler.</span>
      {:else if left && !d3}
        <span class="text-sm text-fg-muted">{left}</span>
      {:else}
        <!-- De retour sur les vidéos finies, le titre le dit déjà. -->
        {#if !onmontage}<span class="font-semibold text-success">Tout est prêt</span>{/if}
        {#if needsApproval}
          <Button variant="ghost" onclick={openReview}>Valider les images pour refaire des vidéos</Button>
        {/if}
      {/if}
      {#if d3 && montage && !onmontage}
        <span class="grow"></span>
        {#if rendu?.film && !rendu.erreur}<Button onclick={()=>production.creerFilm()}>Recréer le MP4</Button>{/if}
        {#if !production.state.exported || production.montageError}<details class="text-sm">
          <summary class="cursor-pointer text-link">Montage manuel · SRT et scripts</summary>
          <Button variant="ghost" size="sm" onclick={() => production.exportMontage()}>Exporter les fichiers pour un montage manuel</Button>
        </details>{/if}
      {/if}
    {/if}
  </div>
  {#if !production.running && !ecriture && production.state.brouillonEnAttente != null}
    <Notice tone="warning" title="Prompt non enregistré · Scène {production.state.brouillonEnAttente}">
      Vérifie ton quota Claude avant de reprendre l’écriture après la validation des images. Une demande a pu être envoyée.
    </Notice>
  {/if}
  {#if ecriture}
    <Notice tone="info" title="{writerName(storyWriter())} écrit les prompts Higgsfield">
      <p aria-live="polite">Scène {ecriture.n} · {ecriture.fait + 1} sur {ecriture.total}. Aucune vidéo n’est demandée.</p>
      {#snippet aside()}<Button size="sm" onclick={() => production.arreterMagi()}>Arrêter</Button>{/snippet}
    </Notice>
  {/if}
  {#snippet primary()}<Button id="nextStep" variant="primary" disabled={!!ecriture && next.n === 3} title={ecriture ? 'Attends la fin de l’écriture des prompts.' : undefined} aria-haspopup={confirmBatch || next.run===openReview?'dialog':undefined} aria-describedby={batch.length ? "stepRetry" : undefined} onclick={()=>confirmBatch?approval?.open():next.run()}>{next.label}</Button>{/snippet}
  {@render children()}
  {#if production.operationError}
    <Notice tone="danger">{production.operationError}
      {#snippet aside()}<Button size="sm" onclick={()=>production.operationError=''}>Fermer</Button>{/snippet}
    </Notice>
  {/if}
  {#if production.state.copyMissing}
    <p class="flex flex-wrap items-center gap-2 text-sm">
      <span class="text-warning">Copie à terminer</span>
      <a href="#tFiles" class="{lienIcone} text-link underline">Voir les fichiers du film</a>
    </p>
  {/if}
  <Lot proposer={next.n===3 && !aEcrire && !late && !problems.length} pilot={!late&&!problems.length&&!prompts.includes(pilot?.n??0)?pilot:undefined} {onview} {onshow} {onselect} counts={!d3 && !animation}/>
</section>
{#if needsApproval && !late}
  <ImageReview bind:this={review} {onview} />
{/if}
<ConfirmationMagi />
{/if}
