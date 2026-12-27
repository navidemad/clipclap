<script lang="ts">
import ArrowRight from '@lucide/svelte/icons/arrow-right';
import Clock from '@lucide/svelte/icons/clock';
import Gem from '@lucide/svelte/icons/gem';
import Hash from '@lucide/svelte/icons/hash';
import Lightbulb from '@lucide/svelte/icons/lightbulb';
import TrendingDown from '@lucide/svelte/icons/trending-down';
import TrendingUp from '@lucide/svelte/icons/trending-up';
import { foisTexte, vuesEn } from '@/lib/radar';
import { radar } from '@/lib/radarEtat.svelte';
import { MIN_REFERENCES, parlant, RYTHMES, type Theme, type Pepite as Trouvaille, TYPES_THEME } from '@/lib/radarTendances';
import { hint, sectionHead } from '../ui';
import Button from '../ui/Button.svelte';
import type { ActionsRadar } from './actions';
import CarteVideo from './CarteVideo.svelte';
import Jauge from './Jauge.svelte';

// Ce que 30 jours de relevés apprennent : les vidéos qui sortent de l'ordinaire, puis ce qu'elles ont en commun.
let { liste, actions }: { liste: Trouvaille[]; actions: ActionsRadar } = $props();
// Au-delà de six, une liste de pépites redevient un classement.
const PEPITES = 6;
// Les icônes doublent toujours un texte : elles aident à balayer la liste, sans porter le sens seules.
const THEMES = { idee: Lightbulb, hashtag: Hash, duree: Clock };
const SENS = { monte: TrendingUp, stable: ArrowRight, baisse: TrendingDown };
let toutes = $state(false);
let tout = $state(false);
const parlants = $derived(radar.themes.filter(parlant));
const themes = $derived(tout ? radar.themes : parlants);
const presentes = $derived(new Set(radar.lignes.map((l) => l.video)));
// Une idée ou un hashtag se retrouve dans le texte ; une durée, non. Rien à montrer si toutes ses vidéos sont sorties.
const cherchable = (t: Theme) => t.type !== 'duree' && t.videos.some((v) => presentes.has(v));
function chercher(t: Theme) {
  Object.assign(radar.filtres, { recherche: t.nom, langue: '', genre: '', periode: 'tout', nouvelles: false });
  radar.onglet = 'videos';
}
const parVideo = $derived(new Map(radar.toutes.map((l) => [l.video, l])));
// Tant que l'archive est jeune, une liste vide doit se lire « pas encore assez de recul », pas « rien d'intéressant ».
const comparables = $derived(new Set(radar.toutes.filter((l) => radar.reperes[l.video]).map((l) => l.auteur)).size);
const chaines = $derived(Object.keys(radar.data?.profiles ?? {}).length);
</script>

