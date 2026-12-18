<script lang="ts">
import { ageTexte, type Ligne, lienVideo, vuesTexte } from '@/lib/radar';
import { radar } from '@/lib/radarEtat.svelte';
import { type Concept, episode } from '@/lib/radarLecture';
import { card, hint, sectionHead } from '../ui';
import Button from '../ui/Button.svelte';
import Accroche from './Accroche.svelte';
import Avertissements from './Avertissements.svelte';

// Une idée racontée par des chaînes de langues différentes : la version la plus vue d'abord, les autres en dessous.
let {
  liste,
  adaptees,
  occupe,
  onadapter,
  onouvrir,
}: {
  liste: Concept[];
  adaptees: ReadonlyMap<string, string>;
  occupe: boolean;
  onadapter: (url: string) => void;
  onouvrir: (key: string) => void;
} = $props();
const langue = (l: Ligne) => radar.data?.profiles[l.auteur] ?? '';
const partie = (l: Ligne) => {
  const n = episode(l.legende);
  return n ? ` · partie ${n}` : '';
};
</script>

<section aria-labelledby="radarConcepts" class="grid gap-3">
  <div class={sectionHead}>
    <h2 id="radarConcepts" class="text-lg font-semibold">Dans plusieurs langues</h2>
    <p class={hint}>Même idée racontée par des chaînes de langues différentes, d’après les légendes lues par ChatGPT. Un signal à vérifier, pas une promesse de succès en France.</p>
  </div>
  {#if liste.length}
    <div class="grid grid-cols-2 gap-5">
      {#each liste as c (c.cle)}
        {@const l = c.versions[0]}
        {@const lecture = radar.lectures[l.video]}
        {@const projet = adaptees.get(l.video)}
        <article class="{card} grid content-start gap-2.5">
          <div class="grid gap-1">
            <h3 class="font-semibold [overflow-wrap:anywhere]">{c.nom}</h3>
            <p class="{hint} tabular-nums">
              Vu en {c.langues.join(', ')} · {c.auteurs} {c.auteurs > 1 ? 'chaînes' : 'chaîne'} · {c.versions.length} vidéos{c.langues.includes('FR') ? '' : ' · pas encore vu en français dans ce relevé'}
            </p>
          </div>
          <div class="grid gap-1.5 rounded-card bg-sunk p-3">
            <p class="{hint} tabular-nums">La plus vue · {langue(l)} · @{l.auteur} · {vuesTexte(l.vues)} vues en {ageTexte(l.heures)}{partie(l)}</p>
            {#if lecture?.resume}<p class="text-sm [overflow-wrap:anywhere]" title={l.legende}>{lecture.resume}</p>{/if}
            <Accroche ligne={l} />
            {#if lecture}<Avertissements liste={lecture.avertissements} />{/if}
            <div class="mt-1 flex flex-wrap items-center gap-2">
              {#if projet}
                <Button size="sm" variant="ghost" onclick={() => onouvrir(projet)}>✓ Ouvrir le projet</Button>
              {:else}
                <Button variant="primary" size="sm" disabled={occupe} title={occupe ? 'Attends la fin de l’opération en cours.' : undefined} onclick={() => onadapter(lienVideo(l))}>Adapter la plus vue</Button>
              {/if}
              <Button size="sm" variant="ghost" onclick={() => (radar.fiche = l.video)}>Fiche</Button>
            </div>
          </div>
          {#if c.versions.length > 1}
            <ul class="grid gap-1 text-xs tabular-nums" aria-label="Autres versions de « {c.nom} »">
              {#each c.versions.slice(1, 6) as v (v.video)}
                <li class="flex flex-wrap items-center gap-2">
                  <span class="text-fg-muted">{langue(v)}</span>
                  <button type="button" class="font-semibold text-link hover:underline" onclick={() => (radar.fiche = v.video)}>@{v.auteur}</button>
                  <span class="text-fg-muted">{vuesTexte(v.vues)} vues en {ageTexte(v.heures)}{partie(v)}</span>
                </li>
              {/each}
            </ul>
            {#if c.versions.length > 6}<p class={hint}>Et {c.versions.length - 6} autres versions dans le classement.</p>{/if}
          {/if}
        </article>
      {/each}
    </div>
  {:else}
    <p class={hint}>
      {Object.keys(radar.lectures).length
        ? 'Aucune idée n’apparaît encore dans deux langues parmi les légendes lues de ce relevé.'
        : 'Lis les légendes avec ChatGPT pour repérer les idées racontées dans plusieurs langues.'}
    </p>
  {/if}
</section>
