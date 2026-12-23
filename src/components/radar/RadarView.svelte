<script lang="ts">
import { untrack } from 'svelte';
import { draft } from '@/lib/draft.svelte';
import { projects } from '@/lib/production.svelte';
import { aLaUne, chaines, filtrer, LANGUES, langueDe, languesDuReleve, vitesseTexte } from '@/lib/radar';
import type { PistesRadar } from '@/lib/radarAnalyse';
import { radar } from '@/lib/radarEtat.svelte';
import { concepts, GENRES, suites } from '@/lib/radarLecture';
import { type ContexteRadar, contexteRadar } from '@/lib/radarProjet';
import { card, fieldInline, hint, segment, segmentGroup } from '../ui';
import RadarAcces from './RadarAcces.svelte';
import RadarChaines from './RadarChaines.svelte';
import RadarClassement from './RadarClassement.svelte';
import RadarConcepts from './RadarConcepts.svelte';
import RadarCreneaux from './RadarCreneaux.svelte';
import RadarFiche from './RadarFiche.svelte';
import RadarLecture from './RadarLecture.svelte';
import RadarNouveautes from './RadarNouveautes.svelte';
import RadarPepites from './RadarPepites.svelte';
import RadarSuites from './RadarSuites.svelte';
import RadarUne from './RadarUne.svelte';

// L'écran du Radar : choisir vite une vidéo à adapter, puis la lancer sans recopier son lien.
let { onadapter: onprojet, onouvrir }: { onadapter: (url: string, contexte: ContexteRadar) => void; onouvrir: (key: string) => void } =
  $props();
// La langue et l'idée connues ici suivent la vidéo dans le projet.
const onadapter = (url: string, pistes?: PistesRadar) => onprojet(url, contexteRadar(url, radar, pistes));
let onglet = $state<'videos' | 'pepites' | 'concepts' | 'suites' | 'suivies' | 'chaines'>('videos');
// Vidéo TikTok déjà reprise dans un projet → clé du projet à rouvrir.
// Le film l'emporte sur le brouillon dont il est issu.
const adaptees = $derived.by(() => {
  const m = new Map<string, string>();
  for (const p of projects.list) if (p.tiktok && !m.get(p.tiktok)?.startsWith('pkg:')) m.set(p.tiktok, p.key);
  return m;
});
const ids = $derived(new Set(adaptees.keys()));
const visibles = $derived(radar.data ? filtrer(radar.lignes, radar.data, radar.filtres, ids, radar.lectures, radar.nouvelles) : []);
// Une idée se compare entre langues et une suite se repère sur tout le relevé : ni langue ni période ne les filtrent.
const listeConcepts = $derived(radar.data ? concepts(radar.toutes, radar.lectures, radar.profiles) : []);
const listeSuites = $derived(suites(radar.lignes, radar.lectures, ids, radar.suivies, radar.toutes));
const suitesNouvelles = $derived(listeSuites.filter((s) => radar.nouvelles.has(s.ligne.video)).length);
const conceptsNouveaux = $derived(listeConcepts.filter((c) => c.versions.some((v) => radar.nouvelles.has(v.video))).length);
function voirNouvelles() {
  radar.filtres.nouvelles = !radar.filtres.nouvelles;
  // Une nouvelle vidéo peut dater de plus de trois jours si la chaîne vient d'entrer dans le relevé.
  if (radar.filtres.nouvelles) radar.filtres.periode = 'tout';
  onglet = 'videos';
}
// Une pépite reste à voir quelle que soit sa date, mais suit la langue, le genre et la recherche.
const listePepites = $derived.by(() => {
  if (!radar.data) return [];
  const gardees = new Set(
    filtrer(
      radar.lignes,
      radar.data,
      { ...radar.filtres, periode: 'tout', masquerAdaptees: true, nouvelles: false },
      ids,
      radar.lectures,
    ).map((l) => l.video),
  );
  return radar.pepites.filter((p) => gardees.has(p.ligne.video));
});
const lu = $derived(Object.keys(radar.lectures).length > 0);
const une = $derived(aLaUne(visibles, ids));
// Une vidéo suivie reste visible quelle que soit sa date ou son adaptation, même sortie du relevé.
const suivies = $derived(
  radar.data
    ? filtrer(
        radar.toutes,
        { ...radar.data, profiles: radar.profiles },
        { ...radar.filtres, periode: 'tout', masquerAdaptees: false },
        ids,
        radar.lectures,
      ).filter((l) => radar.suivies.has(l.video))
    : [],
);
const listeChaines = $derived(radar.data ? chaines(radar.lignes, radar.data) : []);
const meilleure = $derived(
  radar.lignes.reduce<(typeof radar.lignes)[number] | null>((m, l) => ((l.vitesse ?? -1) > (m?.vitesse ?? -1) ? l : m), null),
);
// Seules les langues présentes dans le relevé, avec leur nom en infobulle.
const langues = $derived(radar.data ? languesDuReleve(radar.data.profiles) : []);
const chiffres = $derived([
  ['En accélération', String(radar.lignes.filter((l) => l.tendance === 'accelere').length), 'vitesse au-dessus de leur moyenne'],
  ['Publiées depuis moins de 24 h', String(radar.lignes.filter((l) => l.heures < 24).length), 'au moment du relevé'],
  ['Meilleure vitesse', meilleure ? vitesseTexte(meilleure) : '—', meilleure ? `@${meilleure.auteur}` : 'pas encore de second relevé'],
  ['Déjà adaptées', String(radar.lignes.filter((l) => ids.has(l.video)).length), 'retrouve-les dans Projets'],
]);

