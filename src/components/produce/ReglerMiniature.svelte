<script lang="ts">
import { production } from '@/lib/production.svelte';
import ThumbnailEditor from '../ThumbnailEditor.svelte';

// Le bouton qui ouvre les réglages de la miniature du film, avec ses planches et ses images prêtes.
const mini = $derived(production.producer('mini'));
</script>

{#if production.thumbnail}
{#key production.pkg?.id}
  <ThumbnailEditor choix={production.propositions.length > 0} initial={production.thumbnail} sheets={production.jobs.filter((j) => j.group === 'char')} onsave={(value) => production.setThumbnail(value)}
    scenes={production.jobs.filter((j) => j.group === 'scene' && j.kind === 'image' && production.ready[j.out]).map((j) => ({ key: production.full(j.out), label: j.label }))}
    missing={!mini} ready={production.ready.mini} actuelle={production.urls.mini}
    serie={production.state.affiche ? { cle: production.full('affiche'), titre: production.state.affiche } : undefined}
    reason={production.running ? 'Attends la fin de la production.' : production.jobs.some((j) => j.group === 'mini' && production.awaitingResult(j)) ? 'Récupère d’abord la miniature.' : undefined} />
{/key}
{/if}
