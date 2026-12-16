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
{#if problems.length > 1 || (problems.length === 1 && !problems[0].state.pendingResult)}
  <details open={!production.running} class="rounded-control border border-danger bg-card px-4 py-3" aria-label="À régler">
    <summary class="cursor-pointer text-sm font-semibold text-danger">À régler ({problems.length})</summary>
    <ul class="mt-3 divide-y divide-border-strong">
      {#each problems as { job: j, state: s, waiting } (j.id)}
        {@const fix = s.st === 'err' && (!s.pendingResult || production.st(j).request) ? remedies(s.err ?? '', production.service(j), s.pendingResult)[0] : undefined}
        {@const wait = fix?.action === 'retry' ? production.blockedJob(j) : undefined}
        {@const inactive = (fix?.action === 'collect' || fix?.action === 'retry') && production.running}
        <li class="flex items-center gap-3 py-3 text-sm first:pt-0 last:pb-0">
          <span class="grid min-w-0 grow gap-1 [overflow-wrap:anywhere]">
            <b>{j.label}{s.st === 'blocked' ? ' · Bloquée' : ''}</b>
            <span class="text-fg">{s.err || 'La tâche a échoué. Relance-la pour réessayer.'}</span>
            {#if inactive || wait}<span id="wait-{j.id}">{inactive?'Attends la fin de la production.':wait}</span>{/if}
            {#if waiting.length}
              <span class="text-xs text-fg-muted">En attente · {waiting.map((w) => w.label).join(', ')}</span>
            {/if}
          </span>
          <!-- Le geste qui règle la cause, sur la ligne : pas besoin d'ouvrir la scène pour le trouver -->
          {#if fix}
            <Button
              size="sm" class="shrink-0"
              disabled={inactive || !!wait} aria-describedby={inactive || wait ? `wait-${j.id}` : undefined} aria-label="{fix.short ?? fix.label} · {j.label}"
              title={fix.action === 'collect' && production.running ? 'Une production est en cours : attends la fin, ou clique sur Arrêter' : fix.label}
              onclick={() => applyRemedy(j, fix)}>{fix.short ?? fix.label}</Button>
          {/if}
          <Button variant="ghost" size="sm" class="shrink-0" aria-label="Voir · {j.label}" onclick={() => onshow(j)}>Voir</Button>
        </li>
      {/each}
    </ul>
  </details>
{/if}
</div>
