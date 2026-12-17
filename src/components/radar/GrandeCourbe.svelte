<script lang="ts">
import { courbe, detailSerie, nombre, type Point } from '@/lib/radar';

// Vues cumulées (trait) et vues gagnées à chaque relevé (barres) : une reprise se voit d'un coup d'œil.
let { points }: { points: Point[] } = $props();
const L = 640;
const H = 180;
const BAS = 176;
const trace = $derived(courbe(points, L, BAS - 4, 6));
const detail = $derived(detailSerie(points));
const gainMax = $derived(Math.max(1, ...detail.map((d) => d.gain ?? 0)));
const x = (t: number) => 6 + ((t - points[0][0]) / (points[points.length - 1][0] - points[0][0] || 1)) * (L - 12);
const date = (t: number) => new Date(t).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const resume = $derived(
  `Vues de ${nombre(points[0][1])} à ${nombre(points[points.length - 1][1])} entre le ${date(points[0][0])} et le ${date(points[points.length - 1][0])}`,
);
</script>

<figure class="grid gap-1 text-xs text-fg-muted tabular-nums">
  <p>{nombre(points[points.length - 1][1])} vues</p>
  <svg viewBox="0 0 {L} {H}" class="h-auto w-full text-link" role="img" aria-label={resume}>
    <g class="text-accent/40" fill="currentColor">
      {#each detail as d (d.t)}
        {#if d.gain}<rect x={x(d.t) - 6} y={BAS - (d.gain / gainMax) * 48} width="12" height={(d.gain / gainMax) * 48} rx="2" />{/if}
      {/each}
    </g>
    <polyline points={trace} fill="none" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" />
  </svg>
  <figcaption class="flex justify-between gap-3">
    <span>{date(points[0][0])} · {nombre(points[0][1])} vues</span>
    <span>Barres : vues gagnées à chaque relevé</span>
    <span>{date(points[points.length - 1][0])}</span>
  </figcaption>
</figure>
