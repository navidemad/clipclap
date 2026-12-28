<script lang="ts">
import { clipReview } from '@/lib/clipReview.svelte';
import { dossierFilms } from '@/lib/dossierFilms';
import { allerEnTete, allerScene } from '@/lib/enTete';
import {
  approvalTitle,
  etapeAtteinte,
  imagesCommencees,
  imagesPretes,
  libelleRetour,
  ongletsDuFilm,
  pageDuFilm,
  productionStage,
  stepCounts,
  stepOf,
  stepTitles,
  videosPretes,
} from '@/lib/filmSteps';
import { filmTitle } from '@/lib/filmTitle.svelte';
import { arriveeFilm, publierALaFin } from '@/lib/finRendu.svelte';
import { plansFilm } from '@/lib/plansFilm';
import { type Job, production } from '@/lib/production.svelte';
import { renderStatus } from '@/lib/renderStatus.svelte';
import { allerProbleme, allerTache } from '@/lib/reperes';
import { sceneCount } from '@/lib/text';
import ImageGallery from './ImageGallery.svelte';
import ImageReview from './ImageReview.svelte';
import MixButton from './MixButton.svelte';
import MixEditor from './MixEditor.svelte';
import StudioFilm from './miniatures/StudioFilm.svelte';
import AlerteRythme from './produce/AlerteRythme.svelte';
import AlertesFilm from './produce/AlertesFilm.svelte';
import BarreMiniature from './produce/BarreMiniature.svelte';
import BarreValidation from './produce/BarreValidation.svelte';
import Deliverables from './produce/Deliverables.svelte';
import EcranAnimation from './produce/EcranAnimation.svelte';
import EcranMontage from './produce/EcranMontage.svelte';
import FileProduction from './produce/FileProduction.svelte';
import ImagesAbsentes from './produce/ImagesAbsentes.svelte';
import LectureFilm from './produce/LectureFilm.svelte';
import LeFilm from './produce/LeFilm.svelte';
import MontagePanel from './produce/MontagePanel.svelte';
import OngletPlanches from './produce/OngletPlanches.svelte';
import ProduceStatus from './produce/ProduceStatus.svelte';
import SceneInspector from './produce/SceneInspector.svelte';
import SheetList from './produce/SheetList.svelte';
import VisuelsFilm from './produce/VisuelsFilm.svelte';
import VueImages from './produce/VueImages.svelte';
import TikTokPreview from './TikTokPreview.svelte';
import Button from './ui/Button.svelte';

// Écran Produire : il assemble les blocs de produce/ et garde ce qu'ils partagent (scène choisie,
// contrôle qualité, problèmes). Chaque bloc lit `production` pour le reste.
let { onview, title = '' }: { title?: string; onview: (src: string, video: boolean, imageKey?: string) => void } = $props();

const P = $derived(production.pkg);
const J = $derived(production.jobs);
const statusOfFilm = renderStatus();
const rendu = $derived(statusOfFilm());
const chars = $derived(J.filter((j) => j.group === 'char'));
const timeline = $derived(production.timeline);
const outLabel = $derived(`${dossierFilms()}/${production.folder}`);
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
let advanced = $derived(J.some((job) => job.group !== 'char' && production.ready[job.out]));
const stage = $derived(productionStage(d3 && !late, d1, production.imagesReady, !!production.state.imagesApproved));
const montage = stepOf('Montage');
const images = stepOf('Images');
const miniature = stepOf('Miniature');
const approval = $derived(production.imagesReady && !production.state.imagesApproved);
// Galerie ouverte d’office tant que les images attendent leur validation. Un clic garde le choix : sans la valeur intermédiaire,
// chaque enregistrement du film rouvrirait la galerie.
const imagesAVoir = $derived(production.scenesReady && !production.state.imagesApproved);
let galerie = $derived(imagesAVoir);
const output = stepOf('Export');
const publication = stepOf('Publication sur TikTok');
// La publication s’ouvre dès qu’un MP4 existe, même si le suivant se prépare ou a échoué.
// Images reçues, miniature à faire ou images à valider : l’onglet Images est fait, le film attend sa miniature ou l’accord.
export const reached = () =>
  stage === montage ? (rendu?.film ? publication : output) : stage === images && production.scenesReady ? miniature : stage;
