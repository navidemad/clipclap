<script lang="ts">
import ArrowLeft from '@lucide/svelte/icons/arrow-left';
import ArrowRight from '@lucide/svelte/icons/arrow-right';
import ListChecks from '@lucide/svelte/icons/list-checks';
import MessageSquareText from '@lucide/svelte/icons/message-square-text';
import Sparkles from '@lucide/svelte/icons/sparkles';
import { onMount, tick } from 'svelte';
import { departDe, type Ecran, ecranDe, enTete, ongletsCreation, stadeDe, suivant, texteCourt, tonLibre } from '@/lib/creation';
import { draft } from '@/lib/draft.svelte';
import { reportIssue } from '@/lib/feedback.svelte';
import { createHead } from '@/lib/filmSteps';
import { preparation } from '@/lib/preparation.svelte';
import { conseiller, garderConseils, suivreConseil } from '@/lib/recommandation';
import type { Regie } from '@/lib/regie';
import { scenesLongues, settings, storyWriter, writerName } from '@/lib/settings.svelte';
import { siteName } from '@/lib/tabs';
import Adaptation from './Adaptation.svelte';
import ChoixAmbiance from './create/ChoixAmbiance.svelte';
import ChoixCamera from './create/ChoixCamera.svelte';
import ChoixDuree from './create/ChoixDuree.svelte';
import ChoixTon from './create/ChoixTon.svelte';
import EtapeDemande from './create/EtapeDemande.svelte';
import EtapeIdee from './create/EtapeIdee.svelte';
import EtapeSource from './create/EtapeSource.svelte';
import PointDepart from './create/PointDepart.svelte';
import Proposal from './create/Proposal.svelte';
import Recapitulatif from './create/Recapitulatif.svelte';
import Preparation from './Preparation.svelte';
import StepHead from './StepHead.svelte';
import { card, lienIcone } from './ui';
import Button from './ui/Button.svelte';
import WritingProgress from './WritingProgress.svelte';

// Écran Créer : une suite d’écrans courts, une décision par écran (src/lib/creation.ts), puis la proposition de l’IA.
// L’écran ouvert vit dans le brouillon : le rouvrir ramène au même endroit.
let { ondone }: { ondone: () => void } = $props();
const D = $derived(draft.d);
const dis = $derived(draft.busy);
const chat = $derived(D.turns.length > 0);
const writer = $derived(writerName(storyWriter()));
const original = $derived(D.idea != null);
const ecran = $derived(ecranDe(D, !!draft.live));
const first = $derived(ecran === 'depart');
/** La préparation des comptes précède le film : ses étapes n’ont pas encore commencé. */
const enPreparation = $derived(first && preparation.bloque && !dis);
export function prepare() {
  return enPreparation;
}
export function reached() {
  return draft.live?.package || D.phase === 'import' ? 3 : chat || draft.live ? 2 : draft.canAsk() || draft.videoUrl ? 1 : 0;
}
// La proposition et le scénario partagent un écran : l’étape atteinte décide, un clic sur l’autre la change.
let volet = $derived(Math.max(2, reached()));
export function current() {
  return ecran === 'proposition' ? volet : stadeDe(ecran);
}
export function onglets() {
  return ongletsCreation(ecran, D, { current: current(), reached: reached(), pret: draft.canAsk(), contenu: draft.hasContent() });
}
/** Une étape ou une partie du bandeau : son rang dans `stages`, ou l’écran de la création. */
export async function goToStep(index: number | string) {
  if (typeof index === 'string') return aller(index as Ecran);
  if (index > 1) {
    volet = index;
    if (ecran !== 'proposition') draft.aller('proposition');
    await tick();
    const target = document.querySelector<HTMLElement>(index === 3 ? '#scenarioWriting' : '#tChat, [role=status]');
    target?.scrollIntoView({ block: 'center' });
    target?.focus({ preventScroll: true });
    return;
  }
  if (stadeDe(ecran) === index) return;
  await aller(index ? 'personnages' : 'source');
}
async function aller(e: Ecran) {
  draft.aller(e);
  await placer();
}
/** Le clavier et la lecture d’écran repartent de ce que l’écran demande : son seul champ, sinon son titre. */
async function placer() {
  await tick();
  window.scrollTo(0, 0);
  const cible = original ? 'textarea#sourcePanel' : depart === 'texte' ? '#cTr' : '#cUrl';
  const champ = ecran === 'source' && !draft.videoUrl ? document.querySelector<HTMLElement>(cible) : null;
  (champ ?? document.getElementById('tEcran'))?.focus({ preventScroll: true });
}
onMount(() => {
  void draft.chargerRetours();
  if (ecran === 'source' && document.activeElement === document.body) void placer();
});

