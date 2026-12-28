<script lang="ts">
import Check from '@lucide/svelte/icons/check';
import Clapperboard from '@lucide/svelte/icons/clapperboard';
import ImageIcon from '@lucide/svelte/icons/image';
import Play from '@lucide/svelte/icons/play';
import Scissors from '@lucide/svelte/icons/scissors';
import Square from '@lucide/svelte/icons/square';
import { onDestroy } from 'svelte';
import { nomScenes } from '@/lib/controles';
import { prixEnviron } from '@/lib/estimation';
import { imagesIndependantes } from '@/lib/jobOrder';
import type { EtatMontage } from '@/lib/platform/montage';
import { type Job, production } from '@/lib/production.svelte';
import { qualitySummary, type Reviewed } from '@/lib/quality';
import { discardLabel, imageBatchLabel, type problemGroups, recoveryLabel, remaining, verdict, videoBatchLabel } from '@/lib/refs';
import { storyWriter, writerName } from '@/lib/settings.svelte';
import { estHiggsfield, serviceMessage } from '@/lib/tabs';
import { voiceSample } from '@/lib/voice';
import AccountGuide from '../AccountGuide.svelte';
import ConfirmationMagi from '../ConfirmationMagi.svelte';
import GenerationDialog from '../GenerationDialog.svelte';
import ImageReview from '../ImageReview.svelte';
import StepHead from '../StepHead.svelte';
import { lienIcone } from '../ui';
import Button from '../ui/Button.svelte';
import FileButton from '../ui/FileButton.svelte';
import Notice from '../ui/Notice.svelte';
import Lot, { essaisProposes } from './Lot.svelte';

