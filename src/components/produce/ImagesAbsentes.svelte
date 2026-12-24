<script lang="ts">
import { production } from '@/lib/production.svelte';
import Notice from '../ui/Notice.svelte';

// Images réutilisées par le scénario sans être créées par lui : à fournir avant de produire.
let { absent }: { absent: string[] } = $props();
</script>

{#if absent.length}
  <Notice tone="danger" title="Il manque {absent.length > 1 ? 'des images' : 'une image'}">
    <p>{absent.map(production.refLabel).join(', ')}. Ce scénario les réutilise sans les recréer. Importe d'abord la partie précédente, ou ajoute l'image avec
    « Remplacer par un fichier » sur une tâche qui en a besoin.</p>
  </Notice>
{/if}