$effect(() => {
  untrack(() => {
    if (!radar.data) void radar.lire();
  });
  // Le relevé change toutes les 4 h : relire chaque quart d'heure tant que l'écran est ouvert.
  const timer = setInterval(() => {
    if (radar.data && !document.hidden) void radar.lire();
  }, 900000);
  return () => clearInterval(timer);
});
</script>

<div class="grid gap-5 pt-2">
  <RadarAcces />
  {#if radar.data}
    <section aria-label="Chiffres clés du relevé" class="grid grid-cols-4 gap-3">
      {#each chiffres as [titre, valeur, detail] (titre)}
        <div class="{card} grid gap-1 py-4">
          <p class={hint}>{titre}</p>
          <p class="text-xl font-semibold tabular-nums">{valeur}</p>
          <p class="{hint} truncate">{detail}</p>
        </div>
      {/each}
    </section>
    <RadarNouveautes suites={suitesNouvelles} concepts={conceptsNouveaux} onvoir={voirNouvelles} />
    <RadarLecture />
    <div class="flex flex-wrap items-center gap-3">
      <div class={segmentGroup} role="group" aria-label="Affichage du Radar">
        <button type="button" class={segment} aria-pressed={onglet === 'videos'} onclick={() => (onglet = 'videos')}>Vidéos ({visibles.length})</button>
        <button type="button" class={segment} aria-pressed={onglet === 'pepites'} onclick={() => (onglet = 'pepites')}>Pépites ({listePepites.length})</button>
        <button type="button" class={segment} aria-pressed={onglet === 'concepts'} onclick={() => (onglet = 'concepts')}>Plusieurs langues ({listeConcepts.length})</button>
        <button type="button" class={segment} aria-pressed={onglet === 'suites'} onclick={() => (onglet = 'suites')}>Suites ({listeSuites.length})</button>
        <button type="button" class={segment} aria-pressed={onglet === 'suivies'} onclick={() => (onglet = 'suivies')}>Suivies ({suivies.length})</button>
        <button type="button" class={segment} aria-pressed={onglet === 'chaines'} onclick={() => (onglet = 'chaines')}>Chaînes ({listeChaines.length})</button>
      </div>
      <input type="search" class="{fieldInline} w-60" placeholder="Chercher une chaîne" aria-label="Chercher une chaîne" bind:value={radar.filtres.recherche} />
      <div class={segmentGroup} role="group" aria-label="Langue">
        <button type="button" class={segment} aria-pressed={!radar.filtres.langue} onclick={() => (radar.filtres.langue = '')}>Toutes</button>
        {#each langues as code (code)}
          <button type="button" class={segment} title={LANGUES[code]} aria-pressed={radar.filtres.langue === code} onclick={() => (radar.filtres.langue = code)}>{code}</button>
        {/each}
      </div>
      {#if lu || radar.filtres.genre}
        <div class={segmentGroup} role="group" aria-label="Genre lu par ChatGPT">
          <button type="button" class={segment} aria-pressed={!radar.filtres.genre} onclick={() => (radar.filtres.genre = '')}>Tous</button>
          {#each Object.entries(GENRES) as [code, nom] (code)}
            <button type="button" class={segment} aria-pressed={radar.filtres.genre === code} onclick={() => (radar.filtres.genre = code)}>{nom}</button>
          {/each}
        </div>
      {/if}
    </div>
    {#if onglet === 'videos'}
      <RadarUne choix={une} occupe={draft.busy} {onadapter} />
      <RadarClassement lignes={visibles} {adaptees} occupe={draft.busy} {onadapter} {onouvrir} />
    {:else if onglet === 'pepites'}
      <RadarPepites liste={listePepites} occupe={draft.busy} {onadapter} />
    {:else if onglet === 'concepts'}
      <RadarConcepts liste={listeConcepts} {adaptees} occupe={draft.busy} {onadapter} {onouvrir} />
    {:else if onglet === 'suites'}
      <RadarSuites liste={listeSuites} occupe={draft.busy} {onadapter} />
    {:else if onglet === 'suivies'}
      <RadarClassement titre="Vidéos suivies" filtres={false} lignes={suivies} {adaptees} occupe={draft.busy} {onadapter} {onouvrir} />
    {:else}
      <RadarChaines liste={listeChaines} />
      <RadarCreneaux lignes={radar.lignes.filter((l) => !radar.filtres.langue || langueDe(radar.data?.profiles[l.auteur]) === radar.filtres.langue)} langue={radar.filtres.langue} />
    {/if}
    <RadarFiche {adaptees} occupe={draft.busy} {onadapter} {onouvrir} />
  {/if}
</div>