let {
  head,
  validation = false,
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
  head: { path: string; title: string; sub?: string };
  /** Les images attendent leur accord : la barre du bas porte l’action, l’en-tête et les compteurs se taisent. */
  validation?: boolean;
  /** Les compteurs du bandeau suffisent alors : seules les vidéos avancent encore. */
  animation?: boolean;
  onmontage?: () => void;
  rendu?: EtatMontage;
  d1: boolean;
  d3: boolean;
  /** Demande partie sans résultat reçu : la retrouver passe avant toute nouvelle génération */
  late?: Job;
  problems: ReturnType<typeof problemGroups<Job>>;
  reviewed: Reviewed[];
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
  if (d3 && onmontage) return { label: 'Retour au montage', icone: Scissors, run: onmontage, n: 0 };
  const film = rendu?.film;
  if (d3 && film && !rendu?.erreur)
    return { label: 'Regarder le film', icone: Play, run: () => onview('/films/' + film.jeton, true), n: 0 };
  if (d3) return { label: film ? 'Recréer le MP4' : 'Créer le MP4', icone: Clapperboard, run: () => production.creerFilm(), n: 0 };
  if (has1 && !d1)
    return { label: 'Générer les planches', icone: ImageIcon, run: (duo = false) => production.runStep(1, undefined, duo), n: 1 };
  if (!d2)
    return {
      label: imageBatchLabel(J, production.ready),
      icone: ImageIcon,
      run: (duo = false, avecClaude = false) =>
        avecClaude ? production.runStep(2, undefined, duo, true) : production.runStep(2, undefined, duo),
      n: 2,
    };
  const [mini] = production.propositions;
  if (needsApproval && mini) return { label: 'Choisir la miniature', icone: ImageIcon, run: () => onshow(mini), n: 2 };
  if (needsApproval) return { label: 'Valider les images', icone: Check, run: openReview, n: 2 };
  const count = clips.filter((j) => !production.ready[j.out]).length;
  if (prompts.length)
    return {
      label: count === 1 ? 'Préparer la vidéo' : `Préparer les ${count} vidéos`,
      icone: Clapperboard,
      run: preparer,
      n: 3,
    };
  return {
    label: videoBatchLabel(count, clips.length),
    icone: Clapperboard,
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
const lancer = () => (confirmBatch ? approval?.open() : next.run());
const estime = $derived(estHiggsfield(site) ? prixEnviron(batch.reduce((t, j) => t + (j.duration ?? 0), 0)) : '');
const detail = $derived(
  batch.length
    ? `${batch.length} génération${batch.length > 1 ? 's' : ''} sur ${production.service(batch[0])} · ${estHiggsfield(site) ? `Payant${estime ? `, ${estime}` : ''}.` : 'Durée variable selon le service.'}${
        retries.length === 1
          ? ` Cette étape relance aussi « ${retries[0].label} ».`
          : retries.length
            ? ` Cette étape relance aussi les ${retries.length} tâches en échec, dont « ${retries[0].label} ».`
            : ''
      }`
    : '',
);
// Une vidéo refusée se règle d’abord : relancer le lot, elle comprise, se propose sous la cause, dans la file, et pas ici.
const enBas = $derived(
  animation && !late && problems.length > 0 && !production.running && next.n === 3 && batch.length > 0 && !needsApproval,
);
export const suite = () => (enBas ? { label: next.label, detail, run: lancer } : undefined);
const jobOf = (id: string) => J.find((j) => j.id === id);
const sample = $derived(next.n === 3 && P ? voiceSample(P.scenes, production.ready) : undefined);
const { pending, flagged, total } = $derived(qualitySummary(reviewed));
const pilot = $derived(sample ? jobOf(`vid:${sample}`) : undefined);
const pilotLibre = $derived(!late && !problems.length && !prompts.includes(pilot?.n ?? 0) ? pilot : undefined);
// Première dépense du film : une seule vidéo à regarder passe devant tout le lot. Ensuite, le lot reprend sa place.
const premier = $derived(
  estHiggsfield(site) &&
    !aEcrire &&
    !needsApproval &&
    !problems.length &&
    !late &&
    batch.length > 1 &&
    batch.length === clips.length &&
    essaisProposes(pilotLibre).length > 0,
);
const action = $derived(premier ? `Voir le prix des ${batch.length} vidéos` : next.label);
</script>

{#if P}
<section aria-label="Étape en cours" class="grid gap-bloc">
  {#snippet rappel()}
    {#if production.state.copyMissing}
      <span class="font-semibold text-warning">Copie à terminer</span>
      <a href="#tFiles" class="{lienIcone} text-link underline">Voir les fichiers du film</a>
    {/if}
  {/snippet}
  <StepHead {rappel} path={head.path} title={heading} sub={heading === head.title ? head.sub : enBas ? 'La cause et les gestes utiles sont en bas, dans « À régler ».' : undefined}>{#if !validation && !rendu?.etape && !production.progress.montage && !production.running && !enBas && !late}{@render primary()}{/if}</StepHead>
  <p role="status" aria-live="polite" class="sr-only">
    {#if !production.progress.montage && (!active.length || problems.length)}
      {#if d3 && !production.running && !problems.length}
        {#if pending}Analyse en cours · {total - pending} sur {total}{:else if flagged}{flagged} vidéo{flagged > 1 ? 's' : ''} à vérifier.{/if}
      {:else if next.n && !needsApproval && !production.running && !problems.length && production.conn[site]!=='ok'}Vérifie le compte avant de lancer ce lot.
      {:else if !production.running && !problems.length}{verdict(false, [], 0)}{/if}
    {/if}
  </p>
  <div class="flex flex-wrap items-center gap-3" hidden={validation || (!!onmontage && !pending && !flagged && !needsApproval)}>
    {#if !rendu?.etape && !production.progress.montage && !production.running && !late}
      {#if next.n && !needsApproval && !problems.length}
        <div class="w-full"><AccountGuide {site} target="nextStep" /></div>
      {/if}
      {#if batch.length}
        {#if !enBas}<p id="stepRetry" class="text-sm">{detail}</p>{/if}
        {#if confirmBatch}
          {#key batch.map(j=>j.id).join(',')}
            <GenerationDialog bind:this={approval} {parallele} anticiper={next.n===2 && production.peutAnticiper} kept={next.n===3?J.filter(j=>j.kind==='video'&&production.ready[j.out]).map(j=>j.n).join(', '):''} count={batch.length} label={next.label} video={next.n===3} pending={false} ready={false} onconfirm={next.run}/>
          {/key}
        {/if}
      {/if}
      {#if aEcrire && !ecriture}
        <p class="w-full text-sm">{writerName(storyWriter())} écrit {prompts.length>1?`${prompts.length} consignes vidéo`:'la consigne vidéo'} d’après tes images, avec ton abonnement. Le prix s’affiche ensuite et rien n’est payé sans ton accord.</p>
      {/if}
      {#if production.erreurMagi?.projet === P.id && !ecriture}
        <p role="alert" class="w-full text-sm text-danger">Scène {production.erreurMagi.n} · {production.erreurMagi.texte}</p>
      {/if}
      {#if d3 && !onmontage && rendu?.film && !rendu.erreur}
        <!-- Le titre annonce déjà le film prêt : ni contrôle ni montage à redemander. -->
      {:else if d3 && pending}
        <span class="text-sm text-fg-muted">Analyse en cours · {total - pending} sur {total}</span>
      {:else if d3 && flagged}
        <span class="text-sm">À regarder : {nomScenes(reviewed.filter((c) => c.report?.warnings.length).map((c) => c.n))}.</span>
      {:else if d3 && left && !onmontage}
        <span class="text-sm text-fg-muted">Tes vidéos sont prêtes à assembler.</span>
      {:else if left && !d3}
        <!-- Le bouton d’Animation dit déjà combien de vidéos il reste. -->
        {#if !animation}<span class="text-sm text-fg-muted">{left}</span>{/if}
      {:else}
        <!-- De retour sur les vidéos finies, le titre le dit déjà. -->
        {#if !onmontage}<span class="font-semibold text-success">Tout est prêt</span>{/if}
        {#if needsApproval}
          <Button variant="ghost" onclick={openReview}><Check size={16} aria-hidden="true" />Valider les images pour refaire des vidéos</Button>
        {/if}
      {/if}
      {#if d3 && montage && !onmontage}
        <span class="grow"></span>
        {#if rendu?.film && !rendu.erreur}<Button onclick={()=>production.creerFilm()}><Clapperboard size={16} aria-hidden="true" />Recréer le MP4</Button>{/if}
      {/if}
    {/if}
  </div>
  {#if !production.running && !ecriture && production.state.brouillonEnAttente != null}
    <Notice tone="warning" title="Consigne vidéo non enregistrée · Scène {production.state.brouillonEnAttente}">
      Vérifie ton quota Claude avant de reprendre l’écriture après la validation des images. Une demande a pu être envoyée.
    </Notice>
  {/if}
  {#if ecriture}
    <Notice tone="info" title="{writerName(storyWriter())} écrit les consignes vidéo">
      <p aria-live="polite">Scène {ecriture.n} · {ecriture.fait + 1} sur {ecriture.total}. Aucune vidéo n’est demandée.</p>
      {#snippet aside()}<Button size="sm" onclick={() => production.arreterMagi()}><Square size={14} aria-hidden="true" />Arrêter</Button>{/snippet}
    </Notice>
  {/if}
  {#snippet primary()}<Button id="nextStep" variant={premier ? 'secondary' : 'primary'} disabled={!!ecriture && next.n === 3} title={ecriture ? 'Attends la fin de l’écriture des consignes.' : undefined} aria-haspopup={confirmBatch || next.run===openReview?'dialog':undefined} aria-describedby={batch.length ? "stepRetry" : undefined} onclick={lancer}><next.icone size={16} aria-hidden="true" />{action}</Button>{/snippet}
  {#if production.operationError}
    <Notice tone="danger">{production.operationError}
      {#snippet aside()}<Button size="sm" onclick={()=>production.operationError=''}>Fermer</Button>{/snippet}
    </Notice>
  {/if}
  <Lot proposer={next.n===3 && !late && !problems.length} pilot={pilotLibre} {premier} {onview} {onshow} {onselect} counts={!d3 && !animation && !validation}/>
</section>
{#if needsApproval && !late}
  <ImageReview bind:this={review} {onview} />
{/if}
<ConfirmationMagi />
{/if}
