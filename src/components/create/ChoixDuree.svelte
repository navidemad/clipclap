<script lang="ts">
import { untrack } from 'svelte';
import type { Direction } from '@/lib/adaptation';
import type { texteCourt } from '@/lib/creation';
import { decoupage } from '@/lib/decoupage';
import { DUREE_MIN, formatChoisi, formats, insecable } from '@/lib/durees';
import { prixEnviron } from '@/lib/estimation';
import type { Conseil } from '@/lib/recommandation';
import { settings } from '@/lib/settings.svelte';
import { sceneCount } from '@/lib/text';
import { field, label } from '../ui';
import TexteCourt from './TexteCourt.svelte';
import Vignette from './Vignette.svelte';

// La durée, avec les scènes qu’elle donne pour le moteur vidéo choisi et la minute à dépasser.
let {
  options = $bindable<Direction[]>([]),
  cible = $bindable<number | undefined>(),
  longues = false,
  moteur = 'Grok Build',
  conseil,
  court,
  busy,
  onchange,
}: {
  options?: Direction[];
  cible?: number;
  longues?: boolean;
  moteur?: string;
  conseil?: Conseil['duree'];
  /** Texte de départ bien plus court que la durée choisie. */
  court?: ReturnType<typeof texteCourt>;
  busy?: string;
  onchange?: () => void;
} = $props();
const conseillee = $derived(conseil ?? { format: 'auto' as const, pourquoi: 'Assez long pour TikTok, sans étirer l’histoire.' });
// Une durée d’avant le minimum reste proposée tant que l’écran est ouvert : un clic à côté se rattrape.
const avant = untrack(() => ({ options: [...options], cible }));
const liste = $derived(formats(longues, typeof conseillee.format === 'number' ? conseillee.format : undefined, avant));
const choisi = $derived(formatChoisi(liste, options, cible));
const duree = (scenes: number[]) => scenes.reduce((a, b) => a + b, 0);
const plusLong = $derived(Math.max(...liste.map((f) => duree(f.scenes))));
const estConseille = (f: (typeof liste)[number]) => f.id === (typeof conseillee.format === 'number' ? 'conseil' : conseillee.format);
const sansDuree = () => options.filter((id) => id !== 'courte' && id !== 'longue');

function prendre(f: (typeof liste)[number]) {
  saisie = undefined;
  cible = f.cible;
  options = f.option ? [...sansDuree(), f.option] : sansDuree();
  onchange?.();
}
let saisie = $state(untrack(() => (choisi === 'mesure' ? cible : undefined)));
const mesure = $derived(saisie && saisie >= DUREE_MIN ? decoupage(saisie, longues) : undefined);
function mesurer() {
  if (!mesure) return;
  cible = mesure.total;
  options = sansDuree();
  onchange?.();
}
</script>

{#snippet frise(scenes: number[])}
  <!-- Chaque trait est une scène, à l’échelle de la durée. Le repère marque la minute à dépasser. -->
  {const echelle = $derived(Math.max(plusLong, duree(scenes)))}
  <span class="grid h-40 content-center bg-sunk px-4" aria-hidden="true">
    <span class="relative grid gap-1 pt-6">
      <span class="flex h-12 gap-1">
        {#each scenes as s, i (i)}<span class="h-full min-w-0 rounded-xs {s === 6 ? 'bg-link' : s === 10 ? 'bg-accent' : 'bg-spark'}" style:width="{(s / echelle) * 100}%"></span>{/each}
      </span>
      <span class="absolute inset-y-0 border-l-2 border-dashed border-fg pl-1 text-xs" style:left="{(60 / echelle) * 100}%">1 min</span>
    </span>
  </span>
{/snippet}

{#snippet prix(scenes: number[])}
  {const environ = $derived(prixEnviron(duree(scenes)))}
  {#if environ}<span class="block text-sm font-semibold">{environ.replace('environ', 'Environ')}</span>{/if}
{/snippet}

<div class="grid gap-bloc">
  <div class="grid {liste.length > 3 ? 'grid-cols-5' : 'grid-cols-4'} gap-bloc" role="group" aria-label="Durée du film">
    {#each liste as f (f.id)}
      <Vignette titre={f.titre} detail={f.detail} choisi={choisi === f.id} conseil={estConseille(f) ? conseillee.pourquoi : undefined} {busy} onclick={() => prendre(f)}>
        {#snippet visuel()}{@render frise(f.scenes)}{/snippet}
        {#snippet extra()}<span class="text-sm">{f.id === 'longue' || f.id === 'auto' ? 'Environ ' : ''}{sceneCount(f.scenes.length)} · {insecable(f.repartition)}</span>{@render prix(f.scenes)}{/snippet}
      </Vignette>
    {/each}
    <div class="overflow-hidden rounded-card border bg-raised {choisi === 'mesure' ? 'border-spark ring-2 ring-spark' : 'border-border-strong'}">
      {@render frise(mesure?.scenes ?? [])}
      <div class="grid gap-2 p-3">
        <label class={label}>Sur mesure, en secondes
          <input class={field} type="number" min={DUREE_MIN} max="600" step="1" placeholder="{DUREE_MIN} à 600" disabled={!!busy} title={busy} bind:value={saisie} oninput={mesurer} />
        </label>
        <div aria-live="polite" class="text-sm">
          {#if mesure}<p>{sceneCount(mesure.scenes.length)} · {insecable(mesure.repartition)}</p>{@render prix(mesure.scenes)}
          {:else if saisie}<p class="text-warning">Indique un nombre entier de {DUREE_MIN} à 600 secondes.</p>{/if}
        </div>
      </div>
    </div>
  </div>
  <div class="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-fg-muted">
    {#each [['bg-link', 'Scène de 6 s'], ['bg-accent', '10 s'], ['bg-spark', '15 s']] as [couleur, nom] (nom)}<span class="flex items-center gap-1"><span class="size-3 rounded-xs {couleur}" aria-hidden="true"></span>{nom}</span>{/each}
    <p>{longues ? `Avec ${moteur}, une scène peut enchaîner plusieurs plans : moins de vidéos, plus longues.` : `Avec ${moteur}, chaque scène est une vidéo.`}</p>
    <p>{prixEnviron(1) ? `Prix en ${settings.moteurVideo === 'seedance' ? 'crédits Dreamina' : 'dollars'} pour une seule prise par scène. Le montant exact s’affiche avant chaque paiement.` : 'Compris dans ton abonnement.'}</p>
  </div>
  {#if court}<TexteCourt ecart={court} />{/if}
</div>