// L'avancement s'affiche à côté de l'action qui l'a lancé
const writingStatus = $derived(draft.asr || draft.translating ? '' : draft.status);
const validating = $derived(ecran === 'proposition' && chat && !draft.live?.package && D.phase !== 'concepts');
// Une accroche ou une fin choisie dans la proposition doit partir en modification avant la validation.
let accroche = $state('');
let fin = $state('');
const choisi = $derived(!!(accroche || fin));
// Tant qu’une retouche de la relecture reste cochée, l’appliquer est l’action principale ; valider reste possible.
const aRetoucher = $derived(!!draft.retenues().length);
const tropPleines = $derived(validating ? draft.tropPleines : []);
const avisRelecture = $derived.by(() => {
  if (draft.relectureSeule) return `${writer} relit ton histoire…`;
  const n = draft.relecture?.retouches.length;
  if (n === undefined) return '';
  return n ? `${writer} propose ${n > 1 ? `${n} retouches` : 'une retouche'}` : 'Histoire relue, rien à retoucher';
});
const depart = $derived(departDe(D));
const head = $derived(
  ecran === 'proposition'
    ? createHead(volet, {
        chat,
        writing: !!draft.live,
        concepts: D.phase === 'concepts',
        resume: D.phase === 'import',
        idea: original,
        writer,
      })
    : enTete(ecran, { depart, video: !!draft.videoUrl, writer, serie: !!D.bible }),
);
const apres = $derived(suivant(ecran, D));
const raccourci = $derived(!chat && stadeDe(ecran) === 1 && ecran !== 'demande');
// Avant la vidéo, l’action de l’écran est de l’apporter : « Continuer » n’aurait rien à continuer.
const sansSource = $derived(ecran === 'source' && (depart === 'lien' || depart === 'video') && !draft.videoUrl && !draft.canAsk());
const attente = $derived(
  dis
    ? draft.status || 'Attends la fin de l’opération en cours.'
    : ecran === 'source' && !draft.canAsk()
      ? draft.nomEnDouble
        ? `Change le nom du nouveau personnage : ${draft.nomEnDouble} est déjà dans la série.`
        : original
          ? 'Écris ton idée pour continuer.'
          : 'Ajoute les dialogues ou joins les images pour continuer.'
      : undefined,
);
const occupe = $derived(dis ? draft.status || 'Opération en cours' : undefined);
const conseil = $derived(
  original
    ? conseiller({ idee: D.idea })
    : conseiller({ dialogues: draft.translation?.lines.join('\n') ?? D.transcript, legende: D.desc, duree: D.duration }),
);
const enregistrer = () => draft.save().catch(() => reportIssue('Brouillon non enregistré. Vérifie l’espace libre et réessaie.'));
// Un choix conseillé et pas encore pris se garde en un clic, sans passer par sa vignette.
// Un geste sur l’écran, même pour revenir à l’automatique, ou « Continuer », vaut réponse : le conseil n’insiste pas.
const conseilSuivi = $derived(chat || D.regles?.includes(ecran) ? undefined : suivreConseil(ecran, conseil, D));
function changer() {
  draft.trancher(ecran);
  void enregistrer();
}
function continuer(e: Ecran) {
  if (stadeDe(ecran)) draft.trancher(ecran);
  void aller(e);
}
/** Le reste comme conseillé, sans passer par chaque écran. Ce que le créateur a réglé ne bouge pas. */
function toutGarder() {
  Object.assign(draft.d, garderConseils(conseil, $state.snapshot(D)));
  void aller('demande');
}
function garderConseil(e: Ecran) {
  if (conseilSuivi) Object.assign(draft.d, conseilSuivi);
  void aller(e);
}
const saveStyle = (choix: Partial<Regie>) =>
  void draft
    .saveRegie({ ...$state.snapshot(D.regie), roles: $state.snapshot(D.regie?.roles) ?? [], ...choix })
    .catch(() => reportIssue('Choix non enregistré. Vérifie l’espace libre et réessaie.'));
async function generate() {
  if (await draft.generate()) ondone();
}
const modelSize = window.studio?.transcription ? 'environ 2,55 Go' : 'environ 80 Mo';
</script>