<section aria-labelledby="radarPepites" class="grid gap-bloc">
  <div class={sectionHead}>
    <h2 id="radarPepites" class="flex items-center gap-2 text-lg font-semibold"><Gem size={20} aria-hidden="true" class="text-success" />Pépites du moment</h2>
    <p class={hint}>Au moins trois fois les vues habituelles de leur chaîne au même âge, publiées depuis moins de trois jours</p>
  </div>
  <p class="{hint} tabular-nums">
    {radar.toutes.length} vidéos gardées depuis 30 jours. {comparables} {comparables > 1 ? 'chaînes' : 'chaîne'} sur {chaines} {comparables > 1 ? 'ont' : 'a'} assez de vidéos pour être {comparables > 1 ? 'comparées' : 'comparée'} à {comparables > 1 ? 'leur' : 'son'} habitude. Ouvre le Radar chaque jour pour en couvrir plus.
  </p>
  {#if liste.length}
    <div class="grid grid-cols-3 gap-cartes">
      {#each toutes ? liste : liste.slice(0, PEPITES) as p (p.ligne.video)}
        <CarteVideo ligne={p.ligne} {actions} />
      {/each}
    </div>
    {#if liste.length > PEPITES}
      <Button size="sm" class="justify-self-start" onclick={() => (toutes = !toutes)}>{toutes ? 'Montrer les six premières' : `Voir les ${liste.length} pépites`}</Button>
    {/if}
  {:else}
    <p>{comparables ? 'Aucune pépite en ce moment avec ces filtres. Les vidéos déjà adaptées n’apparaissent pas ici.' : `Pas encore assez de recul : une chaîne se compare à partir de ${MIN_REFERENCES + 1} vidéos gardées au même âge.`}</p>
  {/if}
</section>

<section aria-labelledby="radarThemes" class="grid gap-bloc">
  <div class={sectionHead}>
    <h2 id="radarThemes" class="text-lg font-semibold">Ce que les bonnes vidéos ont en commun</h2>
    <p class={hint}>Idées, hashtags et durées repris par au moins trois chaînes depuis 30 jours, toutes langues confondues</p>
  </div>
  {#if themes.length}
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
            {const exemple = $derived(parVideo.get(t.videos[0]))}
            {const Type = $derived(THEMES[t.type])}
            <tr class="border-t border-border-subtle hover:bg-card-hover">
              <th scope="row" class="p-3 text-left font-normal"><span class="flex items-center gap-2"><Type size={16} aria-hidden="true" class="shrink-0 text-fg-muted" /><span>{#if cherchable(t)}<button type="button" class="cursor-pointer text-sm font-semibold text-link [overflow-wrap:anywhere] hover:underline" title="Voir ses vidéos encore dans le relevé" onclick={() => chercher(t)}>{t.type === 'hashtag' ? t.nom.slice(1) : t.nom}</button>{:else}<span class="text-sm font-semibold [overflow-wrap:anywhere]">{t.type === 'hashtag' ? t.nom.slice(1) : t.nom}</span>{/if} <span class="text-fg-muted">{TYPES_THEME[t.type]}</span></span></span></th>
              <td class="p-3 text-sm font-semibold">{#if t.fois === null}—{:else}<span class="flex items-center justify-end gap-2"><Jauge fois={t.fois} /><span class="min-w-10">{foisTexte(t.fois)}</span></span>{/if}</td>
              <td class="p-3">{t.chaines}</td>
              <td class="p-3">{t.videos.length}</td>
              <td class="p-3 text-left">{#if t.rythme}{const Sens = $derived(SENS[t.rythme])}<span class="inline-flex items-center gap-1"><Sens size={14} aria-hidden="true" class={t.rythme === 'monte' ? 'text-success' : t.rythme === 'baisse' ? 'text-warning' : 'text-fg-muted'} />{RYTHMES[t.rythme]}</span>{:else}<span class="text-fg-muted">Pas assez de recul</span>{/if}</td>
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
  {:else}
    <p>{radar.themes.length ? 'Aucun thème ne s’écarte nettement de l’habitude en ce moment.' : 'Aucun thème ne ressort encore. Il faut au moins trois chaînes comparables qui partagent une idée, un hashtag ou une durée.'}</p>
  {/if}
  {#if radar.themes.length > parlants.length}
    <Button size="sm" class="justify-self-start" onclick={() => (tout = !tout)}>{tout ? 'Montrer seulement les thèmes qui se distinguent' : `Voir les ${radar.themes.length} thèmes, même ordinaires`}</Button>
  {/if}
  <p class={hint}>Habitude : le trait marque l’habitude de la chaîne, la barre part à droite au-dessus et à gauche en dessous. ×2 veut dire que ces vidéos font en général deux fois les vues habituelles de leur chaîne au même âge. Chaque chaîne compte une seule fois. C’est un lien observé, pas la preuve que le thème fait le succès{Object.keys(radar.lectures).length ? '' : '. Lis les légendes avec ChatGPT pour comparer aussi les idées d’histoire'}.</p>
</section>
