<script lang="ts">
import ExternalLink from '@lucide/svelte/icons/external-link';
import {
  ageAu,
  ageTexte,
  chrono,
  etiquetteLangue,
  FILTRES,
  foisTexte,
  type Ligne,
  langueDe,
  lienVideo,
  nombre,
  PERIODES,
  pourcent,
  pourMille,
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
import Adapter from './Adapter.svelte';
import type { ActionsRadar } from './actions';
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
  actions,
}: {
  titre?: string;
  /** Période et vidéos adaptées : sans objet pour les vidéos suivies, toujours montrées. */
  filtres?: boolean;
  lignes: Ligne[];
  actions: ActionsRadar;
} = $props();
const COLONNES: [Tri | null, string][] = [
  [null, 'Vidéo sur TikTok'],
  ['recentes', 'Âge'],
  ['vues', 'Vues'],
  [null, 'Courbe'],
  ['vitesse', 'Vitesse'],
  [null, 'J’aime'],
  ['partage', 'Partages ‰'],
  ['ecart', 'Habitude'],
];
// L'archive de 30 jours dépasse 2 000 vidéos : le tableau s'allonge à la demande.
const PAGE = 200;
let tout = $state(false);
let limite = $state(PAGE);
const triees = $derived(trier(lignes, radar.tri, radar.estSortie));
const parts = $derived(filtres ? repartir(triees, radar.estSortie) : { vives: triees, repliees: [] });
const liste = $derived(tout ? [...parts.vives, ...parts.repliees] : parts.vives);
const montrees = $derived(liste.slice(0, limite));
const restantes = $derived(liste.length - montrees.length);
const f = $derived(radar.filtres);
const filtree = $derived(filtres || !!(f.recherche || f.langue || f.genre));
</script>

