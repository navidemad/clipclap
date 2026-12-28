<script lang="ts">
import { foisTexte, type Ligne, TENDANCES, type Tendance } from '@/lib/radar';
import { type Serie } from '@/lib/radarSeries';
import Accroche from '../radar/Accroche.svelte';
import Adapter from '../radar/Adapter.svelte';
import Avertissements from '../radar/Avertissements.svelte';
import CarteSerie from '../radar/CarteSerie.svelte';
import Jauge from '../radar/Jauge.svelte';
import Nouvelle from '../radar/Nouvelle.svelte';
import Origine from '../radar/Origine.svelte';
import Pepite from '../radar/Pepite.svelte';
import Sortie from '../radar/Sortie.svelte';
import Sparkline from '../radar/Sparkline.svelte';
import TendanceBadge from '../radar/TendanceBadge.svelte';
import { motif } from './Legendes.svelte';

const demoRadar = {
  video: '7700000000000000001',
  auteur: 'demo',
  duree: 85,
  legende: 'La fraise se venge (partie 2)',
  vues: 205_200,
  heures: 8,
} as Ligne;
const parties = [1, 2, 3].map((numero) => ({
  numero,
  ligne: {
    ...demoRadar,
    video: String(7700000000000000001n + BigInt(numero)),
    publication: '2026-12-20T10:00:00.000Z',
    vues: 90_000 * numero,
  },
}));
const serieRadar = {
  cle: 'demo',
  nom: 'La revanche de Fraise',
  auteur: 'demo',
  episodes: parties,
  vues: 180_000,
  tenue: { fois: 1.6, age: 24, de: parties[0], a: parties[2] },
  debut: false,
  active: true,
} satisfies Serie;
</script>

{@render motif('Tendance du Radar')}
<div class="flex flex-wrap gap-2">
  {#each Object.keys(TENDANCES) as t (t)}<TendanceBadge tendance={t as Tendance} />{/each}
</div>
{@render motif('Avertissement lu par ChatGPT')}
<Avertissements liste={['cru', 'sombre', 'sensible']} />
{@render motif('Accroche du Radar')}
<Accroche ligne={{ video: '7700000000000000001', auteur: 'demo', accroche: '¡Esta guerra se acaba hoy!' }} />
{@render motif('Nouveauté du Radar')}
<Nouvelle video="7700000000000000001" toujours />
{@render motif('Pépite du Radar')}
<Pepite video="7700000000000000001" toujours />
{@render motif('Série du Radar')}
<div class="grid gap-cartes">
  {#each [serieRadar, { ...serieRadar, cle: 'suite', episodes: parties.slice(1), tenue: null }] as serie (serie.cle)}<CarteSerie {serie} actions={{ projets: new Map(), occupe: false, onadapter: () => {}, onouvrir: () => {} }} />{/each}
</div>
{@render motif('Origine d’une vidéo')}
<Origine ligne={demoRadar} />
{@render motif('Bouton Adapter du Radar')}
<div class="flex flex-wrap gap-2">
  {#each [undefined, 'draft:demo', 'pkg:demo'] as projet (projet)}<Adapter ligne={demoRadar} variant="secondary" actions={{ projets: new Map(projet ? [[demoRadar.video, projet]] : []), occupe: false, onadapter: () => {}, onouvrir: () => {} }} />{/each}
</div>
{@render motif('Jauge d’habitude')}
<div class="flex flex-wrap gap-4 text-xs">{#each [0.5, 1, 2.4] as fois (fois)}<span class="flex items-center gap-2"><Jauge {fois} />{foisTexte(fois)}</span>{/each}</div>
{@render motif('Vidéo sortie du relevé')}
<Sortie ligne={{ video: '7700000000000000001', releve: '2026-12-20T14:54:00.000Z' }} toujours />
{@render motif('Courbe du Radar')}
<div class="flex flex-wrap items-center gap-4">
  <Sparkline points={[[0, 1000], [4, 4000], [8, 9000], [12, 21000]]} />
  <Sparkline points={[[0, 1000], [4, 30000], [8, 36000], [12, 38000]]} />
  <Sparkline points={[[0, 1000]]} />
</div>
