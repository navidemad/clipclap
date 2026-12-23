<script lang="ts">
import { jauge } from '@/lib/radarTendances';

// Le trait marque l'habitude de la chaîne ; la barre part à droite quand on la dépasse, à gauche sinon. Le chiffre reste écrit à côté.
let { fois }: { fois: number } = $props();
const n = $derived(jauge(fois));
</script>

<svg width="64" height="12" viewBox="0 0 64 12" aria-hidden="true" class="shrink-0">
  <rect x="0" y="4" width="64" height="4" rx="2" class="fill-sunk" />
  <rect x={n < 0 ? 32 + n * 32 : 32} y="3" width={Math.abs(n) * 32} height="6" rx="2" class={n < 0 ? 'fill-warning' : 'fill-success'} />
  <rect x="31" y="0" width="2" height="12" class="fill-fg-muted" />
</svg>