<section aria-labelledby="radarClassement" class="grid gap-3">
  <div class={sectionHead}>
    <h2 id="radarClassement" class="mr-auto text-lg font-semibold">{titre}</h2>
    {#if filtres}
    <!-- Les nouvelles se montrent quelle que soit leur date : la période n'aurait aucun effet. -->
    {#if !f.nouvelles}
    <div class={segmentGroup} role="group" aria-label="Publiée depuis">
      {#each PERIODES as [p, nom] (p)}
        <button type="button" class={segment} aria-pressed={f.periode === p} onclick={() => (radar.filtres.periode = p)}>{nom}</button>
      {/each}
    </div>
    {/if}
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
              <th scope="col" class="px-2 py-3 font-semibold whitespace-nowrap first:pl-3 first:text-left" aria-sort={cle && radar.tri === cle ? 'descending' : undefined}>
                {#if cle}<button type="button" class="font-semibold hover:text-fg aria-pressed:text-fg" aria-pressed={radar.tri === cle} onclick={() => (radar.tri = cle)}>{nom}{radar.tri === cle ? ' ▾' : ''}</button>{:else}{nom}{/if}
              </th>
            {/each}
            <th scope="col" class="sticky right-0 bg-card p-3"><span class="sr-only">Action</span></th>
          </tr>
        </thead>
        <tbody>
          {#each montrees as l (l.video)}
            {const partie = $derived(radar.lectures[l.video]?.episode)}
            <tr class="group border-t border-border-subtle hover:bg-card-hover">
              <th scope="row" class="p-3 text-left font-normal">
                <div class="flex max-w-[272px] flex-wrap items-center gap-x-2 gap-y-1">
                  <span class="text-fg-muted" title={etiquetteLangue(radar.profiles[l.auteur])}>{langueDe(radar.profiles[l.auteur])}</span>
                  <button type="button" class="font-semibold text-link hover:underline" title="Voir la fiche" onclick={() => (radar.fiche = l.video)}>@{l.auteur}</button>
                  <a class="text-link" target="_blank" rel="noopener noreferrer" href={lienVideo(l)} aria-label="Voir sur TikTok, @{l.auteur}" title="Voir sur TikTok"><ExternalLink size={14} aria-hidden="true" /></a>
                  <Pepite video={l.video} />
                  <Nouvelle video={l.video} />
                  <Sortie ligne={l} />
                  {#if l.duree}<span class="rounded-full bg-sunk px-2 text-xs font-bold">{chrono(l.duree)}</span>{/if}
                  {#if partie}<span class="text-fg-muted">Partie {partie}</span>{/if}
                </div>
                {#if radar.lectures[l.video]?.resume || l.legende}<p class="mt-0.5 max-w-[272px] truncate text-fg" title={[l.legende, l.accroche && `« ${radar.lectures[l.video]?.accroche || l.accroche} »`].filter(Boolean).join('\n')}>{radar.lectures[l.video]?.resume || l.legende}</p>{/if}
                {#if radar.lectures[l.video]?.avertissements.length}<p class="mt-0.5 text-warning">{radar.lectures[l.video].avertissements.map((a) => `! ${AVERTISSEMENTS[a]}`).join(' · ')}</p>{/if}
              </th>
              <td class="px-2 py-3 whitespace-nowrap">{ageTexte(radar.data ? ageAu(l, radar.data.date) : l.heures)}</td>
              <td class="px-2 py-3 whitespace-nowrap">{vuesTexte(l.vues)}</td>
              <td class="px-2 py-3 whitespace-nowrap"><div class="grid justify-items-center"><Sparkline points={radar.series[l.video] ?? []} largeur={72} /></div></td>
              <td class="px-2 py-3 whitespace-nowrap"><div class="grid justify-items-end gap-1">{#if radar.estSortie.has(l.video)}<span>—</span>{:else}<strong class="text-sm">{vitesseTexte(l)}</strong><TendanceBadge tendance={l.tendance} />{/if}</div></td>
              <td class="px-2 py-3 whitespace-nowrap">{pourcent(l.jaime)}</td>
              <td class="px-2 py-3 whitespace-nowrap">{pourMille(l.partage)}</td>
              <td class="px-2 py-3 whitespace-nowrap">{foisTexte(l.ecart)}</td>
              <td class="sticky right-0 bg-card p-3 group-hover:bg-card-hover">
                <div class="flex items-center justify-end gap-1">
                  <Suivre ligne={l} seule />
                  <Adapter ligne={l} {actions} libelle="Adapter" variant="secondary" />
                </div>
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {:else}
    <div class="flex flex-wrap items-center gap-3">
      <p>{filtres ? 'Aucune vidéo ne correspond à tes filtres.' : filtree ? 'Aucune vidéo suivie ne correspond à tes filtres.' : 'Aucune vidéo suivie depuis 30 jours. Clique sur l’étoile d’une vidéo pour la retrouver ici.'}</p>
      {#if filtree}<Button size="sm" onclick={() => (radar.filtres = { ...FILTRES, periode: 'tout' })}>Effacer les filtres</Button>{/if}
    </div>
  {/if}
  {#if restantes}
    <Button size="sm" align="start" class="justify-self-start" onclick={() => (limite += PAGE)}>Voir plus de vidéos ({nombre(restantes)} {restantes > 1 ? 'restantes' : 'restante'})</Button>
  {:else if parts.repliees.length}
    <Button size="sm" align="start" class="justify-self-start" onclick={() => (tout = !tout)}>
      {tout ? 'Masquer les vidéos à l’arrêt' : `Voir les ${parts.repliees.length} vidéos à l’arrêt ou sans second relevé`}
    </Button>
  {/if}
  <p class={hint}>Vitesse : vues gagnées par heure depuis le relevé précédent. « ≈ » : au-delà d’un million de vues, TikTok arrondit le compteur, la vitesse se calcule alors sur 24 h au plus. L’étiquette compare chaque vidéo aux autres du même relevé : la nuit, tout ralentit. « Mesurée jusqu’au » : le relevé ne suit que les deux dernières vidéos de chaque chaîne, celle-ci garde ses derniers chiffres. Partages ‰ : partages pour 1 000 vues. Habitude : vues comparées à au moins trois autres vidéos de la chaîne au même âge.{Object.keys(radar.lectures).length ? ' Résumés rédigés par ChatGPT d’après les légendes, sans voir les vidéos.' : ''}</p>
</section>
