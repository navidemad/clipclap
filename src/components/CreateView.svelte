<script lang="ts">
import ArrowRight from '@lucide/svelte/icons/arrow-right';
import { onMount, tick } from 'svelte';
import { departDe, type Ecran, ecranDe, enTete, nomsEcrans, parcoursDe, precedent, stadeDe, suivant } from '@/lib/creation';
import { draft } from '@/lib/draft.svelte';
import { reportIssue } from '@/lib/feedback.svelte';
import { createHead, etapeOf, etapes, stepPath } from '@/lib/filmSteps';
import { preparation } from '@/lib/preparation.svelte';
import { conseiller } from '@/lib/recommandation';
import { scenesLongues, settings, storyWriter, writerName, writerSite } from '@/lib/settings.svelte';
import { siteName } from '@/lib/tabs';
import AccountGuide from './AccountGuide.svelte';
import Adaptation from './Adaptation.svelte';
import AskButtons from './create/AskButtons.svelte';
import ChoixStyle from './create/ChoixStyle.svelte';
import DureeTon from './create/DureeTon.svelte';
import EtapeDemande from './create/EtapeDemande.svelte';
import EtapeIdee from './create/EtapeIdee.svelte';
import EtapeSource from './create/EtapeSource.svelte';
import PointDepart from './create/PointDepart.svelte';
import Proposal from './create/Proposal.svelte';
import Recapitulatif from './create/Recapitulatif.svelte';
import Regie from './create/Regie.svelte';
import SuiteEcrans from './create/SuiteEcrans.svelte';
import Preparation from './Preparation.svelte';
import StepHead from './StepHead.svelte';
import { card } from './ui';
import Button from './ui/Button.svelte';
import Notice from './ui/Notice.svelte';
import WritingProgress from './WritingProgress.svelte';

// Écran Créer : une suite d’écrans courts, une décision par écran (src/lib/creation.ts), puis la proposition de l’IA.
// L’écran ouvert vit dans le brouillon : le rouvrir ramène au même endroit.
let { ondone, onimport }: { ondone: () => void; onimport: () => void } = $props();
const D = $derived(draft.d);
const dis = $derived(draft.busy);
const chat = $derived(D.turns.length > 0);
const writer = $derived(writerName(storyWriter()));
const original = $derived(D.idea != null);
const ecran = $derived(ecranDe(D, !!draft.live));
const first = $derived(ecran === 'depart');
/** La préparation des comptes précède le film : ses étapes n’ont pas encore commencé. */
const enPreparation = $derived(first && preparation.requise && !preparation.plusTard && !dis);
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
export async function goToStep(index: number) {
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
  if (ecran === 'source' && document.activeElement === document.body) void placer();
});

