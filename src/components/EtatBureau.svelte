<script lang="ts">
import type { Espace } from '@/lib/platform/contrat';
import { card } from './ui';

let {
  espace,
  prets,
  bloques,
  ouvrir,
}: { espace: Promise<Espace>; prets: boolean; bloques: { key: string; title: string }[]; ouvrir: (cle: string) => void } = $props();
function taille(n: number) {
  if (n < 1000) return n + ' o';
  const format = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 });
  if (n < 1e6) return format.format(n / 1e3) + ' ko';
  if (n < 1e9) return format.format(n / 1e6) + ' Mo';
  return format.format(n / 1e9) + ' Go';
}
</script>

<section class="{card} grid gap-3" aria-labelledby="titreBureau">
  <h2 class="text-lg font-semibold" id="titreBureau">Sur cet ordinateur</h2>
  {#await espace}
    <p class="text-sm text-fg-muted">Vérification de l’espace disponible…</p>
  {:then disque}
    <dl class="grid grid-cols-3 gap-3 text-sm">
      {#each [['Espace libre',taille(disque.libre)],['Médias originaux',taille(disque.originaux)],['Outils du Studio',prets?'Prêts':'À vérifier']] as ligne (ligne[0])}
        <div class="grid gap-1"><dt class="text-fg-muted">{ligne[0]}</dt><dd class="font-semibold tabular-nums">{ligne[1]}</dd></div>
      {/each}
    </dl>
    <p class="text-xs text-fg-muted">Le cache du navigateur ({taille(disque.cache)}) peut se recréer. Garde tes originaux et sauvegarde tes projets avant de libérer de l’espace.</p>
  {:catch}
    <p class="text-sm text-fg-muted">Vérifie l’espace libre dans les réglages de ton ordinateur.</p>
  {/await}
  {#if bloques.length}
    <div class="grid justify-items-start gap-1">
      <p class="text-sm font-semibold">Productions à vérifier</p>
      {#each bloques as film (film.key)}
        <button class="max-w-full truncate text-left text-sm text-link hover:underline" onclick={()=>ouvrir(film.key)}>Ouvrir {film.title}</button>
      {/each}
    </div>
  {/if}
</section>
