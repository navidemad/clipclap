<script lang="ts">
import { creneaux, JOURS, type Ligne, nombre, TRANCHES } from '@/lib/radar';
import { hint, sectionHead } from '../ui';

// Quand les vidéos suivies démarrent le mieux. Chaque case écrit sa valeur : l'intensité n'est qu'un repère.
let { lignes, langue }: { lignes: Ligne[]; langue: string } = $props();
const grille = $derived(creneaux(lignes));
const max = $derived(Math.max(1, ...grille.flat().map((c) => c.vitesse ?? 0)));
const compte = $derived(lignes.filter((l) => l.heures >= 6 && l.moyenne !== null).length);
const fond = (v: number | null) => {
  if (v === null) return 'border border-dashed border-border-subtle text-fg-muted';
  const r = v / max;
  return r >= 1
    ? 'bg-accent font-semibold text-on-accent'
    : r >= 0.66
      ? 'bg-accent/40 text-fg'
      : r >= 0.33
        ? 'bg-accent/25 text-fg'
        : 'bg-accent/10 text-fg';
};
const court = (v: number) =>
  v >= 1000 ? `${(v / 1000).toLocaleString('fr-FR', { maximumFractionDigits: v < 10000 ? 1 : 0 })} k` : nombre(v);
const meilleur = $derived(grille.flat().reduce((m, c) => ((c.vitesse ?? -1) > (m.vitesse ?? -1) ? c : m)));
</script>

<section aria-labelledby="radarCreneaux" class="grid gap-3">
  <div class={sectionHead}>
    <h2 id="radarCreneaux" class="text-lg font-semibold">Quand publier{langue ? ` en ${langue}` : ''}</h2>
    <p class={hint}>Vitesse médiane depuis la publication, par jour et heure de publication (heure de cet ordinateur). {compte} vidéos de plus de 6 h.</p>
  </div>
  <table class="w-full max-w-[860px] border-separate [border-spacing:4px] text-center text-xs tabular-nums">
    <thead><tr><td></td>{#each TRANCHES as t (t)}<th scope="col" class="font-normal text-fg-muted">{t}</th>{/each}</tr></thead>
    <tbody>
      {#each grille as jour, j (JOURS[j])}
        <tr>
          <th scope="row" class="w-12 text-left font-normal text-fg-muted">{JOURS[j]}</th>
          {#each jour as c (c.tranche)}
            <td class="h-9 rounded-md {fond(c.vitesse)}" title="{c.videos} vidéo{c.videos > 1 ? 's' : ''}">
              {c.vitesse === null ? (c.videos ? '·' : '') : court(c.vitesse)}<span class="sr-only">{c.vitesse === null ? ` ${c.videos} vidéo, trop peu pour conclure` : ` vues par heure, ${c.videos} vidéos`}</span>
            </td>
          {/each}
        </tr>
      {/each}
    </tbody>
  </table>
  <p class={hint}>
    {#if meilleur.vitesse !== null}Meilleur créneau : {JOURS[meilleur.jour]} {TRANCHES[meilleur.tranche]}–{(meilleur.tranche + 1) * 4} h, environ {court(meilleur.vitesse)} vues/h.{/if}
    Une case vide ou pointée compte moins de deux vidéos. Ces chiffres décrivent les chaînes suivies : ils ne prouvent pas qu’un horaire fait le succès.
  </p>
</section>