// L'avancement s'affiche à côté de l'action qui l'a lancé
const writingStatus = $derived(draft.asr || draft.translating ? '' : draft.status);
const validating = $derived(ecran === 'proposition' && chat && !draft.live?.package && D.phase !== 'concepts');
// Une accroche ou une fin choisie dans la proposition doit partir en modification avant la validation.
let accroche = $state('');
let fin = $state('');
const choisi = $derived(!!(accroche || fin));
const depart = $derived(departDe(D));
const head = $derived(
  ecran === 'proposition'
    ? {
        path: stepPath(volet),
        ...createHead(volet, {
          chat,
          writing: !!draft.live,
          concepts: D.phase === 'concepts',
          resume: D.phase === 'import',
          idea: original,
          writer,
        }),
      }
    : {
        path: stadeDe(ecran) ? `${etapes[etapeOf(1)].name} · ${nomsEcrans[ecran]}` : etapes[0].name,
        ...enTete(ecran, { depart, video: !!draft.videoUrl, writer }),
      },
);
const avant = $derived(precedent(ecran, D));
const apres = $derived(suivant(ecran, D));
// Avant la vidéo, l’action de l’écran est de l’apporter : « Continuer » n’aurait rien à continuer.
const sansSource = $derived(ecran === 'source' && (depart === 'lien' || depart === 'video') && !draft.videoUrl && !draft.canAsk());
const attente = $derived(
  dis
    ? draft.status || 'Attends la fin de l’opération en cours.'
    : ecran === 'source' && !draft.canAsk()
      ? original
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
async function generate() {
  if (await draft.generate()) ondone();
}
const modelSize = window.studio?.transcription ? 'environ 2,55 Go' : 'environ 80 Mo';
</script>

{#if enPreparation}
  <Preparation {onimport} />
{:else if first}
  {#if preparation.requise}
    <Notice tone="warning">
      <p>À préparer avant la fin de ton film : {preparation.reste.join(', ')}.</p>
      {#snippet aside()}<Button size="sm" onclick={() => preparation.reporter(false)}>Terminer la préparation</Button>{/snippet}
    </Notice>
  {/if}
  <section class="grid gap-cartes" aria-labelledby="tHero">
    <div class="grid gap-2">
      <h2 id="tHero" class="text-xl font-semibold">D’où part ton film ?</h2>
      <p class="text-fg-muted">Choisis ce que tu as sous la main. {writer} imagine ensuite les personnages et l’histoire avec toi.</p>
    </div>
    {#if dis}<p role="status" class="font-semibold text-info">{draft.status}</p>{/if}
    <PointDepart busy={occupe} {onimport} onchoisir={(d) => { draft.partirDe(d); void placer(); }}
      onvideo={(file) => { draft.partirDe('video'); void draft.dropVideo(file); }} />
    {#if draft.hasContent()}<Button class="justify-self-start" onclick={() => aller('source')}>Revenir à ma source</Button>{/if}
  </section>
{:else}
<div class="grid gap-cartes">
  <StepHead id="tEcran" path={head.path} title={head.title} sub={head.sub}>
    {#if ecran !== 'proposition'}
      {#if avant}<Button onclick={() => aller(avant)}>Retour</Button>{/if}
      {#if apres && !sansSource}
        <Button variant={chat ? 'secondary' : 'primary'} disabled={!!attente} title={attente} onclick={() => aller(apres)}>Continuer<ArrowRight size={18} aria-hidden="true" /></Button>
      {/if}
      {#if ecran === 'demande'}<AskButtons {chat} {writer} {writingStatus} />{/if}
      {#if chat}<Button variant="primary" onclick={() => aller('proposition')}>Revenir à la proposition</Button>{/if}
    {:else if validating}
      <Button id="writeFilm" variant="primary" disabled={dis || choisi} title={dis ? draft.status : choisi ? 'Envoie ta modification ou ferme les choix.' : undefined} onclick={generate}>
        {D.phase === 'import' ? 'Reprendre l’import du scénario' : original ? 'Valider l’histoire et écrire le scénario' : 'Valider l’adaptation et écrire le scénario'}
        <ArrowRight size={18} aria-hidden="true" />
      </Button>
    {/if}
    {#snippet extra()}
      {#if ecran !== 'proposition'}<SuiteEcrans ecrans={parcoursDe(D)} {ecran} ouverts={draft.canAsk()} onaller={aller} />{/if}
      {#if ecran === 'demande' && !chat && draft.canAsk() && !dis}<AccountGuide writing site={writerSite(storyWriter())} target="askAdaptation" />{/if}
    {/snippet}
  </StepHead>

  {#if ecran === 'source'}
    {#if original}<EtapeIdee {chat} {writer} />{:else}<EtapeSource {chat} {writingStatus} {modelSize} />{/if}
  {:else if ecran === 'personnages'}
    <Adaptation bind:styleId={draft.d.styleId} bind:ctype={draft.d.ctype} conseil={conseil.personnage} busy={occupe} onchange={enregistrer}>
      {#snippet roles()}<Regie />{/snippet}
    </Adaptation>
  {:else if ecran === 'style'}
    <ChoixStyle regie={D.regie} {writer} busy={occupe}
      onchoisir={(choix) => void draft.saveRegie({ roles: D.regie?.roles ?? [], ...choix }).catch(() => reportIssue('Style non enregistré. Vérifie l’espace libre et réessaie.'))} />
  {:else if ecran === 'duree'}
    <DureeTon bind:options={draft.d.options} bind:cible={draft.d.cible} longues={scenesLongues()} moteur={siteName(settings.moteurVideo)} {conseil} busy={occupe} onchange={enregistrer} />
  {:else if ecran === 'demande'}
    <EtapeDemande {chat} {writer} onmodifier={aller} />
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
        <Recapitulatif {writer} etroit onmodifier={aller} />
      </aside>
    </div>
  {/if}
</div>
{/if}
