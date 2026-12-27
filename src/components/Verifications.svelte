<script lang="ts">
import ChevronDown from '@lucide/svelte/icons/chevron-down';
import {
  annonceVerification,
  bilanVerification,
  controleSousTitres,
  parUrgence,
  propositionCalage,
  propositionImage,
  propositionsVideos,
  resumeVerification,
  scenesDecalees,
} from '@/lib/controles';
import type { Dialogues } from '@/lib/dialogues.svelte';
import { repliques } from '@/lib/parse';
import { production } from '@/lib/production.svelte';
import type { Reviewed } from '@/lib/quality';
import { estGardee } from '@/lib/relecture';
import { storyWriter, writerName } from '@/lib/settings.svelte';
import { elapsed } from '@/lib/text';
import type { Verification } from '@/lib/verification.svelte';
import type { VisualReview } from '@/lib/visual.svelte';
import CalageFilm from './CalageFilm.svelte';
import EtatControle from './EtatControle.svelte';
import PropositionControle from './produce/PropositionControle.svelte';
import QualityReview from './QualityReview.svelte';
import { hint, sectionHead, voletTitre } from './ui';
import Button from './ui/Button.svelte';
import Notice from './ui/Notice.svelte';

// « À vérifier » : un seul bouton fait passer tous les contrôles à l’IA, puis une liste courte de propositions à accepter ou non.
// Les contrôles détaillés attendent, repliés, dans « Régler moi-même ».
let {
  clips,
  verification,
  visual,
  dialogues,
  onscene,
  onretry,
}: {
  clips: Reviewed[];
  verification: Verification;
  visual: VisualReview;
  dialogues: Dialogues;
  onscene: (n: number) => void;
  onretry?: (n: number) => void;
} = $props();
const id = $props.id();
const PREMIERES = 3;
let toutes = $state(false);
const avis = $derived(production.state.avis);
const parlantes = $derived(production.timeline.filter((s) => repliques(s.vid).length));
const sousTitres = $derived(controleSousTitres(parlantes.map((s) => ({ n: s.n, calage: production.calage(s) }))));
const calables = $derived(parlantes.some((s) => production.ready[`video:${s.n}`] && !s.timing));
const calages = $derived(
  scenesDecalees(
    parlantes.flatMap(({ n }) => {
      if (estGardee(avis, `calage:${n}`, production.urls[`video:${n}`])) return [];
      const temps = production.calagePropose(n);
      return temps ? [{ n, ...temps }] : [];
    }),
  ),
);
const images = $derived(production.jobs.filter((j) => j.kind === 'image' && j.group !== 'char'));
const propositions = $derived(
  parUrgence(
    [
      ...propositionsVideos(clips),
      ...images.map((j) => propositionImage(j, production.avisDe(j))),
      production.pkg ? propositionCalage(calages) : undefined,
    ].filter((p) => !!p),
  ),
);
const visibles = $derived(toutes ? propositions : propositions.slice(0, PREMIERES));
const reste = $derived(verification.reste);
const enCours = $derived(!!verification.etape);
const bilan = $derived(bilanVerification(propositions.length, enCours || clips.some((c) => c.url && !c.report), reste));
const bons = $derived(resumeVerification(clips, images.filter((j) => production.avisDe(j)?.verdict === 'garder').length));
const aFaire = $derived(reste.videos + reste.images + reste.dialogues > 0);
const reprise = $derived(verification.arretee || verification.erreurs.length > 0);
const avancement = $derived.by(() => {
  if (verification.etape === 'dialogues') return `Dialogues, sur ton ordinateur · ${dialogues.progress}`;
  const relues = production.relectureImages;
  if (verification.etape === 'images') return `Images${relues ? ` · ${relues.fait} sur ${relues.total}` : ''}`;
  const { length } = clips.filter((c) => c.url);
  return `Vidéos · scène ${visual.current ?? '…'} · ${length - reste.videos} sur ${length}`;
});
let now = $state(Date.now());
$effect(() => {
  if (!enCours) return;
  now = Date.now();
  const timer = setInterval(() => (now = Date.now()), 1000);
  return () => clearInterval(timer);
});
</script>

<section class="grid min-w-0 gap-bloc" aria-labelledby={id}>
  <div class={sectionHead}>
    <h2 {id} class="grow text-lg font-semibold">À vérifier</h2>
    {#if bilan}<EtatControle controle={bilan} />{/if}
  </div>
  {#if enCours}
    <Notice tone="info" title="L’IA vérifie ton film">
      <p>{avancement}</p>
      {#snippet aside()}<Button size="sm" onclick={() => verification.arreter()}>Arrêter</Button>{/snippet}
      {#snippet extra()}<p class="text-xs tabular-nums">{elapsed(verification.depuis, now)}</p>{/snippet}
    </Notice>
  {:else}
    {#if verification.erreurs.length}
      <Notice tone="warning" title="Vérification incomplète">
        {#each verification.erreurs as erreur (erreur)}<p>{erreur}</p>{/each}
        <p>Ce qui est déjà vérifié est gardé. Reprends, ou vérifie toi-même plus bas.</p>
      </Notice>
    {/if}
    {#if aFaire}
      <div class="grid justify-items-start gap-2">
        <Button aria-describedby="{id}-ia" disabled={production.running} title={production.running ? 'Attends la fin de la production.' : undefined}
          onclick={() => verification.lancer()}>{reprise ? 'Reprendre la vérification' : 'Demander à l’IA de vérifier'}</Button>
        <p id="{id}-ia" class={hint}>{annonceVerification(reste, writerName(storyWriter()))} Rien ne change sans ton accord.</p>
      </div>
    {/if}
  {/if}
  {#if bons}<EtatControle controle={{ ton: 'ok', texte: bons }} />{/if}
  {#if propositions.length}
    <ul aria-label="Propositions" class="grid">
      {#each visibles as proposition (proposition.cle)}
        <PropositionControle {proposition} {calages} {verification} clip={clips.find((c) => proposition.nature === 'video' && c.n === proposition.n)} {onscene} {onretry} />
      {/each}
    </ul>
    {#if propositions.length > PREMIERES}
      <Button size="sm" variant="ghost" class="justify-self-start" aria-expanded={toutes} onclick={() => (toutes = !toutes)}>
        {toutes ? 'Voir moins' : propositions.length === PREMIERES + 1 ? 'Voir l’autre proposition' : `Voir les ${propositions.length - PREMIERES} autres`}</Button>
    {/if}
  {/if}
  <details class="group rounded-md bg-surface p-3">
    <summary class={voletTitre}>
      <span class="grow font-semibold">Régler moi-même</span>
      <span class="text-xs text-fg-muted">Dialogues, vidéos, raccords, sous-titres</span>
      <ChevronDown size={16} aria-hidden="true" class="text-fg-muted move group-open:rotate-180" />
    </summary>
    <div class="mt-2 grid">
      <QualityReview {clips} {visual} {dialogues} {onscene} {onretry} />
      <CalageFilm pending={calables} controle={sousTitres} />
      {#if parlantes.length}
        <p class="{hint} pt-2">Pour le calage et la vérification des dialogues, ClipClap écoute le français sur ton ordinateur. La première écoute télécharge le modèle.</p>
      {/if}
    </div>
  </details>
</section>
