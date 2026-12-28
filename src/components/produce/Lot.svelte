<script module lang="ts">
import { type Essai as Choix, essais, essaisHiggsfield } from '@/lib/essais';
import { type Job, production } from '@/lib/production.svelte';
import { estHiggsfield } from '@/lib/tabs';

/** Vidéos à essayer avant le lot. `pilot` : la scène qui dit le mieux si les voix conviennent. */
export function essaisProposes(pilot?: Job) {
  if (!production.pkg || production.running) return [];
  const choix = estHiggsfield(production.prochainMoteur)
    ? essaisHiggsfield(production.pkg, production.ready, production.state.stale ?? {}, production.promptsManquants)
    : essais(production.pkg.scenes, production.ready, pilot?.n);
  return choix.flatMap((essai: Choix) => {
    const job = production.producer(`video:${essai.n}`);
    return job ? [{ essai, job }] : [];
  });
}
</script>

<script lang="ts">
import ChevronDown from '@lucide/svelte/icons/chevron-down';
import Eye from '@lucide/svelte/icons/eye';
import Play from '@lucide/svelte/icons/play';
import { settings } from '@/lib/settings.svelte';
import { durationLabel } from '@/lib/text';
import { voletTitre } from '../ui';
import Button from '../ui/Button.svelte';
import Essai from './Essai.svelte';
import ProductionCounts from './ProductionCounts.svelte';

let {
  pilot,
  proposer,
  premier = false,
  onview,
  onshow,
  onselect,
  counts,
}: {
  /** La scène qui dit le mieux si les voix conviennent. Son essai reste proposé tant que d’autres prompts manquent. */
  pilot?: Job;
  proposer: boolean;
  /** Première dépense du film : l’essai conseillé s’affiche en grand et porte l’action principale. */
  premier?: boolean;
  onview: (url: string, video: boolean) => void;
  onshow: (j: Job) => void;
  onselect: (n: number) => void;
  counts: boolean;
} = $props();
const essaiVoix = $derived(production.running ? undefined : pilot);
const clip = $derived(essaiVoix && production.urls[essaiVoix.out]);
const tests = $derived(proposer ? essaisProposes(essaiVoix) : []);
const conseil = $derived(premier ? tests[0] : undefined);
const autres = $derived(conseil ? tests.slice(1) : tests);
let ouvert = $state(false);
// Le prix ne dépend que de la durée. Il se demande à l’ouverture des essais, sans rien commander.
let prix = $state.raw<Record<number, number>>({});
const moteur = $derived(production.prochainMoteur);
const definition = $derived(settings.definitionWan);
const durees = $derived([...new Set(tests.map(({ essai }) => essai.duree))].join(' '));
$effect(() => {
  const service = window.studio?.higgsfield;
  if (!(ouvert || premier) || !durees || !service || !estHiggsfield(moteur)) return;
  const pour = moteur;
  let actif = true;
  prix = {};
  // Sans réponse, la carte reste juste : « payant », puis le prix dans la confirmation.
  for (const duree of durees.split(' ').map(Number))
    service
      .estimer(duree, pour, definition)
      .then((p) => {
        if (actif && 'usd' in p) prix = { ...prix, [duree]: p.usd };
      })
      .catch(() => {});
  return () => {
    actif = false;
  };
});
</script>

{#if conseil}
  <section aria-label="Essai conseillé" class="grid gap-2 text-sm">
    <p><b>Commence par une seule vidéo.</b> Tu la regardes, puis tu décides pour les autres. Elle est gardée dans le film : tu ne la paieras pas deux fois.</p>
    <ul class="grid grid-cols-3 gap-bloc">
      {#key conseil.job}<Essai {...conseil} principal prix={prix[conseil.essai.duree]} {onselect} />{/key}
    </ul>
  </section>
{/if}
{#if autres.length}
  <details class="group rounded-control bg-input p-3 text-sm" bind:open={ouvert}>
    <summary class={voletTitre}>
      <span class="font-semibold">{conseil ? 'Essayer une autre scène' : 'Essayer une seule scène d’abord'}</span>
      <span class="grow text-fg-muted">{#if !conseil}Conseillé : la scène {autres[0].essai.n}, {durationLabel(autres[0].essai.duree)}{/if}</span>
      <ChevronDown size={16} aria-hidden="true" class="text-fg-muted move group-open:rotate-180" />
    </summary>
    {#if !conseil}<p class="mt-2">Tu paies une seule vidéo, tu la regardes, puis tu décides pour les autres. Elle est gardée dans le film : tu ne la paieras pas deux fois.</p>{/if}
    <ul class="mt-3 grid grid-cols-3 gap-bloc" aria-label="Scènes à essayer">
      {#each autres as { essai, job } (essai.n)}
        {#key job}<Essai {essai} {job} prix={prix[essai.duree]} {onselect} />{/key}
      {/each}
    </ul>
  </details>
{/if}

{#if essaiVoix && clip}
  <div class="flex flex-wrap items-center gap-3">
    <Button onclick={() => clip && onview(clip, true)}><Play size={16} aria-hidden="true" />Écouter la scène {essaiVoix.n}</Button>
    <Button variant="ghost" onclick={() => essaiVoix && onshow(essaiVoix)}><Eye size={16} aria-hidden="true" />Voir la scène pour la refaire</Button>
    <span class="text-sm text-fg-muted">La suite gardera cette vidéo.</span>
  </div>
{/if}

{#if counts}<ProductionCounts />{/if}
