<script lang="ts">
import { onDestroy } from 'svelte';
import { dialogueCheck } from '@/lib/dialogueCheck';
import type { Scene } from '@/lib/parse';
import { production } from '@/lib/production.svelte';
import { btn, btnSm } from './ui';

let { scenes, pending = false }: { scenes: Pick<Scene, 'vid' | 'dur' | 'n'>[]; pending?: boolean } = $props();
const rows = $derived(scenes.map(dialogueCheck));
const warnings = $derived(rows.filter((r) => r.issues.length).length);
let controller = $state<AbortController>();
let message = $state('');
onDestroy(() => controller?.abort());
async function align() {
  controller = new AbortController();
  try {
    message = (await production.alignFilm(controller.signal, (text) => (message = text))) ?? 'Termine l’opération en cours puis réessaie.';
  } finally {
    controller = undefined;
  }
}
</script>
<details class="rounded-control bg-input p-3 text-sm">
  <summary class="cursor-pointer font-semibold">Rythme des dialogues · <span class:text-warning={warnings>0}>{warnings ? warnings+(warnings===1?' scène':' scènes')+' à vérifier' : '✓ Aucun écart détecté'}</span></summary>
  <p class="mt-2 text-xs text-fg-muted">Repères pour un dialogue rapide. Si besoin, corrige le texte avant de produire les vidéos. Les pauses volontaires sont possibles.</p>
  {#each rows as row (row.n)}
    <div class="mt-3 grid grid-cols-[150px_1fr] gap-3">
      <strong>Scène {row.n} · {row.dur} s<br/>{row.count} mots</strong>
      <div class="min-w-0 [overflow-wrap:anywhere]">
        {#each row.issues as issue (issue)}<p class="text-warning">{issue}</p>{/each}
        <p class="text-fg-muted">{row.lines.join(' / ')}</p>
      </div>
    </div>
  {/each}
</details>
{#if pending||controller||message}
  <div class="flex flex-wrap items-center gap-3 text-xs text-fg-muted">
    {#if controller}
      <button class="{btn} {btnSm}" onclick={()=>controller?.abort()}>Arrêter l’écoute</button>
    {:else if pending}
      <button class="{btn} {btnSm}" disabled={production.running} title={production.running?'Attends la fin de la production.':undefined} onclick={align}>Caler les sous-titres du film</button>
      Whisper écoute les vidéos en français et garde les temps déjà enregistrés. Le premier essai télécharge le modèle.
    {/if}
    <span role="status">{message}</span>
  </div>
{/if}
