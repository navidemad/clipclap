<script lang="ts">
import { TENDANCES, type Tendance } from '@/lib/radar';

// Symbole et mot portent le sens, la couleur ne fait que le souligner (DESIGN.md, « Tendance du Radar »).
const tons = {
  success: 'bg-success-soft text-success text-xs border-transparent',
  info: 'bg-info-soft text-info text-xs border-transparent',
  warning: 'bg-warning-soft text-warning text-xs border-transparent',
  neutre: 'border-border-strong text-fg-muted',
};
let { tendance }: { tendance: Tendance } = $props();
const t = $derived(TENDANCES[tendance]);
</script>

<span class="inline-flex w-fit items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-semibold whitespace-nowrap {tons[t.ton]}">
  <span aria-hidden="true">{t.symbole}</span>{t.mot}
</span>
