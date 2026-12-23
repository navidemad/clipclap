<script lang="ts">
import ArrowRight from '@lucide/svelte/icons/arrow-right';
import Clock from '@lucide/svelte/icons/clock';
import ExternalLink from '@lucide/svelte/icons/external-link';
import Gauge from '@lucide/svelte/icons/gauge';
import Gem from '@lucide/svelte/icons/gem';
import Hash from '@lucide/svelte/icons/hash';
import Lightbulb from '@lucide/svelte/icons/lightbulb';
import Share2 from '@lucide/svelte/icons/share-2';
import TrendingDown from '@lucide/svelte/icons/trending-down';
import TrendingUp from '@lucide/svelte/icons/trending-up';
import Users from '@lucide/svelte/icons/users';
import { etiquetteLangue, lienVideo, vitesseTexte, vuesEn } from '@/lib/radar';
import { radar } from '@/lib/radarEtat.svelte';
import { foisTexte, MIN_REFERENCES, RYTHMES, type Pepite as Trouvaille, TYPES_THEME } from '@/lib/radarTendances';
import { card, hint, sectionHead } from '../ui';
import Button from '../ui/Button.svelte';
import Accroche from './Accroche.svelte';
import Avertissements from './Avertissements.svelte';
import Jauge from './Jauge.svelte';
import Nouvelle from './Nouvelle.svelte';
import Sortie from './Sortie.svelte';
import Sparkline from './Sparkline.svelte';
import Suivre from './Suivre.svelte';
import TendanceBadge from './TendanceBadge.svelte';

// Ce que 30 jours de relevés apprennent : les vidéos qui sortent de l'ordinaire, puis ce qu'elles ont en commun.
let { liste, occupe, onadapter }: { liste: Trouvaille[]; occupe: boolean; onadapter: (url: string) => void } = $props();
// Au-delà de six, une liste de pépites redevient un classement.
const PEPITES = 6;
const MONTRES = 15;
// Les icônes doublent toujours un texte : elles aident à balayer la liste, sans porter le sens seules.
const PREUVES = { ecart: Gauge, vitesse: TrendingUp, partage: Share2, theme: Users };
const THEMES = { idee: Lightbulb, hashtag: Hash, duree: Clock };
const SENS = { monte: TrendingUp, stable: ArrowRight, baisse: TrendingDown };
let toutes = $state(false);
let tout = $state(false);
const themes = $derived(tout ? radar.themes : radar.themes.slice(0, MONTRES));
const parVideo = $derived(new Map(radar.toutes.map((l) => [l.video, l])));
// Tant que l'archive est jeune, une liste vide doit se lire « pas encore assez de recul », pas « rien d'intéressant ».
const comparables = $derived(new Set(radar.toutes.filter((l) => radar.reperes[l.video]).map((l) => l.auteur)).size);
const chaines = $derived(Object.keys(radar.data?.profiles ?? {}).length);
</script>

