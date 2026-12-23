<script lang="ts">
import { clipReview } from '@/lib/clipReview.svelte';
import { approvalTitle, productionStage, stepOf, stepPath, stepTitles } from '@/lib/filmSteps';
import { filmTitle } from '@/lib/filmTitle.svelte';
import { repliques } from '@/lib/parse';
import { type Job, production } from '@/lib/production.svelte';
import { renderStatus } from '@/lib/renderStatus.svelte';
import { settings } from '@/lib/settings.svelte';
import { stateOf } from '@/lib/states';
import { sceneCount } from '@/lib/text';
import { safe } from '@/lib/util';
import DialogueCheck from './DialogueCheck.svelte';
import FilmStrip from './FilmStrip.svelte';
import FilmSummary from './FilmSummary.svelte';
import ImageGallery from './ImageGallery.svelte';
import MixButton from './MixButton.svelte';
import MixEditor from './MixEditor.svelte';
import MontageView from './MontageView.svelte';
import Deliverables from './produce/Deliverables.svelte';
import FileProduction from './produce/FileProduction.svelte';
import MontagePanel from './produce/MontagePanel.svelte';
import OngletMiniature from './produce/OngletMiniature.svelte';
import ProduceStatus from './produce/ProduceStatus.svelte';
import Raccords from './produce/Raccords.svelte';
import SceneInspector from './produce/SceneInspector.svelte';
import SheetList from './produce/SheetList.svelte';
import VueImages from './produce/VueImages.svelte';
import QualityReview from './QualityReview.svelte';
import TikTokPreview from './TikTokPreview.svelte';
import { sectionHead } from './ui';
import Button from './ui/Button.svelte';
import Notice from './ui/Notice.svelte';

// Écran Produire : il assemble les blocs de produce/ et garde ce qu'ils partagent (scène choisie,
// contrôle qualité, problèmes). Chaque bloc lit `production` pour le reste.
type Props = { onread?: () => void; title?: string; onview: (src: string, video: boolean, imageKey?: string) => void };
let { onview, onread, title = '' }: Props = $props();