// Planches prêtes : le créateur les regarde et passe lui-même aux images. Un film rouvert avant ce clic y revient aussi.
let planchesVues = $state(false);
const attendPassage = $derived(
  stage === images && !planchesVues && !!chars.length && !imagesCommencees(J, production.ready, production.state.jobs),
);
const arrivee = $derived.by(arriveeFilm(() => (attendPassage ? stepOf('Planches') : stage), statusOfFilm));
const mp4 = $derived(!!rendu?.film && !rendu.erreur && !rendu.etape);
/** Le montage n’est pas fini tant que l’IA vérifie ou qu’une scène signalée attend. */
const aVerifier = () => (review.verification.etape || review.verification.propositions(false).length ? stepOf('Montage') : undefined);
export const travail = () => etapeAtteinte(arrivee, mp4);
let selected = $derived(arrivee);
export const current = () => (studio ? miniature : selected);
// Les images d’abord, la miniature ensuite, puis l’accord : il se donne sur les images ou dans le studio, dès que tout est là.
const enVisuels = $derived((studio ? stage <= miniature : selected === images) && !production.state.imagesApproved && !d3 && !late);
const versMiniature = $derived(enVisuels && !studio && production.miniatureAFaire);
const aValider = $derived(enVisuels && approval && !production.propositions.length);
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
  const job = J.find((j) => j.id === `vid:${n}`);
  if (job) show(job);
}
// Source et Histoire se lisent chacune sur une seule page : leurs onglets ne servent qu’à l’écriture, dans Créer.
const lecture = $derived(selected < stepOf('Planches'));
const page = $derived(pageDuFilm(selected, { studio, validees: stage > miniature }));
export const onglets = () => ongletsDuFilm(current(), reached(), { counts: stepCounts(J, production.ready), aVerifier: aVerifier(), page });
export function goToStep(index: number) {
  // Images validées : l’onglet n’existe plus, la page Visuels montre la miniature et ouvre le studio.
  studio = index === miniature && stage <= miniature;
  aRevoir = undefined;
  if (index >= images) planchesVues = true;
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
// Une vidéo reçue n’est pas une vidéo validée : le titre dit combien attendent un regard, et que rien n’est obligatoire.
const signalees = $derived(reviewed.filter((c) => c.report?.warnings.length).length);
const enTeteVideos = $derived(
  signalees
    ? {
        title: `${reviewed.length} vidéo${reviewed.length > 1 ? 's' : ''} reçue${reviewed.length > 1 ? 's' : ''} · ${signalees} à vérifier`,
        sub: 'Garde ou refais chaque scène signalée. Tu peux aussi passer au montage et y revenir plus tard.',
      }
    : videosPretes,
);
const shots = $derived(plansFilm(timeline, reviewed, production));
// Une ligne par cause, partagée avec le badge du bandeau
const problems = $derived(production.problemes);
// Une scène refusée se corrige avant tout : elle s’affiche dès l’arrêt, une seule fois. Un clic ailleurs reste libre.
const enEchec = $derived(production.running ? undefined : problems.find((p) => p.job.group === 'scene')?.job.n);
$effect(() => {
  if (enEchec) requestedScene = enEchec;
});
filmTitle(() => ({ title: P?.title ?? '', problem: !!problems.length, running: production.running }));
let file = $state<FileProduction>();
let statut = $state<ProduceStatus>();
export const showProblems = () => file?.ouvrir();
function show(j: Job) {
  advanced = true;
  if (j.group === 'mini' && stage <= miniature) return miniatures();
  studio = false;
  if (lecture) selected = arrivee;
  // Une planche ne se voit que dans son onglet : la montrer, c’est l’ouvrir.
  if (j.group !== 'scene') {
    selected = j.group === 'char' ? stepOf('Planches') : miniature;
    visuel = j.out;
  }
  if (j.group === 'scene' && j.n) requestedScene = sel = j.n;
  allerTache(j);
}
</script>
{#if P}
  {#snippet status()}
    <ProduceStatus bind:this={statut} head={editing?enTeteVideos:{title:versMiniature?imagesPretes:selected===images&&approval?approvalTitle:stepTitles[selected]}} validation={aValider||versMiniature} {animation} {rendu} {d1} {d3} {late} {problems} {reviewed} onmontage={editing ? ()=>goToStep(montage):undefined} {onview} onshow={show} onselect={(n) => (sel = n)} />
    {#key P?.id}<MontagePanel {rendu} {d3} {onview} />{/key}
  {/snippet}
  {#if studio}
    <StudioFilm id={P.id} late={!!late} {aValider} {onview} onretour={() => (selected === miniature && !visuels ? goToStep(stage) : (studio = false))}
      retour={selected === publication ? 'Retour à la publication' : selected === output ? 'Retour à l’export' : selected === montage ? 'Retour au montage' : visuels ? 'Retour aux visuels' : libelleRetour(stage, approval)} />
  {:else if lecture}
    <LectureFilm source={selected === stepOf('Source')} film={P} {onview} retour={d3 ? 'Retour au montage' : libelleRetour(stage, approval)} onretour={()=>goToStep(stage)} />
  {:else if visuels}
    <VisuelsFilm bind:choisi={visuel} fini={d3} late={!!late} {onview} onretour={()=>goToStep(stage)} onstudio={() => miniatures()}/>
  {:else if selected === images && galerie && production.scenesReady && !late}
    {@render status()}
    <ImageGallery {onview}><VueImages bind:galerie attente={approval}/></ImageGallery>
  {:else if selected < stage && selected < stepOf('Vidéos')}
    <OngletPlanches {chars} late={!!late} suivante={attendPassage} {onview} onretour={()=>goToStep(stage)} />
  {:else if selected >= montage}
    <EcranMontage id={P.id} onglet={selected} {rendu} {shots} {review} bind:selected={sel} {aRevoir}
      onstep={goToStep} {onscene} onretry={refaire} onrevoir={revoir} onminiature={miniatures} />
  {:else if selected === stepOf('Vidéos')}
    {@render status()}
    {#key P.id}<EcranAnimation {absent} {shots} clips={reviewed} bind:selected={sel} rythme={animation && d1} {outLabel}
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
    {#if selected === images && production.scenesReady && !late}<VueImages bind:galerie attente={approval}/>{/if}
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
      {#if production.state.copyMissing}<Deliverables {outLabel} />{/if}
    </div>
  {/if}
  {#if versMiniature}<BarreMiniature onpasser={() => goToStep(miniature)} />
  {:else if aValider}
    <BarreValidation galerie={galerie && !studio} />
    {#if studio}<ImageReview {onview} onvalide={() => (studio = false)} />{/if}
  {/if}
  <FileProduction bind:this={file} {title} {rendu} {late} {problems} suite={statut?.suite()} {onview} onshow={show} />
{/if}

<TikTokPreview bind:open={tiktok} onthumbnail={() => miniatures()} onscene={(n) => { sel = n; allerScene(); }} />