<section aria-labelledby="radarPepites" class="grid gap-3">
  <div class={sectionHead}>
    <h2 id="radarPepites" class="flex items-center gap-2 text-lg font-semibold"><Gem size={20} aria-hidden="true" class="text-success" />Pépites du moment</h2>
    <p class={hint}>Au moins trois fois les vues habituelles de leur chaîne au même âge, publiées depuis moins de trois jours</p>
  </div>
  <p class="{hint} tabular-nums">
    {radar.toutes.length} vidéos gardées depuis 30 jours. {comparables} {comparables > 1 ? 'chaînes' : 'chaîne'} sur {chaines} {comparables > 1 ? 'ont' : 'a'} assez de vidéos pour être {comparables > 1 ? 'comparées' : 'comparée'} à {comparables > 1 ? 'leur' : 'son'} habitude. Ouvre le Radar chaque jour pour en couvrir plus.
  </p>
  {#if liste.length}
    <div class="grid grid-cols-3 gap-5">
      {#each toutes ? liste : liste.slice(0, PEPITES) as p (p.ligne.video)}
        {@const l = p.ligne}
        {@const lecture = radar.lectures[l.video]}
        <article class="{card} grid content-start gap-2.5">
          <div class="flex flex-wrap items-center gap-2"><p class="{hint} tabular-nums">{etiquetteLangue(radar.profiles[l.auteur])} · @{l.auteur}</p><Nouvelle video={l.video} /></div>
          {#if lecture?.resume || l.legende}<p class="line-clamp-2 font-semibold [overflow-wrap:anywhere]" title={l.legende}>{lecture?.resume || l.legende}</p>{/if}
          <Accroche ligne={l} />
          {#if lecture}<Avertissements liste={lecture.avertissements} />{/if}
          <div class="grid gap-1">
            <p class="text-xl font-semibold tabular-nums">{foisTexte(p.repere.fois)} son habitude</p>
            <div class="flex flex-wrap items-center gap-2">
              <p class="text-sm text-fg-muted tabular-nums">{vuesEn(l)} · {vitesseTexte(l)}</p>
              {#if radar.estSortie.has(l.video)}<Sortie ligne={l} />{:else}<TendanceBadge tendance={l.tendance} />{/if}
            </div>
          </div>
          {#if (radar.series[l.video]?.length ?? 0) >= 2}<Sparkline points={radar.series[l.video]} largeur={240} hauteur={36} />{/if}
          <ul class="grid gap-1 text-xs" aria-label="Ce qui la distingue">
            {#each p.preuves as preuve (preuve.type)}
              {@const Icone = PREUVES[preuve.type]}
              <li class="flex items-start gap-1.5"><Icone size={14} aria-hidden="true" class="mt-px shrink-0 text-success" /><span class="min-w-0 [overflow-wrap:anywhere]">{preuve.texte}</span></li>
            {/each}
          </ul>
          <div class="mt-1 flex flex-wrap items-center gap-2">
            <Button variant="primary" size="sm" disabled={occupe} title={occupe ? 'Attends la fin de l’opération en cours.' : undefined} onclick={() => onadapter(lienVideo(l))}>Adapter cette vidéo</Button>
            <a class="inline-flex items-center gap-1.5 text-xs text-link hover:underline" target="_blank" rel="noopener noreferrer" href={lienVideo(l)}>Voir sur TikTok<ExternalLink size={14} aria-hidden="true" /></a>
            <Suivre video={l.video} />
            <Button size="sm" variant="ghost" onclick={() => (radar.fiche = l.video)}>Fiche</Button>
          </div>
        </article>
      {/each}
    </div>
    {#if liste.length > PEPITES}
      <Button size="sm" class="justify-self-start" onclick={() => (toutes = !toutes)}>{toutes ? 'Montrer les six premières' : `Voir les ${liste.length} pépites`}</Button>
    {/if}
  {:else}
    <p>{comparables ? 'Aucune pépite en ce moment avec ces filtres. Les vidéos déjà adaptées n’apparaissent pas ici.' : `Pas encore assez de recul : une chaîne se compare à partir de ${MIN_REFERENCES + 1} vidéos gardées au même âge.`}</p>
  {/if}
</section>

<section aria-labelledby="radarThemes" class="grid gap-3">
  <div class={sectionHead}>
    <h2 id="radarThemes" class="text-lg font-semibold">Ce que les bonnes vidéos ont en commun</h2>
    <p class={hint}>Idées, hashtags et durées repris par au moins trois chaînes depuis 30 jours</p>
  </div>
  {#if radar.themes.length}
    <!-- svelte-ignore a11y_no_noninteractive_tabindex (défilement clavier du tableau) -->
    <div class="overflow-x-auto rounded-card border border-border-subtle bg-card" tabindex="0" role="region" aria-label="Thèmes en commun">
      <table class="w-full text-right text-xs tabular-nums">
        <thead class="text-fg-muted">
          <tr>
            <th scope="col" class="p-3 text-left font-semibold">Thème</th>
            <th scope="col" class="p-3 font-semibold">Habitude</th>
            <th scope="col" class="p-3 font-semibold">Chaînes</th>
            <th scope="col" class="p-3 font-semibold">Vidéos</th>
            <th scope="col" class="p-3 text-left font-semibold">Ces trois derniers jours</th>
            <th scope="col" class="p-3 text-left font-semibold">Meilleur exemple</th>
          </tr>
        </thead>
        <tbody>
          {#each themes as t (t.cle)}
            {@const exemple = parVideo.get(t.videos[0])}
            {@const Type = THEMES[t.type]}
            <tr class="border-t border-border-subtle hover:bg-card-hover">
              <th scope="row" class="p-3 text-left font-normal"><span class="flex items-center gap-2"><Type size={16} aria-hidden="true" class="shrink-0 text-fg-muted" /><span><span class="text-sm font-semibold [overflow-wrap:anywhere]">{t.type === 'hashtag' ? t.nom.slice(1) : t.nom}</span> <span class="text-fg-muted">{TYPES_THEME[t.type]}</span></span></span></th>
              <td class="p-3 text-sm font-semibold">{#if t.fois === null}—{:else}<span class="flex items-center justify-end gap-2"><Jauge fois={t.fois} /><span class="min-w-10">{foisTexte(t.fois)}</span></span>{/if}</td>
              <td class="p-3">{t.chaines}</td>
              <td class="p-3">{t.videos.length}</td>
              <td class="p-3 text-left">{#if t.rythme}{@const Sens = SENS[t.rythme]}<span class="inline-flex items-center gap-1.5"><Sens size={14} aria-hidden="true" class={t.rythme === 'monte' ? 'text-success' : t.rythme === 'baisse' ? 'text-warning' : 'text-fg-muted'} />{RYTHMES[t.rythme]}</span>{:else}<span class="text-fg-muted">Pas assez de recul</span>{/if}</td>
              <td class="p-3 text-left">
                {#if exemple}
                  <button type="button" class="font-semibold text-link hover:underline" onclick={() => (radar.fiche = exemple.video)}>@{exemple.auteur}</button>
                  <span class="text-fg-muted">{vuesEn(exemple)}{radar.reperes[exemple.video] ? ` · ${foisTexte(radar.reperes[exemple.video].fois)}` : ''}</span>
                {/if}
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
    {#if radar.themes.length > MONTRES}
      <Button size="sm" class="justify-self-start" onclick={() => (tout = !tout)}>{tout ? 'Montrer les premiers thèmes' : `Voir les ${radar.themes.length} thèmes`}</Button>
    {/if}
  {:else}
    <p>Aucun thème ne ressort encore. Il faut au moins trois chaînes comparables qui partagent une idée, un hashtag ou une durée.</p>
  {/if}
  <p class={hint}>Habitude : le trait marque l’habitude de la chaîne, la barre part à droite au-dessus et à gauche en dessous. ×2 veut dire que ces vidéos font en général deux fois les vues habituelles de leur chaîne au même âge. Chaque chaîne compte une seule fois. C’est un lien observé, pas la preuve que le thème fait le succès{Object.keys(radar.lectures).length ? '' : '. Lis les légendes avec ChatGPT pour comparer aussi les idées d’histoire'}.</p>
</section>
