<script lang="ts">
import CircleStop from '@lucide/svelte/icons/circle-stop';
import RotateCw from '@lucide/svelte/icons/rotate-cw';
import { untrack } from 'svelte';
import { annonceVerification, bilanVerification, resumeVerification } from '@/lib/controles';
import type { Dialogues } from '@/lib/dialogues.svelte';
import { production } from '@/lib/production.svelte';
import type { Reviewed } from '@/lib/quality';
import { storyWriter, writerName } from '@/lib/settings.svelte';
import { elapsed } from '@/lib/text';
import type { Verification } from '@/lib/verification.svelte';
import type { VisualReview } from '@/lib/visual.svelte';
import EtatControle from './EtatControle.svelte';
import PropositionControle from './produce/PropositionControle.svelte';
import { hint, sectionHead } from './ui';
import Button from './ui/Button.svelte';

// « À vérifier » : l’IA contrôle le film toute seule, puis une ligne par problème, une seule ouverte.
let {
  clips,
  verification,
  visual,
  dialogues,
  onscene,
  onouvrir,
  onmoment,
  onretry,
  auto = true,
  scene,
  affichee,
}: {
  clips: Reviewed[];
  verification: Verification;
  visual: VisualReview;
  dialogues: Dialogues;
  onscene: (n: number) => void;
  /** Scène de la ligne qui s’ouvre : le lecteur la montre. */
  onouvrir?: (n: number) => void;
  onmoment?: (n: number, temps: number) => void;
  onretry?: (n: number) => void;
  /** Faux avant le montage : seulement ce qui est déjà signalé, sans rien envoyer. */
  auto?: boolean;
  /** Scène choisie à l’export pour être revue ici. */
  scene?: number;
  /** Scène montrée par le lecteur : à l’arrivée, sa ligne est ouverte. */
  affichee?: number;
} = $props();
const id = $props.id();
const calages = $derived(verification.calages);
const images = $derived(production.jobs.filter((j) => j.kind === 'image' && j.group !== 'char'));
const analyse = $derived(clips.some((c) => c.url && !c.report));
const enCours = $derived(!!verification.etape);
// Une carte garde sa place : les suivantes s’ajoutent en dessous, jamais au-dessus d’un bouton visé.
const rangs = new Map<string, number>();
const propositions = $derived.by(() => {
  const trouvees = verification.propositions(auto);
  for (const { cle } of trouvees) if (!rangs.has(cle)) rangs.set(cle, rangs.size);
  return trouvees.toSorted((a, b) => (rangs.get(a.cle) ?? 0) - (rangs.get(b.cle) ?? 0));
});
// Arrivé de l’export sur une scène précise, le créateur doit voir sa carte. Sinon, celle que montre le lecteur est
// déjà ouverte, ou la première. La lecture qui passe à la scène suivante ne change pas la ligne : on lirait en courant.
const arrivee = untrack(() => scene ?? affichee);
let choisie = $state(untrack(() => propositions.find((p) => scene !== undefined && p.n === scene)?.cle));
// Tout replier est un choix. Une ligne réglée laisse sa place à la suivante.
let repliee = $state(false);
const ouverte = $derived(
  repliee
    ? undefined
    : (propositions.find((p) => p.cle === choisie) ?? propositions.find((p) => arrivee !== undefined && p.n === arrivee) ?? propositions[0])
        ?.cle,
);
function basculer({ cle, n }: (typeof propositions)[number]) {
  repliee = cle === ouverte;
  choisie = cle;
  if (!repliee && n !== undefined) onouvrir?.(n);
}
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

<!-- Colonnes bornées : une ligne longue se coupe au lieu de passer sous les sous-titres, à côté. -->
<section class="grid min-w-0 grid-cols-1 gap-bloc" aria-labelledby={id}>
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
    <ul aria-label="Propositions" class="grid min-w-0 grid-cols-1">
      {#each propositions as proposition (proposition.cle)}
        <PropositionControle {proposition} {calages} {verification} clip={clips.find((c) => proposition.nature === 'video' && c.n === proposition.n)} {onscene} {onretry}
          {onmoment} ouverte={proposition.cle === ouverte} onouvrir={() => basculer(proposition)} />
      {/each}
    </ul>
  {/if}
</section>
