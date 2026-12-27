<script lang="ts">
import { etiquetteLangue, type Ligne, langueDe, vuesEn } from '@/lib/radar';
import { radar } from '@/lib/radarEtat.svelte';
import type { Concept } from '@/lib/radarLecture';
import { card, hint, sectionHead } from '../ui';
import Button from '../ui/Button.svelte';
import Accroche from './Accroche.svelte';
import Adapter from './Adapter.svelte';
import Avertissements from './Avertissements.svelte';
import type { ActionsRadar } from './actions';
import Origine from './Origine.svelte';
import Sortie from './Sortie.svelte';

// Une idée racontée par des chaînes de langues différentes : la version étrangère à refaire d'abord, les autres en dessous.
let { liste, actions }: { liste: Concept[]; actions: ActionsRadar } = $props();
// Ce que vaut « aucune version française » : le nombre de vidéos françaises que ChatGPT a vraiment lues.
// Une vidéo sans aucun texte ne se lira jamais : la compter réclamerait une lecture impossible.
const francaises = $derived(
  radar.toutes.filter((l) => langueDe(radar.profiles[l.auteur]) === 'FR' && (l.legende?.trim() || l.accroche?.trim())),
);
const lues = $derived(francaises.filter((l) => radar.lectures[l.video]).length);
const langue = (l: Ligne) => etiquetteLangue(radar.profiles[l.auteur]);
const partie = (l: Ligne) => {
  const n = radar.lectures[l.video]?.episode;
  return n ? ` · partie ${n}` : '';
};
</script>

<section aria-labelledby="radarConcepts" class="grid gap-bloc">
  <div class={sectionHead}>
    <h2 id="radarConcepts" class="text-lg font-semibold">Dans plusieurs langues</h2>
    <p class={hint}>Même idée racontée par des chaînes de langues différentes, d’après les légendes lues par ChatGPT. Un signal à vérifier, pas une promesse de succès en France.</p>
  </div>
  {#if liste.length}
    <p class="{hint} tabular-nums">Vidéos françaises lues : {lues} sur {francaises.length} depuis 30 jours.{lues < francaises.length ? ' Lis les autres légendes pour savoir quelles idées manquent vraiment en français.' : ''}</p>
    <div class="grid grid-cols-2 gap-cartes">
      {#each liste as c (c.cle)}
        {const l = $derived(c.versions.find((v) => actions.projets.has(v.video)) ?? c.vedette)}
        {const lecture = $derived(radar.lectures[l.video])}
        <article class="{card} grid content-start gap-bloc">
          <div class="grid gap-1">
            <h3 class="font-semibold [overflow-wrap:anywhere]">{c.nom}</h3>
            <p class="{hint} tabular-nums">
              Vu en {c.langues.join(', ')} · {c.auteurs} {c.auteurs > 1 ? 'chaînes' : 'chaîne'} · {c.versions.length} vidéos{c.langues.includes('FR') ? '' : ' · aucune version française repérée'}
            </p>
          </div>
          <div class="grid gap-2 rounded-card bg-sunk p-3">
            <Origine ligne={l} />
            <p class="text-sm font-semibold tabular-nums">{vuesEn(l)}</p>
            <Sortie ligne={l} />
            {#if lecture?.resume}<p class="text-sm [overflow-wrap:anywhere]" title={l.legende}>{lecture.resume}</p>{/if}
            <Accroche ligne={l} />
            {#if lecture}<Avertissements liste={lecture.avertissements} />{/if}
            <div class="mt-1 flex flex-wrap items-center gap-2">
              <Adapter ligne={l} {actions} libelle="Adapter la version {langueDe(radar.profiles[l.auteur])}" />
              <Button size="sm" variant="ghost" onclick={() => (radar.fiche = l.video)}>Fiche</Button>
            </div>
          </div>
          {#if c.versions.length > 1}
            <ul class="grid gap-1 text-xs tabular-nums" aria-label="Autres versions de « {c.nom} »">
              {#each c.versions.filter((v) => v !== l).slice(0, 5) as v (v.video)}
                <li class="flex flex-wrap items-center gap-2">
                  <span class="text-fg-muted">{langue(v)}</span>
                  <button type="button" class="font-semibold text-link hover:underline" onclick={() => (radar.fiche = v.video)}>@{v.auteur}</button>
                  <span class="text-fg-muted">{vuesEn(v)}{partie(v)}</span>
                </li>
              {/each}
            </ul>
            {#if c.versions.length > 6}<p class={hint}>Et {c.versions.length - 6} autres versions.</p>{/if}
          {/if}
        </article>
      {/each}
    </div>
  {:else}
    <p class={hint}>
      {Object.keys(radar.lectures).length
        ? 'Aucune idée n’apparaît encore dans deux langues parmi les légendes lues depuis 30 jours.'
        : 'Lis les légendes avec ChatGPT pour repérer les idées racontées dans plusieurs langues.'}
    </p>
  {/if}
</section>
