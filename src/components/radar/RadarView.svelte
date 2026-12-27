<script lang="ts">
import { untrack } from 'svelte';
import { draft } from '@/lib/draft.svelte';
import { projects } from '@/lib/production.svelte';
import { aLaUne, chaines, filtrer, HORS_FR, LANGUES, languesDuReleve } from '@/lib/radar';
import type { PistesRadar } from '@/lib/radarAnalyse';
import { type OngletRadar, radar } from '@/lib/radarEtat.svelte';
import { concepts, GENRES, suites } from '@/lib/radarLecture';
import { type ContexteRadar, contexteRadar } from '@/lib/radarProjet';
import { card, fieldInline, hint, segment, segmentGroup } from '../ui';
import Button from '../ui/Button.svelte';
import RadarAcces from './RadarAcces.svelte';
import RadarChaines from './RadarChaines.svelte';
import RadarClassement from './RadarClassement.svelte';
import RadarConcepts from './RadarConcepts.svelte';
import RadarFiche from './RadarFiche.svelte';
import RadarLecture from './RadarLecture.svelte';
import RadarNouveautes from './RadarNouveautes.svelte';
import RadarPepites from './RadarPepites.svelte';
import RadarSeries from './RadarSeries.svelte';
import RadarSuites from './RadarSuites.svelte';
import RadarUne from './RadarUne.svelte';

// L'écran du Radar : choisir vite une vidéo à adapter, puis la lancer sans recopier son lien.
let { onadapter: onprojet, onouvrir }: { onadapter: (url: string, contexte: ContexteRadar) => void; onouvrir: (key: string) => void } =
  $props();
// La langue et l'idée connues ici suivent la vidéo dans le projet.
const onadapter = (url: string, pistes?: PistesRadar) => onprojet(url, contexteRadar(url, radar, pistes));
const onglet = $derived(radar.onglet);
// Vidéo TikTok déjà reprise dans un projet → clé du projet à rouvrir.
// Le film l'emporte sur le brouillon dont il est issu.
const projets = $derived.by(() => {
  const m = new Map<string, string>();
  // Du plus récent au plus ancien : « Reprendre » ouvre le dernier brouillon touché.
  for (const p of projects.list)
    if (p.tiktok && (!m.has(p.tiktok) || (p.key.startsWith('pkg:') && !m.get(p.tiktok)?.startsWith('pkg:')))) m.set(p.tiktok, p.key);
  return m;
});
// Un lien récupéré puis laissé là n'est pas une adaptation : la vidéo reste proposée, avec « Reprendre ».
const ids = $derived(new Set([...projets].filter(([, cle]) => cle.startsWith('pkg:')).map(([video]) => video)));
const actions = $derived({ projets, occupe: draft.busy, onadapter, onouvrir });
// Le relevé ne garde que les deux dernières vidéos de chaque chaîne : sans l'archive, un succès disparaît dès que sa chaîne publie.
const visibles = $derived(
  radar.data ? filtrer(radar.toutes, { ...radar.data, profiles: radar.profiles }, radar.filtres, ids, radar.lectures, radar.nouvelles) : [],
);
// « À adapter maintenant » ne propose que des vidéos encore mesurées.
const mesurees = $derived(visibles.filter((l) => !radar.estSortie.has(l.video)));
// Une idée se compare entre langues et une suite se repère sur tout le relevé : ni langue ni période ne les filtrent.
const listeConcepts = $derived(radar.data ? concepts(radar.toutes, radar.lectures, radar.profiles, radar.estSortie) : []);
const listeSuites = $derived(suites(radar.lignes, radar.lectures, ids, radar.suivies, radar.toutes));
// Une série se montre dès qu'une de ses parties passe les filtres, quelle que soit sa date.
const listeSeries = $derived.by(() => {
  if (!radar.data) return [];
  const gardees = new Set(
    filtrer(
      radar.toutes,
      { ...radar.data, profiles: radar.profiles },
      { ...radar.filtres, periode: 'tout', masquerAdaptees: false, nouvelles: false },
      ids,
      radar.lectures,
    ).map((l) => l.video),
  );
  return radar.seriesReperees.filter((s) => s.episodes.some((e) => gardees.has(e.ligne.video)));
});
const suitesNouvelles = $derived(listeSuites.filter((s) => radar.nouvelles.has(s.ligne.video)).length);
const conceptsNouveaux = $derived(listeConcepts.filter((c) => c.versions.some((v) => radar.nouvelles.has(v.video))).length);
function voirNouvelles() {
  radar.filtres.nouvelles = !radar.filtres.nouvelles;
  radar.onglet = 'videos';
}
// Une pépite reste à voir quelle que soit sa date, mais suit la langue, le genre et la recherche.
const listePepites = $derived.by(() => {
  if (!radar.data) return [];
  const gardees = new Set(
    filtrer(
      radar.toutes,
      { ...radar.data, profiles: radar.profiles },
      { ...radar.filtres, periode: 'tout', masquerAdaptees: true, nouvelles: false },
      ids,
      radar.lectures,
    ).map((l) => l.video),
  );
  return radar.pepites.filter((p) => gardees.has(p.ligne.video));
});
const lu = $derived(Object.keys(radar.lectures).length > 0);
const une = $derived(
  aLaUne(
    mesurees,
    ids,
    listePepites.map((p) => p.ligne.video),
  ),
);
// Une vidéo suivie reste visible quelle que soit sa date ou son adaptation, même sortie du relevé.
const suivies = $derived(
  radar.data
    ? filtrer(
        radar.toutes,
        { ...radar.data, profiles: radar.profiles },
        { ...radar.filtres, periode: 'tout', masquerAdaptees: false, nouvelles: false },
        ids,
        radar.lectures,
      ).filter((l) => radar.suivies.has(l.video))
    : [],
);
const listeChaines = $derived(radar.data ? chaines(radar.lignes, radar.data) : []);
// Seules les langues présentes dans le relevé, avec leur nom en infobulle.
const langues = $derived(radar.data ? languesDuReleve(radar.data.profiles) : []);
const ONGLETS = $derived<[OngletRadar, string, number][]>([
  ['series', 'Séries', listeSeries.length],
  ['videos', 'Vidéos', visibles.length],
  ['pepites', 'Pépites', listePepites.length],
  ['concepts', 'Plusieurs langues', listeConcepts.length],
  ['suivies', 'Suivies', suivies.length + radar.sansFiche.length],
  ['chaines', 'Chaînes', listeChaines.length],
]);
// Une idée se compare entre langues : un filtre sans effet n'y est pas montré.
const filtrable = $derived(onglet !== 'concepts');

