<script lang="ts">
import { type Job, production } from '@/lib/production.svelte';
import { type problemGroups, remedies } from '@/lib/refs';
import { applyRemedy } from '@/lib/remedy';
import Button from '../ui/Button.svelte';

// Tâches en échec ou bloquées, une ligne par cause, avec le geste qui la règle.
let { problems, onshow }: { problems: ReturnType<typeof problemGroups<Job>>; onshow: (job: Job) => void } = $props();
</script>

<!-- Région toujours présente : un échec qui arrive pendant la production est annoncé -->
<div class="contents" aria-live="polite">
{#if problems.length > 1}
  <details class="rounded-card border border-border-subtle border-l-4 border-l-danger bg-card px-5 py-3" aria-label="À régler">
    <summary class="cursor-pointer text-sm font-semibold text-danger">À régler ({problems.length})</summary>
    <ul class="mt-3 divide-y divide-border-strong">
      {#each problems as { job: j, state: s, waiting } (j.id)}
        {@const fix = s.st === 'err' && s.err ? remedies(s.err, production.service(j), !!production.st(j).request && s.pendingResult)[0] : undefined}
        <li class="flex items-center gap-3 py-3 text-sm first:pt-0 last:pb-0">
          <span class="grid min-w-0 grow gap-1 [overflow-wrap:anywhere]">
            <b>{j.label}{s.st === 'blocked' ? ' · Bloquée' : ''}</b>
            <span class="text-fg-muted">{s.err || 'La tâche a échoué. Relance-la pour réessayer.'}</span>
            {#if waiting.length}
              <span class="text-xs text-fg-muted">En attente · {waiting.map((w) => w.label).join(', ')}</span>
            {/if}
          </span>
          <!-- Le geste qui règle la cause, sur la ligne : pas besoin d'ouvrir la scène pour le trouver -->
          {#if fix}
            <Button
              size="sm" class="shrink-0"
              disabled={fix.action === 'collect' && production.running}
              title={fix.action === 'collect' && production.running ? 'Une production est en cours : attends la fin, ou clique sur Arrêter' : fix.label}
              onclick={() => applyRemedy(j, fix)}>{fix.short ?? fix.label}</Button>
          {/if}
          <Button variant="ghost" size="sm" class="shrink-0" onclick={() => onshow(j)}>Voir</Button>
        </li>
      {/each}
    </ul>
  </details>
{/if}
</div>