const P = $derived(production.pkg);
const J = $derived(production.jobs);
const statusOfFilm = renderStatus();
const rendu = $derived(statusOfFilm());
const chars = $derived(J.filter((j) => j.group === 'char'));
const mini = $derived(J.find((j) => j.group === 'mini'));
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
  const status = j && production.progress[j.lane]?.id === id ? 'run' : s?.st;
  return stateOf(!!j, !!j && !!production.ready[j.out], status, s?.pendingResult, s?.collectionFailed);
};
let advanced = $derived(J.some((job) => job.group !== 'char' && production.ready[job.out]));
let sheetsOpen = $state(false);
const stage = $derived(productionStage(d3 && !late, d1, production.imagesReady, !!production.state.imagesApproved));
const montage = stepOf('Montage');
const images = stepOf('Images');
const approval = $derived(production.imagesReady && !production.state.imagesApproved);
// Galerie ouverte d’office tant que les images attendent leur validation ; un clic garde le choix.
let galerie = $derived(approval);
const output = stepOf('Export');
export const reached = () => (stage === montage ? output : stage);
// Onglet où le travail en est : l’export dès qu’un MP4 existe ou se crée, sinon l’étape de production.
const arrivee = $derived(
  stage === montage &&
    (rendu?.film || rendu?.etape || rendu?.erreur || production.progress.montage || production.montageError || production.state.exported)
    ? output
    : stage,
);
export const travail = () => arrivee;
let selected = $derived(arrivee);
export const current = () => selected;
const editing = $derived(stage === montage && selected < montage);
const inMontage = () => selected === montage;
export function goToStep(index: number) {
  selected = index;
  requestAnimationFrame(() => {
    window.scrollTo(0, 0);
    (document.querySelector<HTMLElement>('#tChars, #nextStep') ?? document.querySelector('h1'))?.focus({ preventScroll: true });
  });
}
const review = clipReview();
const dialogues = review.dialogues;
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
export const showProblems = () => file?.ouvrir();
function show(j: Job) {
  advanced = true;
  if (j.group !== 'scene' && (d3 || j.group === 'mini')) selected = stepOf(j.group === 'char' ? 'Planches' : 'Miniature');
  if (j.group === 'char') sheetsOpen = true;
  if (j.group === 'scene' && j.n) requestedScene = sel = j.n;
  requestAnimationFrame(() => {
    const target = document.getElementById(j.group === 'scene' ? 'detail' : `job-${j.id}`);
    target?.scrollIntoView({ block: 'center' });
    const action = document.getElementById(`action-${j.id}`) ?? document.getElementById(`thumb-${j.id}`);
    if (!action) target?.focus({ preventScroll: true });
    action?.scrollIntoView({ block: 'nearest' });
    action?.focus({ preventScroll: true });
  });
}
</script>
{#if P}
  {#snippet status()}
    <ProduceStatus head={{path:stepPath(selected),title:selected===images&&approval?approvalTitle:stepTitles[selected]}} gallery={selected===images&&galerie&&!late} {rendu} {d1} {d3} {late} {problems} {reviewed} onmontage={editing ? ()=>goToStep(montage):undefined} {onview} onshow={show} onselect={(n) => (sel = n)}>
      {#if !d3}<Raccords scenes={timeline}/>{/if}
    </ProduceStatus>
    {#key P?.id}<MontagePanel {rendu} {d3} {outLabel} {onview} />{/key}
  {/snippet}
  {#snippet finish()}
    <section class="col-start-1 grid min-w-0 gap-3" aria-labelledby="tFinish">
      <h2 id="tFinish" class="{sectionHead} text-lg font-semibold">Finitions</h2>
      {#key P?.id}
        <DialogueCheck scenes={P?.scenes ?? []} showRhythm={d1&&!inMontage()} pending={timeline.some(s=>production.ready['video:'+s.n]&&!s.timing&&repliques(s.vid).length>0)}/>
      {/key}
      {#if stage===stepOf('Vidéos') || reviewed.some(c=>c.url)}
        {#key P?.id}
          <QualityReview visual={review.visual} {dialogues} clips={reviewed}
            onretry={production.running || production.blockedReason(3) || rendu?.etape || production.progress.montage ? undefined : n => production.runOne(`vid:${n}`)}
            onscene={n=>{const job=jobOf(`vid:${n}`);if(job) show(job)}} />
        {/key}
        {#if reviewed.some(c=>c.url && c.line)}
          <p class="text-xs text-fg-muted">Pour le calage et la vérification des dialogues, ClipClap écoute le français sur ton ordinateur. La première écoute télécharge le modèle.</p>
        {/if}
      {/if}
    </section>
  {/snippet}
  {#if selected === images && galerie && production.imagesReady && !late}
    {#if stage===selected}{@render status()}{:else}<div class="flex items-center justify-between"><h2 class="text-lg font-semibold">Revoir les images</h2>
      <Button onclick={()=>goToStep(stage)}>{d3?'Retour au montage':'Retour aux vidéos'}</Button></div>{/if}
    <VueImages bind:galerie attente={approval}/>
    <ImageGallery {onview}/>
  {:else if selected === stepOf('Miniature')}
    <OngletMiniature {chars} {mini} late={!!late} {onview} retour={d3?'Retour au montage':'Reprendre la production'} onretour={()=>goToStep(stage)} />
  {:else if selected < stage && selected < stepOf('Vidéos')}
    {#if selected === images && production.imagesReady && !late}<VueImages bind:galerie attente={approval}/>{/if}
    <SheetList chars={selected===stepOf('Planches') ? chars : J.filter(j=>j.kind==='image' && j.group==='scene')} images={selected!==stepOf('Planches')} reuse={false} late={!!late} {onview}/>
    {#if selected!==stepOf('Planches')}<Deliverables filmReady={!!rendu?.film} {outLabel} />
    {:else if !chars.length}<p>Ce film réutilise des références sans planche à créer.</p>{/if}
    <div><Button onclick={()=>goToStep(stage)}>{d3?'Retour au montage':'Reprendre la production'}</Button></div>
  {:else if inMontage()}
    <MontageView onexport={()=>goToStep(output)} {finish} {shots} bind:selected={sel} onpreview={()=>tiktok=true} {onview}/>
  {:else if selected === output}
    <div class="grid grid-cols-[minmax(0,1fr)_minmax(460px,43%)] items-start gap-4">
      <section class="grid min-w-0 gap-3" aria-label="Export du film">
        {@render status()}
        <FilmSummary replie/>
        <div><Button onclick={()=>goToStep(montage)}>Retour au montage</Button>{#if rendu?.etape}<span class="ml-2 text-sm text-fg-muted">Le rendu continuera en arrière-plan.</span>{/if}</div>
      </section>
      <Deliverables filmReady={!!rendu?.film} {outLabel} montage />
    </div>
  {:else}
    {@const sideBySide = d1 && !late && !problems.length && !absent.length}
    {#if !sideBySide}{@render status()}{/if}
    {#if absent.length}
      <Notice tone="danger" title="Il manque {absent.length > 1 ? 'des images' : 'une image'}">
        <p>{absent.map(production.refLabel).join(', ')}. Ce scénario les réutilise sans les recréer. Importe d'abord la partie précédente, ou ajoute l'image avec
        « Remplacer par un fichier » sur une tâche qui en a besoin.</p>
      </Notice>
    {/if}
    {#if !d1}
      <div class="flex items-center gap-3">
        {#if onread}<Button size="sm" onclick={onread}>Relire le scénario · {sceneCount(timeline.length)}</Button>{/if}
        <Button size="sm" variant="ghost" aria-expanded={advanced} onclick={()=>advanced=!advanced}>{advanced?'Masquer les outils du film':'Voir tout le film'}</Button>
      </div>
      <DialogueCheck scenes={P.scenes}/>
    {/if}
    {#if !d1}<SheetList {chars} reuse={!d1} late={!!late} {onview} />{/if}
    {#if selected === images && production.imagesReady && !late}<VueImages bind:galerie attente={approval}/>{/if}
    <div hidden={!d1&&!advanced&&!late&&!problems.length&&!absent.length&&!production.state.copyMissing} class="grid grid-cols-[minmax(0,1fr)_clamp(336px,29vw,520px)] items-start gap-3">
        {#if sideBySide}<div class="grid min-w-0 gap-2">{@render status()}</div>{/if}
        <section aria-labelledby="tFilm" class="grid min-w-0 grid-cols-1 gap-3">
          <div class={sectionHead}>
            <h2 id="tFilm" tabindex="-1" class="scroll-mt-8 text-lg font-semibold">Le film</h2>
            <span class="grow text-sm text-fg-muted">{sceneCount(timeline.length)} · {production.durationSummary}</span>
            <Button variant="secondary" size="sm" onclick={() => (tiktok = true)}>Aperçu TikTok</Button>
          </div>
          <FilmStrip {shots} montage={false} bind:selected={sel} />
          <div class="flex flex-wrap items-center gap-3">
            <MixButton bind:open={mixage} />
            <span class="text-xs text-fg-muted">{production.mix.music && production.mix.volume ? 'Musique à '+production.mix.volume+' %' : 'Sans musique ajoutée'} · {production.mix.yellow?'Texte jaune':'Texte blanc'}</span>
          </div>
        </section>

        {#if mixage}{#key P?.id}<MixEditor inspecteur onclose={() => (mixage = false)} />{/key}
        {:else if scene}
          {#key scene.n}
            <SceneInspector {scene} {alerts} late={!!late} {onview} />
          {/key}
        {/if}

      {#if !editing}{@render finish()}{/if}
      {#if !editing || production.state.copyMissing}<Deliverables filmReady={!!rendu?.film} {outLabel} />{/if}
    </div>
    {#if d1 && chars.length && !editing}
      <details bind:open={sheetsOpen}>
        <summary class="cursor-pointer text-sm font-semibold">Planches des personnages ({chars.length})</summary>
        <SheetList {chars} reuse={false} late={!!late} {onview} />
      </details>
    {/if}
  {/if}
  <FileProduction bind:this={file} {title} {rendu} {late} {problems} {onview} onshow={show} />
{/if}

<TikTokPreview
  bind:open={tiktok}
  onthumbnail={() => (selected = stepOf('Miniature'))}
  onscene={(n) => {
    sel = n;
    requestAnimationFrame(() => {
      const detail = document.getElementById('detail');
      detail?.scrollIntoView({ block: 'center' });
      detail?.querySelector<HTMLElement>('button')?.focus({ preventScroll: true });
    });
  }}
/>
