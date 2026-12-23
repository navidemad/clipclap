<script lang="ts">
import ExternalLink from '@lucide/svelte/icons/external-link';
import {
  ageTexte,
  etiquetteLangue,
  type Ligne,
  langueDe,
  lienVideo,
  PERIODES,
  pourcent,
  repartir,
  type Tri,
  trier,
  vitesseTexte,
  vuesTexte,
} from '@/lib/radar';
import { radar } from '@/lib/radarEtat.svelte';
import { AVERTISSEMENTS } from '@/lib/radarLecture';
import { hint, sectionHead, segment, segmentGroup } from '../ui';
import Button from '../ui/Button.svelte';
import Switch from '../ui/Switch.svelte';
import Nouvelle from './Nouvelle.svelte';
import Pepite from './Pepite.svelte';
import Sortie from './Sortie.svelte';
import Sparkline from './Sparkline.svelte';
import Suivre from './Suivre.svelte';
import TendanceBadge from './TendanceBadge.svelte';

// Le classement complet : ce qui bouge en premier, le reste replié pour ne pas noyer les choix.
let {
  titre = 'Classement',
  filtres = true,
  lignes,
  adaptees,
  occupe,
  onadapter,
  onouvrir,
}: {
  titre?: string;
  /** Période et vidéos adaptées : sans objet pour les vidéos suivies, toujours montrées. */
  filtres?: boolean;
  lignes: Ligne[];
  adaptees: ReadonlyMap<string, string>;
  occupe: boolean;
  onadapter: (url: string) => void;
  onouvrir: (key: string) => void;
} = $props();
const COLONNES: [Tri | null, string][] = [
  [null, 'Vidéo sur TikTok'],
  ['recentes', 'Âge'],
  ['vues', 'Vues'],
  [null, 'Courbe'],
  ['vitesse', 'Vitesse'],
  [null, 'J’aime'],
  ['partage', 'Partages'],
  ['ecart', 'vs chaîne'],
];
let tout = $state(false);
const parts = $derived(filtres ? repartir(trier(lignes, radar.tri)) : { vives: trier(lignes, radar.tri), repliees: [] });
const montrees = $derived(tout ? [...parts.vives, ...parts.repliees] : parts.vives);
const f = $derived(radar.filtres);
</script>

