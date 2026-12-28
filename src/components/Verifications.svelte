<script lang="ts">
import CircleStop from '@lucide/svelte/icons/circle-stop';
import RotateCw from '@lucide/svelte/icons/rotate-cw';
import { untrack } from 'svelte';
import {
  annonceVerification,
  bilanVerification,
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
import EtatControle from './EtatControle.svelte';
import PropositionControle from './produce/PropositionControle.svelte';
import { hint, sectionHead } from './ui';
import Button from './ui/Button.svelte';

// « À vérifier » : l’IA contrôle le film toute seule, puis une liste courte de propositions à accepter ou non.
let {
  clips,
  verification,
  visual,
  dialogues,
  onscene,
  onretry,
  auto = true,
}: {
  clips: Reviewed[];
  verification: Verification;
  visual: VisualReview;
  dialogues: Dialogues;
  onscene: (n: number) => void;
  onretry?: (n: number) => void;
  /** Faux avant le montage : seulement ce qui est déjà signalé, sans rien envoyer. */
  auto?: boolean;
} = $props();
const id = $props.id();
const PREMIERES = 3;
let toutes = $state(false);
const avis = $derived(production.state.avis);
const parlantes = $derived(production.timeline.filter((s) => repliques(s.vid).length));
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
// L’analyse locale répond avant l’IA : une vidéo encore à contrôler attend, pour ne pas montrer une proposition qui changerait.
const analyse = $derived(clips.some((c) => c.url && !c.report));
const pretes = $derived.by(() => {
  if (!auto) return clips;
  if (analyse || verification.attendue) return [];
  const attendues = new Set(verification.attendues);
  return clips.filter((c) => !c.url || !attendues.has(c.url));
});
const enCours = $derived(!!verification.etape);
// Une vidéo gênante passe avant une image, contrôlée plus tôt : les images attendent la fin, sinon elles occuperaient les trois premières places.
// Une carte garde ensuite sa place : les suivantes s’ajoutent en dessous, jamais au-dessus d’un bouton visé.
const rangs = new Map<string, number>();
const propositions = $derived.by(() => {
  const trouvees = parUrgence(
    [
      ...propositionsVideos(pretes),
      ...(auto && (enCours || analyse || verification.attendue) ? [] : images.map((j) => propositionImage(j, production.avisDe(j)))),
      production.pkg && verification.etape !== 'dialogues' ? propositionCalage(calages) : undefined,
    ].filter((p) => !!p),
  );
  for (const { cle } of trouvees) if (!rangs.has(cle)) rangs.set(cle, rangs.size);
  return trouvees.toSorted((a, b) => (rangs.get(a.cle) ?? 0) - (rangs.get(b.cle) ?? 0));
});
const visibles = $derived(toutes ? propositions : propositions.slice(0, PREMIERES));
const reste = $derived(verification.reste);
const soucis = $derived(auto && !enCours ? (verification.erreurs.length ? verification.erreurs : verification.comptes) : []);
const aFaire = $derived(reste.videos + reste.images + reste.dialogues > 0);
// Tout a été tenté et il manque encore un résultat : seul un clic redemande.
const reprise = $derived(
  auto && aFaire && !enCours && !analyse && verification.libre && !verification.attendue
    ? verification.arretee
      ? 'Reprendre la vérification'
      : 'Réessayer'
    : '',
);
const bilan = $derived.by(() => {
  if (!auto || !reprise) return bilanVerification(propositions.length, auto && (enCours || analyse || verification.attendue), reste);
  return { ton: 'attention' as const, texte: verification.arretee ? 'Vérification arrêtée' : 'Vérification incomplète' };
});
const bons = $derived(resumeVerification(clips, images.filter((j) => production.avisDe(j)?.verdict === 'garder').length));
const avancement = $derived.by(() => {
  if (verification.etape === 'dialogues') return `Dialogues · ${dialogues.progress}`;
  const relues = production.relectureImages;
  if (verification.etape === 'images') return `Images${relues ? ` · ${relues.fait} sur ${relues.total}` : ''}`;
  const { length } = clips.filter((c) => c.url);
  return `Vidéos · scène ${visual.current ?? '…'} · ${length - reste.videos} sur ${length}`;
});
$effect(() => {
  if (auto && verification.attendue) untrack(() => void verification.lancer(true));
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
  <div class="grid gap-2">
    <div class={sectionHead}>
      <h2 {id} class="grow text-lg font-semibold">À vérifier</h2>
      {#if bilan}<EtatControle controle={bilan} />{/if}
      {#if enCours && auto}<Button size="sm" onclick={() => verification.arreter()}><CircleStop size={16} aria-hidden="true" />Arrêter</Button>
      {:else if reprise}<Button size="sm" onclick={() => verification.lancer()}><RotateCw size={16} aria-hidden="true" />{reprise}</Button>{/if}
    </div>
    <!-- Hauteur gardée : la fin de la vérification ne fait pas bouger les propositions. -->
    {#if auto}
      <div class="grid min-h-10 content-start gap-1 text-sm">
        {#if enCours}
          <p class="tabular-nums">{avancement} · {elapsed(verification.depuis, now)}</p>
          <p class={hint}>{annonceVerification(reste, writerName(storyWriter()))}</p>
        {:else}
          {#each soucis as souci (souci)}<p role="alert" class="text-warning">! {souci}</p>{/each}
          {#if bons}<p class={hint}>{bons}</p>{/if}
        {/if}
      </div>
    {/if}
  </div>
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
</section>
