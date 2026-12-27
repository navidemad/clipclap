<script lang="ts">
import { TENDANCES, type Tendance } from '@/lib/radar';
import { pastille } from '../ui';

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

<span class="{pastille} border {tons[t.ton]}">
  <span aria-hidden="true">{t.symbole}</span>{t.mot}
</span>