{#if enPreparation}
  <Preparation />
{:else if first}
  <section class="grid gap-cartes" aria-labelledby="tHero">
    <div class="grid gap-2">
      <h2 id="tHero" class="text-xl font-semibold">D’où part ton film ?</h2>
      <p class="text-fg-muted">Choisis ce que tu as sous la main. L’IA imagine ensuite les personnages et l’histoire avec toi.</p>
    </div>
    {#if dis}<p role="status" class="font-semibold text-info">{draft.status}</p>{/if}
    <PointDepart busy={occupe} onchoisir={(d) => { draft.partirDe(d); void placer(); }}
      onvideo={(file) => { draft.partirDe('video'); void draft.dropVideo(file); }} />
    {#if draft.hasContent()}<Button class="justify-self-start" onclick={() => aller('source')}><ArrowLeft size={16} aria-hidden="true" />Revenir à ma source</Button>{/if}
  </section>
{:else}
<div class="grid gap-cartes">
  {#snippet rappel()}
    <!-- Un raccourci, pas la suite : près de l’aide, il laisse sa place à la troisième ligne du bandeau, même sur un petit portable. -->
    {#if raccourci}<Button size="sm" variant="ghost" disabled={!!attente} title={attente} onclick={toutGarder}><ListChecks size={16} aria-hidden="true" />Garder les réglages conseillés</Button>{/if}
    {#if tropPleines.length}
      <span class="font-semibold text-warning">{tropPleines.length > 1 ? `${tropPleines.length} scènes trop pleines` : `Scène ${tropPleines[0].scene} trop pleine`}</span>
      <a href="#tropPleines" class="{lienIcone} text-link underline">Voir quoi faire</a>
    {/if}
    <span role="status">{validating ? avisRelecture : ''}</span>
    {#if validating && draft.relecture?.retouches.length}<a href="#relectureHistoire" class="{lienIcone} text-link underline">Voir la relecture</a>{/if}
  {/snippet}
  <StepHead id="tEcran" {rappel} title={head.title} sub={head.sub}>
    {#if ecran !== 'proposition'}
      {#if apres && !sansSource}
        <Button size="sm" variant={chat || conseilSuivi ? 'secondary' : 'primary'} disabled={!!attente} title={attente} onclick={() => continuer(apres)}><ArrowRight size={16} aria-hidden="true" />{conseilSuivi ? 'Continuer sans le conseil' : 'Continuer'}</Button>
        {#if conseilSuivi}<Button size="sm" variant="primary" disabled={!!attente} title={attente} onclick={() => garderConseil(apres)}><Sparkles size={16} aria-hidden="true" />Garder le conseil</Button>{/if}
      {/if}
      {#if chat}<Button size="sm" variant="primary" onclick={() => aller('proposition')}><MessageSquareText size={16} aria-hidden="true" />Revenir à la proposition</Button>{/if}
    {:else if validating}
      <Button size="sm" id="writeFilm" variant={aRetoucher ? 'secondary' : 'primary'} disabled={dis || choisi} title={dis ? draft.status : choisi ? 'Envoie ta modification ou ferme les choix.' : undefined} onclick={generate}>
        <ArrowRight size={16} aria-hidden="true" />
        {D.phase === 'import' ? 'Reprendre l’import du scénario' : original ? 'Valider l’histoire et écrire le scénario' : 'Valider l’adaptation et écrire le scénario'}
      </Button>
    {/if}
  </StepHead>

  {#if ecran === 'source'}
    {#if original}<EtapeIdee {chat} />{:else}<EtapeSource {chat} {writingStatus} {modelSize} />{/if}
  {:else if ecran === 'personnages'}
    <Adaptation bind:styleId={draft.d.styleId} bind:ctype={draft.d.ctype} bind:detail={draft.d.styleDetail} conseil={conseil.personnage} busy={occupe} onchange={changer} />
  {:else if ecran === 'ambiance'}
    <ChoixAmbiance value={D.regie?.ambiance} busy={occupe} onchoisir={(ambiance) => saveStyle({ ambiance })} />
  {:else if ecran === 'camera'}
    <ChoixCamera value={D.regie?.camera} busy={occupe} onchoisir={(camera) => saveStyle({ camera })} />
  {:else if ecran === 'duree'}
    <ChoixDuree bind:options={draft.d.options} bind:cible={draft.d.cible} longues={scenesLongues()} moteur={siteName(settings.moteurVideo)} conseil={conseil.duree} court={texteCourt(D)} busy={occupe} onchange={changer} />
  {:else if ecran === 'ton'}
    <ChoixTon bind:options={draft.d.options} libre={tonLibre(D)} conseils={conseil.tons} busy={occupe} onchange={changer} />
  {:else if ecran === 'demande'}
    <EtapeDemande {chat} {writer} {writingStatus} onmodifier={aller} />
  {:else}
    <div class="grid items-start gap-cartes grid-cols-[minmax(0,1fr)_var(--panneau-etroit)]">
      {#if draft.live && !chat}
        <section class="{card} grid gap-2"><h2 class="font-semibold">{original ? 'Écriture de ton histoire' : 'Création de ton adaptation'}</h2><WritingProgress live={draft.live} label={draft.status} onstop={() => draft.abort()} /></section>
      {:else}
        <Proposal {writer} {writingStatus} bind:accroche bind:fin />
      {/if}
      <aside class="sticky top-sous-bandeau {card} grid gap-bloc" aria-labelledby="tChoix">
        <h2 id="tChoix" class="text-lg font-semibold">Ta demande</h2>
        {#if chat}<p class="text-sm text-fg-muted">Un choix modifié compte à la prochaine demande envoyée à {writer}.</p>{/if}
        <Recapitulatif etroit onmodifier={aller} />
      </aside>
    </div>
  {/if}
</div>
{/if}
