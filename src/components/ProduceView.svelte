<script lang="ts">
import { clipReview } from '@/lib/clipReview.svelte';
import { allerEnTete, allerScene } from '@/lib/enTete';
import { approvalTitle, etapeAtteinte, productionStage, stepOf, stepPath, stepTitles, videosPretes } from '@/lib/filmSteps';
import { filmTitle } from '@/lib/filmTitle.svelte';
import { publierALaFin } from '@/lib/finRendu.svelte';
import { repliques } from '@/lib/parse';
import { type Job, production } from '@/lib/production.svelte';
import { renderStatus } from '@/lib/renderStatus.svelte';
import { allerProbleme, allerTache } from '@/lib/reperes';
import { settings } from '@/lib/settings.svelte';
import { stateOf } from '@/lib/states';
import { sceneCount } from '@/lib/text';
import { safe } from '@/lib/util';
import ConfirmationMagi from './ConfirmationMagi.svelte';
import ImageGallery from './ImageGallery.svelte';
import MixButton from './MixButton.svelte';
import MixEditor from './MixEditor.svelte';
import MontageView from './MontageView.svelte';
import StudioFilm from './miniatures/StudioFilm.svelte';
import AlerteRythme from './produce/AlerteRythme.svelte';
import AlertesFilm from './produce/AlertesFilm.svelte';
import BarreValidation from './produce/BarreValidation.svelte';
import Deliverables from './produce/Deliverables.svelte';
import EcranAnimation from './produce/EcranAnimation.svelte';
import ExportFilm from './produce/ExportFilm.svelte';
import FileProduction from './produce/FileProduction.svelte';
import ImagesAbsentes from './produce/ImagesAbsentes.svelte';
import LectureFilm from './produce/LectureFilm.svelte';
import LeFilm from './produce/LeFilm.svelte';
import MontagePanel from './produce/MontagePanel.svelte';
import OngletPlanches from './produce/OngletPlanches.svelte';
import ProduceStatus from './produce/ProduceStatus.svelte';
import PublicationFilm from './produce/PublicationFilm.svelte';
import SceneInspector from './produce/SceneInspector.svelte';
import SheetList from './produce/SheetList.svelte';
import VisuelsFilm from './produce/VisuelsFilm.svelte';
import VueImages from './produce/VueImages.svelte';
import TikTokPreview from './TikTokPreview.svelte';
import Button from './ui/Button.svelte';
import Verifications from './Verifications.svelte';

// Écran Produire : il assemble les blocs de produce/ et garde ce qu'ils partagent (scène choisie,
// contrôle qualité, problèmes). Chaque bloc lit `production` pour le reste.
let { onview, title = '' }: { title?: string; onview: (src: string, video: boolean, imageKey?: string) => void } = $props();

