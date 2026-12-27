<script lang="ts">
import { dialogueCheck } from '@/lib/dialogueCheck';
import type { Scene } from '@/lib/parse';
import DialogueEditor from './DialogueEditor.svelte';

// Le rythme de chaque scène, avec toutes ses remarques et la correction à la main. Ouvert depuis « Régler moi-même » (`AlerteRythme`).
let { scenes, demo = false }: { demo?: boolean; scenes: Pick<Scene, 'vid' | 'dur' | 'n'>[] } = $props();
</script>

<div class="grid gap-cartes">
  {#each scenes as scene (scene.n)}
    {const row = $derived(dialogueCheck(scene))}
    <div class="flex gap-bloc text-sm">
      <strong class="w-36 shrink-0">Scène {row.n} · {row.dur} s<br/>{row.silent ? 'Sans parole' : row.count+' mots'}</strong>
      <div class="min-w-0 [overflow-wrap:anywhere]">
        {#each row.issues as issue (issue)}<p class="text-warning">{issue}</p>{/each}
        <p class="text-fg-muted">{row.lines.join(' / ')}</p>
        {#if row.lines.length}<DialogueEditor {scene} {demo}/>{/if}
      </div>
    </div>
  {/each}
</div>
