<script lang="ts">
import { verdict } from '@/lib/analyseTikTok';
import type { AnalyseTikTok } from '@/lib/platform/tiktok';
import { pastille } from '../ui';

// Le résultat d'une vidéo face aux autres du compte, en un mot et un signe.
let { analyse }: { analyse?: AnalyseTikTok } = $props();
const styles = {
  haut: { texte: '↑ Au-dessus', classe: `${pastille} bg-success-soft text-success` },
  bas: { texte: '↓ En dessous', classe: `${pastille} bg-warning-soft text-warning` },
  mitige: { texte: '↕ Contrastée', classe: `${pastille} bg-info-soft text-info` },
  normal: { texte: '= Habituelle', classe: `${pastille} bg-raised text-fg-muted` },
};
const resultat = $derived(verdict(analyse));
</script>

{#if resultat}<span class={styles[resultat].classe}>{styles[resultat].texte}</span>
{:else}<span class="text-xs text-fg-muted">Pas encore</span>{/if}