const P = $derived(production.pkg);
const J = $derived(production.jobs);
const statusOfFilm = renderStatus();
const rendu = $derived(statusOfFilm());
const chars = $derived(J.filter((j) => j.group === 'char'));
const timeline = $derived(production.timeline);
const outLabel = $derived(
  `${production.outDir ? production.outDir.name : `Téléchargements/${safe(settings.folder)}`}/${production.folder}`,
);
const d1 = $derived(production.stepDone(1));
const d3 = $derived(production.hasStep(3) && production.stepDone(3));
let absent = $state<string[]>([]);
$effect(() => {
  void production.ready;
  production
    .absent()
    .then((a) => (absent = a))
    .catch((e) => production.report(e));
});
// L'aperçu et le film calent les sous-titres sur les voix et prennent la couleur des planches, sans attendre un clic.
$effect(() => void production.preparerSousTitres());
// Une demande partie sans résultat reçu : la retrouver passe avant toute nouvelle génération
const late = $derived(J.find((j) => production.awaitingResult(j)));
// App recrée la vue par film. La sélection manuelle reste prioritaire après une récupération.
let requestedScene = $state<number>();
let sel = $derived(requestedScene ?? late?.n ?? P?.scenes[0]?.n ?? 1);
let tiktok = $state(false);
// Le studio de miniatures s’ouvre par-dessus l’étape en cours et la rend telle quelle.
let studio = $state(false);
function miniatures() {
  studio = true;
  // Avant la validation des images, c’est l’onglet Miniature : en sortir reprend la production.
  if (stage <= miniature) selected = miniature;
  allerEnTete('#tStudio');
}
let mixage = $state(false);
$effect(() => {
  if (P && !P.scenes.some((s) => s.n === sel)) sel = P.scenes[0]?.n ?? 1;
});
const scene = $derived(timeline.find((s) => s.n === sel));
const jobOf = (id: string) => J.find((j) => j.id === id);
// État d'une tâche dans la frise : symbole et mot, jamais la couleur seule (src/lib/states.ts)
const pill = (id: string) => {
  const j = jobOf(id);
  const s = j ? production.st(j) : undefined;
  const status = j && production.suivi(j) ? 'run' : s?.st;
  return stateOf(!!j, !!j && !!production.ready[j.out], status, s?.pendingResult, s?.collectionFailed);
};
let advanced = $derived(J.some((job) => job.group !== 'char' && production.ready[job.out]));
// Les planches se relisent avant la première image : elles restent ouvertes jusque-là. À partir d’Animation, elles vivent dans Visuels.
let sheetsOpen = $derived(!J.some((job) => job.group !== 'char' && production.ready[job.out]));
const stage = $derived(productionStage(d3 && !late, d1, production.imagesReady, !!production.state.imagesApproved));
const montage = stepOf('Montage');
const images = stepOf('Images');
const miniature = stepOf('Miniature');
const approval = $derived(production.imagesReady && !production.state.imagesApproved);
// Galerie ouverte d’office tant que les images attendent leur validation ; un clic garde le choix.
let galerie = $derived(approval);
const output = stepOf('Export');
const publication = stepOf('Publication sur TikTok');
// La publication s’ouvre dès qu’un MP4 existe, même si le suivant se prépare ou a échoué.
export const reached = () => (stage !== montage ? stage : rendu?.film ? publication : output);
const enRendu = $derived(!!rendu?.etape || !!production.progress.montage);
// Un rendu vu ici garde l’export comme arrivée : sa fin ne déplace pas un créateur parti ailleurs (`publierALaFin` s’en charge).
let suivi = $state(false);
$effect(() => {
  if (enRendu) suivi = true;
});
// Onglet où le travail en est : l’export pendant un rendu, la publication d’un film déjà créé, sinon l’étape de production.
const arrivee = $derived(
  stage !== montage ? stage : enRendu ? output : rendu?.film && !suivi ? publication : rendu?.film || rendu?.erreur ? output : stage,
);
const mp4 = $derived(!!rendu?.film && !rendu.erreur && !rendu.etape);
export const travail = () => etapeAtteinte(arrivee, mp4);
let selected = $derived(arrivee);
export const current = () => (studio ? miniature : selected);
// Trois miniatures au choix passent d’abord : l’en-tête y mène, la validation vient après.
const aValider = $derived(!studio && selected === images && approval && !d3 && !late && !production.propositions.length);
const editing = $derived(stage === montage && selected < montage);
const animation = $derived(selected === stepOf('Vidéos') && !editing);
// Images validées : Visuels devient une seule page, sans onglets. `visuel` est l’image ouverte dans son inspecteur.
const visuels = $derived(stage > miniature && selected >= stepOf('Planches') && selected <= miniature);
let visuel = $state('');
const refaire = $derived(
  production.running || production.blockedReason(3) || rendu?.etape || production.progress.montage
    ? undefined
    : (n: number) => production.runOne(`vid:${n}`),
);
function onscene(n: number) {
  const job = jobOf(`vid:${n}`);
  if (job) show(job);
}
// Source et Histoire se lisent chacune sur une seule page : leurs onglets ne servent qu’à l’écriture, dans Créer.
const lecture = $derived(selected < stepOf('Planches'));
export const onglets = () => (studio ? stage <= miniature : !lecture && !visuels);
export function goToStep(index: number) {
  // Images validées : l’onglet n’existe plus, la page Visuels montre la miniature et ouvre le studio.
  studio = index === miniature && stage <= miniature;
  aRevoir = undefined;
  selected = index;
  visuel = '';
  allerEnTete('#tHistoire, #tChars, #nextStep');
}
// Scène choisie à l’export pour être revue au montage.
let aRevoir = $state<number>();
function revoir(n: number) {
  goToStep(montage);
  requestedScene = sel = aRevoir = n;
  allerProbleme(n);
}
const surExport = () => selected === output && !studio;
publierALaFin(statusOfFilm, surExport, () => goToStep(publication));
const review = clipReview(statusOfFilm);
const reviewed = $derived(review.clips);
const alerts = $derived(reviewed.find((c) => c.n === sel)?.report?.warnings ?? []);
const shots = $derived(
  timeline.map((sc, i) => ({
    warning: !!reviewed[i]?.report?.warnings.length,
    n: sc.n,
    title: sc.title,
    dur: sc.dur,
    img: pill(`img:${sc.n}`),
    vid: pill(`vid:${sc.n}`),
    image: production.ready[`scene:${sc.n}`] ? production.urls[`scene:${sc.n}`] : undefined,
    clip: production.ready[`video:${sc.n}`] ? production.urls[`video:${sc.n}`] : undefined,
    line: repliques(sc.vid).join(' '),
  })),
);
// Une ligne par cause, partagée avec le badge du bandeau
const problems = $derived(production.problemes);
filmTitle(() => ({ title: P?.title ?? '', problem: !!problems.length, running: production.running }));
let file = $state<FileProduction>();
let statut = $state<ProduceStatus>();
export const showProblems = () => file?.ouvrir();
function show(j: Job) {
  advanced = true;
  if (j.group === 'mini' && stage <= miniature) return miniatures();
  studio = false;
  if (lecture) selected = arrivee;
  if (j.group !== 'scene' && (d3 || j.group === 'mini')) {
    selected = j.group === 'char' ? stepOf('Planches') : miniature;
    visuel = j.out;
  }
  if (j.group === 'char') sheetsOpen = true;
  if (j.group === 'scene' && j.n) requestedScene = sel = j.n;
  allerTache(j);
}
</script>
{#if P}
  {#snippet status()}
    <ProduceStatus bind:this={statut} head={{path:stepPath(selected),...(editing?videosPretes:{title:selected===images&&approval?approvalTitle:stepTitles[selected]})}} validation={aValider} {animation} {rendu} {d1} {d3} {late} {problems} {reviewed} onmontage={editing ? ()=>goToStep(montage):undefined} {onview} onshow={show} onselect={(n) => (sel = n)} />
    {#key P?.id}<MontagePanel {rendu} {d3} {onview} />{/key}
  {/snippet}
  {#snippet verifier()}
    {#key P?.id}<Verifications verification={review.verification} visual={review.visual} dialogues={review.dialogues} clips={reviewed} onretry={refaire} {onscene} scene={aRevoir} />{/key}
    <ConfirmationMagi /><!-- Le montage n’a pas d’en-tête d’étape : le prix d’une vidéo à refaire se confirme ici. -->
  {/snippet}
  {#if studio}
    <StudioFilm id={P.id} late={!!late} onglets={onglets()} {onview} onretour={() => (selected === miniature && !visuels ? goToStep(stage) : (studio = false))}
      retour={selected === publication ? 'Retour à la publication' : selected === output ? 'Retour à l’export' : selected === montage ? 'Retour au montage' : visuels ? 'Retour aux visuels' : 'Reprendre la production'} />
  {:else if lecture}
    <LectureFilm source={selected === stepOf('Source')} film={P} {onview} retour={d3?'Retour au montage':'Reprendre la production'} onretour={()=>goToStep(stage)} />
  {:else if visuels}
    <VisuelsFilm bind:choisi={visuel} fini={d3} late={!!late} {onview} onretour={()=>goToStep(stage)} onstudio={() => miniatures()}/>
  {:else if selected === images && galerie && production.imagesReady && !late}
    {@render status()}
    <ImageGallery {onview}><VueImages bind:galerie attente={approval}/></ImageGallery>
  {:else if selected < stage && selected < stepOf('Vidéos')}
    <OngletPlanches {chars} late={!!late} {onview} onretour={()=>goToStep(stage)} />
  {:else if selected === montage}
    <MontageView onexport={()=>goToStep(output)} {verifier} {shots} bind:selected={sel} verification={review.verification} {aRevoir} />
  {:else if selected === publication && rendu?.film}
    {#key P.id}<PublicationFilm {rendu} onexport={()=>goToStep(output)} onminiature={()=>miniatures()} />{/key}
  {:else if selected >= output}
    {#key P.id}<ExportFilm {rendu} clips={reviewed} verification={review.verification} bind:selected={sel} onmontage={()=>goToStep(montage)} onscene={revoir} onpublier={()=>goToStep(publication)} />{/key}
  {:else if selected === stepOf('Vidéos')}
    {@render status()}
    {#key P.id}<EcranAnimation {absent} {shots} clips={reviewed} bind:selected={sel} rythme={animation && d1} {outLabel} filmReady={!!rendu?.film}
      late={!!late} verification={review.verification} onretry={refaire} {onview} onpreview={()=>(tiktok=true)} />{/key}
  {:else}
    {const sideBySide = $derived(d1 && !late && !problems.length && !absent.length)}
    {#if !sideBySide}{@render status()}{/if}
    <ImagesAbsentes {absent} />
    {#if !d1}
      <div class="flex items-center gap-3">
        <Button size="sm" onclick={()=>goToStep(stepOf('Scénario'))}>Relire l’histoire · {sceneCount(timeline.length)}</Button>
        <Button size="sm" variant="ghost" aria-expanded={advanced} onclick={()=>advanced=!advanced}>{advanced?'Masquer les outils du film':'Voir tout le film'}</Button>
      </div>
      {#key P.id}<AlerteRythme/>{/key}
    {/if}
    {#if !d1}<SheetList {chars} reuse={!d1} late={!!late} {onview} />{/if}
    {#if selected === images && production.imagesReady && !late}<VueImages bind:galerie attente={approval}/>{/if}
    <div hidden={!d1&&!advanced&&!late&&!problems.length&&!absent.length&&!production.state.copyMissing} class="grid grid-cols-[minmax(0,1fr)_var(--panneau-large)] items-start gap-cartes">
        {#if sideBySide}<div class="grid min-w-0 gap-2">{@render status()}</div>{/if}
        <LeFilm {shots} bind:selected={sel} onpreview={()=>(tiktok=true)}><MixButton bind:open={mixage} /></LeFilm>
        {#if mixage}{#key P?.id}<MixEditor inspecteur onclose={() => (mixage = false)} />{/key}
        {:else if scene}
          {#key scene.n}<SceneInspector {scene} {alerts} late={!!late} {onview} />{/key}
        {/if}
      {#key P?.id}
        {#if d1}<AlerteRythme/>{/if}
        <AlertesFilm verification={review.verification} visual={review.visual} dialogues={review.dialogues} clips={reviewed} onretry={refaire} {onscene} />
      {/key}
      <Deliverables filmReady={!!rendu?.film} {outLabel} />
    </div>
    {#if d1 && chars.length && stage < stepOf('Vidéos')}
      <details bind:open={sheetsOpen}>
        <summary class="cursor-pointer text-sm font-semibold">Planches des personnages ({chars.length})</summary>
        <div class="mt-bloc"><SheetList {chars} reuse={false} late={!!late} {onview} /></div>
      </details>
    {/if}
  {/if}
  {#if aValider}<BarreValidation {galerie} />{/if}
  <FileProduction bind:this={file} {title} {rendu} {late} {problems} suite={statut?.suite()} {onview} onshow={show} />
{/if}

<TikTokPreview bind:open={tiktok} onthumbnail={() => miniatures()} onscene={(n) => { sel = n; allerScene(); }} />