$effect(() => {
  const revenir = () => (document.hidden ? radar.voir() : void radar.revenir());
  untrack(revenir);
  // Le relevé change toutes les 4 h : vérifier chaque quart d'heure tant que l'écran est visible, et dès qu'il le redevient.
  const timer = setInterval(() => {
    if (!document.hidden) revenir();
  }, 900000);
  document.addEventListener('visibilitychange', revenir);
  return () => {
    clearInterval(timer);
    document.removeEventListener('visibilitychange', revenir);
    if (!document.hidden) radar.voir();
  };
});
</script>

<div class="grid gap-cartes">
  <RadarAcces />
  {#if radar.data}
    <RadarNouveautes suites={suitesNouvelles} concepts={conceptsNouveaux} onvoir={voirNouvelles} />
    <RadarLecture />
    <div class="flex flex-wrap items-center gap-3">
      <div class={segmentGroup} role="group" aria-label="Affichage du Radar">
        {#each ONGLETS as [cle, nom, n] (cle)}
          <button type="button" class={segment} aria-pressed={onglet === cle} onclick={() => (radar.onglet = cle)}>{nom} ({n})</button>
        {/each}
      </div>
      {#if filtrable}
      <input type="search" class="{fieldInline} w-60" placeholder={onglet === 'chaines' ? 'Chaîne' : 'Chaîne ou sujet'} aria-label={onglet === 'chaines' ? 'Chercher une chaîne' : 'Chercher une chaîne ou un sujet'} bind:value={radar.filtres.recherche} />
      <div class={segmentGroup} role="group" aria-label="Langue">
        <button type="button" class={segment} aria-pressed={!radar.filtres.langue} onclick={() => (radar.filtres.langue = '')}>Toutes</button>
        {#if langues.length > 1 && langues[0] === 'FR'}<button type="button" class={segment} title="Toutes les langues sauf le français" aria-pressed={radar.filtres.langue === HORS_FR} onclick={() => (radar.filtres.langue = HORS_FR)}>Hors FR</button>{/if}
        {#each langues as code (code)}
          <button type="button" class={segment} title={LANGUES[code]} aria-pressed={radar.filtres.langue === code} onclick={() => (radar.filtres.langue = code)}>{code}</button>
        {/each}
      </div>
      {#if onglet !== 'chaines' && (lu || radar.filtres.genre)}
        <div class={segmentGroup} role="group" aria-label="Genre lu par ChatGPT">
          <button type="button" class={segment} aria-pressed={!radar.filtres.genre} onclick={() => (radar.filtres.genre = '')}>Tous</button>
          {#each Object.entries(GENRES) as [code, nom] (code)}
            <button type="button" class={segment} aria-pressed={radar.filtres.genre === code} onclick={() => (radar.filtres.genre = code)}>{nom}</button>
          {/each}
        </div>
      {/if}
      {/if}
    </div>
    {#if onglet === 'series'}
      {#if listeSuites.length}<RadarSuites liste={listeSuites} {actions} />{/if}
      <RadarSeries liste={listeSeries} {actions} />
    {:else if onglet === 'videos'}
      <RadarUne choix={une} visibles={mesurees} pepites={listePepites.length} {actions} />
      <RadarClassement lignes={visibles} {actions} />
    {:else if onglet === 'pepites'}
      <RadarPepites liste={listePepites} {actions} />
    {:else if onglet === 'concepts'}
      <RadarConcepts liste={listeConcepts} {actions} />
    {:else if onglet === 'suivies'}
      {#if radar.sansFiche.length}
        <section class="{card} grid gap-bloc">
          <h2 class="text-lg font-semibold">Vidéos hors de l’historique ({radar.sansFiche.length})</h2>
          <p class={hint}>Le Radar n’a plus leurs fiches. Tu peux garder ces vidéos pour les retrouver si elles reviennent dans un relevé.</p>
          <!-- svelte-ignore a11y_no_noninteractive_tabindex (liste défilante au clavier) -->
          <ul class="grid max-h-60 gap-2 overflow-y-auto" tabindex="0" aria-label="Vidéos sans fiche">
            {#each radar.sansFiche as video (video)}
              <li class="flex items-center gap-3">
                <span class="tabular-nums">{video}</span>
                <Button size="sm" variant="ghost" aria-label="Ne plus suivre {video}" onclick={() => radar.suivre(video)}>Ne plus suivre</Button>
              </li>
            {/each}
          </ul>
        </section>
      {/if}
      {#if suivies.length || !radar.sansFiche.length}
        <RadarClassement titre="Vidéos suivies" filtres={false} lignes={suivies} {actions} />
      {/if}
    {:else}
      <RadarChaines liste={listeChaines} />
    {/if}
    <RadarFiche {actions} />
  {/if}
</div>