<section aria-labelledby="radarClassement" class="grid gap-3">
  <div class={sectionHead}>
    <h2 id="radarClassement" class="mr-auto text-lg font-semibold">{titre}</h2>
    {#if filtres}
    <div class={segmentGroup} role="group" aria-label="Publiée depuis">
      {#each PERIODES as [p, nom] (p)}
        <button type="button" class={segment} aria-pressed={f.periode === p} onclick={() => (radar.filtres.periode = p)}>{nom}</button>
      {/each}
    </div>
    {#if radar.visite !== null}<Switch label="Seulement les nouvelles" bind:checked={radar.filtres.nouvelles} />{/if}
    <Switch label="Masquer les déjà adaptées" bind:checked={radar.filtres.masquerAdaptees} />
    {/if}
  </div>
  {#if montrees.length}
    <!-- svelte-ignore a11y_no_noninteractive_tabindex (défilement clavier du tableau) -->
    <div class="overflow-x-auto rounded-card border border-border-subtle bg-card" tabindex="0" role="region" aria-label="Classement des vidéos">
      <table class="w-full text-right text-xs tabular-nums">
        <thead class="text-fg-muted">
          <tr>
            {#each COLONNES as [cle, nom] (nom)}
              <th scope="col" class="p-3 font-semibold first:text-left" aria-sort={cle && radar.tri === cle ? 'descending' : undefined}>
                {#if cle}<button type="button" class="font-semibold hover:text-fg aria-pressed:text-fg" aria-pressed={radar.tri === cle} onclick={() => (radar.tri = cle)}>{nom}{radar.tri === cle ? ' ▾' : ''}</button>{:else}{nom}{/if}
              </th>
            {/each}
            <th scope="col" class="p-3"><span class="sr-only">Action</span></th>
          </tr>
        </thead>
        <tbody>
          {#each montrees as l (l.video)}
            {@const projet = adaptees.get(l.video)}
            <tr class="border-t border-border-subtle hover:bg-card-hover">
              <th scope="row" class="p-3 text-left font-normal">
                <div class="flex max-w-[320px] flex-wrap items-center gap-x-2 gap-y-1">
                  <span class="text-fg-muted" title={etiquetteLangue(radar.profiles[l.auteur])}>{langueDe(radar.profiles[l.auteur])}</span>
                  <button type="button" class="font-semibold text-link hover:underline" onclick={() => (radar.fiche = l.video)}>@{l.auteur}</button>
                  <a class="text-link" target="_blank" rel="noopener noreferrer" href={lienVideo(l)} aria-label="Voir sur TikTok" title="Voir sur TikTok"><ExternalLink size={14} aria-hidden="true" /></a>
                  <Pepite video={l.video} />
                  <Nouvelle video={l.video} />
                  <Sortie ligne={l} />
                  {#if l.duree}<span class="rounded-full bg-sunk px-2 text-xs font-bold">{Math.floor(l.duree / 60)}:{String(l.duree % 60).padStart(2, '0')}</span>{/if}
                </div>
                {#if radar.lectures[l.video]?.resume || l.legende}<p class="mt-0.5 max-w-[320px] truncate text-fg" title={[l.legende, l.accroche && `« ${radar.lectures[l.video]?.accroche || l.accroche} »`].filter(Boolean).join('\n')}>{radar.lectures[l.video]?.resume || l.legende}</p>{/if}
                {#if radar.lectures[l.video]?.avertissements.length}<p class="mt-0.5 text-warning">{radar.lectures[l.video].avertissements.map((a) => `! ${AVERTISSEMENTS[a]}`).join(' · ')}</p>{/if}
                {#if l.raisons.length}<p class="{hint} mt-0.5">{l.raisons.join(' · ')}</p>{/if}
              </th>
              <td class="p-3">{ageTexte(l.heures)}</td>
              <td class="p-3">{vuesTexte(l.vues)}</td>
              <td class="p-3"><div class="grid justify-items-center"><Sparkline points={radar.series[l.video] ?? []} /></div></td>
              <td class="p-3"><div class="grid justify-items-end gap-1"><strong class="text-sm">{vitesseTexte(l)}</strong><TendanceBadge tendance={l.tendance} /></div></td>
              <td class="p-3">{pourcent(l.jaime, '%')}</td>
              <td class="p-3">{pourcent(l.partage, '‰')}</td>
              <td class="p-3">{l.ecart === null ? '—' : `×${l.ecart.toLocaleString('fr-FR', { maximumFractionDigits: l.ecart < 10 ? 1 : 0 })}`}</td>
              <td class="p-3">
                <div class="flex items-center justify-end gap-1">
                <Suivre video={l.video} />
                {#if projet}
                  <Button size="sm" variant="ghost" onclick={() => onouvrir(projet)}>✓ Ouvrir le projet</Button>
                {:else}
                  <Button size="sm" disabled={occupe} title={occupe ? 'Attends la fin de l’opération en cours.' : undefined} onclick={() => onadapter(lienVideo(l))}>Adapter</Button>
                {/if}
                </div>
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {:else}
    <p>{filtres ? (radar.filtres.nouvelles ? 'Aucune nouvelle vidéo ne correspond. Désactive « Seulement les nouvelles » ou change de langue.' : 'Aucune vidéo ne correspond. Élargis la période, change de langue ou efface la recherche.') : 'Aucune vidéo suivie depuis 30 jours. Utilise « Suivre » sur une vidéo pour la retrouver ici.'}</p>
  {/if}
  {#if parts.repliees.length}
    <Button size="sm" align="start" class="justify-self-start" onclick={() => (tout = !tout)}>
      {tout ? 'Masquer les vidéos à l’arrêt' : `Voir les ${parts.repliees.length} vidéos à l’arrêt ou sans second relevé`}
    </Button>
  {/if}
  <p class={hint}>Vitesse : vues gagnées entre les deux derniers relevés, par heure. Courbe et tendance profitent des relevés gardés sur cet ordinateur pendant 30 jours. « ≈ » : au-delà d’un million de vues, TikTok arrondit le compteur, la vitesse n’est qu’un ordre de grandeur. vs chaîne : vues divisées par la médiane d’au moins trois autres vidéos de la chaîne au même âge.</p>
</section>
