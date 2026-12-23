<script lang="ts">
import ExternalLink from '@lucide/svelte/icons/external-link';
import { ageTexte, type Chaine, etiquetteLangue, langueDe, lienVideo, nombre, serieChaine, vitesseTexte } from '@/lib/radar';
import { radar } from '@/lib/radarEtat.svelte';
import { hint } from '../ui';
import Sparkline from './Sparkline.svelte';

// Chaque chaîne suivie et ce qu'elle produit en ce moment, même sans vidéo dans le relevé.
let { liste }: { liste: Chaine[] } = $props();
const f = $derived(radar.filtres);
// Vues gagnées par toutes les vidéos gardées de chaque chaîne : celles sorties du relevé en ont fait plus de la moitié.
const courbes = $derived.by(() => {
  const parChaine = new Map<string, (typeof radar.series)[string][]>();
  for (const x of radar.toutes) parChaine.set(x.auteur, [...(parChaine.get(x.auteur) ?? []), radar.series[x.video] ?? []]);
  return new Map([...parChaine].map(([a, s]) => [a, serieChaine(s)]));
});
const montrees = $derived(
  liste.filter(
    (c) => (!f.langue || langueDe(c.langue) === f.langue) && c.auteur.includes(f.recherche.trim().toLowerCase().replace(/^@/, '')),
  ),
);
</script>

{#if montrees.length}
  <!-- svelte-ignore a11y_no_noninteractive_tabindex (défilement clavier du tableau) -->
  <div class="overflow-x-auto rounded-card border border-border-subtle bg-card" tabindex="0" role="region" aria-label="Chaînes suivies">
    <table class="w-full text-right text-xs tabular-nums">
      <thead class="text-fg-muted">
        <tr>
          <th scope="col" class="p-3 text-left font-semibold">Chaîne</th>
          <th scope="col" class="p-3 font-semibold">Vidéos relevées</th>
          <th scope="col" class="p-3 font-semibold">Vues gagnées</th>
          <th scope="col" class="p-3 font-semibold">Vitesse cumulée</th>
          <th scope="col" class="p-3 text-left font-semibold">Meilleure vidéo</th>
          <th scope="col" class="p-3 font-semibold">Dernière publication</th>
        </tr>
      </thead>
      <tbody>
        {#each montrees as c (c.auteur)}
          <tr class="border-t border-border-subtle hover:bg-card-hover">
            <th scope="row" class="p-3 text-left font-normal">
              <a class="inline-flex items-center gap-2 text-link hover:underline" target="_blank" rel="noopener noreferrer" href={'https://www.tiktok.com/@' + c.auteur}>
                <span class="text-fg-muted">{etiquetteLangue(c.langue)}</span>@{c.auteur}<ExternalLink size={14} aria-hidden="true" />
              </a>
            </th>
            <td class="p-3">{c.videos}</td>
            <td class="p-3"><div class="grid justify-items-center"><Sparkline points={courbes.get(c.auteur) ?? []} /></div></td>
            <td class="p-3 font-semibold">{c.videos ? vitesseTexte({ vitesse: c.vitesse, approx: false }) : '—'}</td>
            <td class="p-3 text-left">
              {#if c.meilleure}
                <a class="text-link hover:underline" target="_blank" rel="noopener noreferrer" href={lienVideo(c.meilleure)}>{vitesseTexte(c.meilleure)} · {nombre(c.meilleure.vues)} vues</a>
              {:else}—{/if}
            </td>
            <td class="p-3">{c.derniere === null ? 'Aucune dans le relevé' : `il y a ${ageTexte(c.derniere)}`}</td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
{:else}
  <p>Aucune chaîne trouvée. Change de langue ou efface la recherche.</p>
{/if}
<p class={hint}>Vitesse cumulée : vues par heure gagnées par toutes les vidéos relevées de la chaîne. La courbe ajoute les vues gagnées par ses vidéos gardées depuis 30 jours.</p>
