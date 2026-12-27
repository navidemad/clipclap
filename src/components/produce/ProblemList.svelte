<script lang="ts">
import { desktop } from '@/lib/bureau.svelte';
import { codeTache } from '@/lib/erreurs';
import { type Job, production } from '@/lib/production.svelte';
import { type problemGroups, recoveryLabel, remedies } from '@/lib/refs';
import { applyRemedy } from '@/lib/remedy';
import { estHiggsfield, serviceMessage } from '@/lib/tabs';
import Button from '../ui/Button.svelte';
import ModifierScene from './ModifierScene.svelte';

// Tâches en échec ou bloquées, une ligne par cause, avec le geste qui la règle.
let { problems, late, onshow }: { late?: Job; problems: ReturnType<typeof problemGroups<Job>>; onshow: (job: Job) => void } = $props();
</script>


{#if problems.length > 1 || (problems.length === 1 && !problems[0].state.pendingResult)}
  <details open={!production.running} class="rounded-control border border-danger bg-card px-4 py-3" aria-label="À régler">
    <summary class="cursor-pointer text-sm font-semibold text-danger">À régler ({problems.length})</summary>
    <ul class="mt-3 divide-y divide-border-strong">
      {#each problems as { job: j, state: s, waiting } (j.id)}
        {const site = $derived(production.site(j))}
        {const agent = $derived(site === 'gpt' ? 'codex' : 'grok')}
        {const verified = $derived(production.conn[site] === 'ok')}
        {const fixed = $derived(verified && codeTache(s) === 'connexion' && !s.pendingResult)}
        {const inHeader = $derived(j.id === late?.id)}
        {const fix = $derived(!inHeader && s.st === 'err' && (!s.pendingResult || production.st(j).request) ? remedies(codeTache(s), production.service(j), s.pendingResult, verified)[0] : undefined)}
        {const wait = $derived(fix?.action === 'retry' ? production.blockedJob(j) : undefined)}
        {const inactive = $derived((fix?.action === 'collect' || fix?.action === 'retry') && production.running)}
        <li class="grid gap-2 py-3 text-sm first:pt-0 last:pb-0">
          <span class="grid min-w-0 gap-1 [overflow-wrap:anywhere]">
            <b>{j.label}{s.st === 'blocked' ? ' · Bloquée' : ''}</b>
            <span class="text-fg">{inHeader ? 'Résultat en attente' : fixed ? 'Compte vérifié. La tâche reste à reprendre.' : serviceMessage(s.err ?? '') || 'La tâche a échoué. Relance-la pour réessayer.'}</span>
            {#if fix?.action === 'connect'}
              <span class="text-xs text-fg-muted">{desktop.instructions[agent] || 'Déjà reconnecté ? Vérifie ton compte avant de réessayer.'}</span>
            {/if}
            {#if fix?.action==='retry'}<span class="text-xs text-fg-muted" id="retryCost-{j.id}">{estHiggsfield(site) ? `Payant avec ${production.service(j)}. Le prix s’affiche avant l’envoi.` : `1 génération sur ${production.service(j)}`}</span>{/if}
            {#if inactive || wait}<span id="wait-{j.id}">{inactive?'Attends la fin de la production.':wait}</span>{/if}
            {#if waiting.length}
              <span class="text-xs text-fg-muted">En attente · {waiting.map((w) => w.label).join(', ')}</span>
            {/if}
          </span>
          <!-- Le geste qui règle la cause suit le texte qui l’explique, sans traverser l’écran. -->
          <div class="flex flex-wrap items-center gap-controle">
          <!-- La miniature se corrige par ses réglages. Sans prompt écrit, il n’y a rien à modifier. -->
          {#if fix?.action === 'retry' && !inactive && j.group !== 'mini' && (j.kind === 'image' || !estHiggsfield(site) || production.state.magi?.[j.n ?? 0])}
            {#key j}<ModifierScene job={j} />{/key}
          {/if}
          {#if fix?.action === 'connect'}
            {const checking = $derived(Object.values(production.conn).includes('checking'))}
            <Button size="sm" aria-label="{checking ? 'Vérification…' : 'Vérifier ' + production.service(j)} · {j.label}" disabled={checking} title={checking ? 'Vérification en cours' : undefined} onclick={async () => { delete desktop.instructions[agent]; await production.checkConnections(site); if (production.conn[site]==='bad') desktop.instructions[agent]='Vérification impossible. Consulte le journal ou reconnecte ton compte.'; }}>
              {checking ? 'Vérification…' : 'Vérifier ' + production.service(j)}
            </Button>
          {/if}
          {#if fix}
            {const retryScene = $derived(fix.action === 'retry' && j.n)}
            {const label = $derived(retryScene ? (j.kind === 'image' ? 'Réessayer l’image ' : 'Réessayer la vidéo ') + j.n
              : fix.action === 'collect' ? recoveryLabel(j.kind,production.st(j).collectionFailed) : fix.short ?? fix.label)}
            <Button
              id={fix.action === 'collect' ? `recover-${j.id}` : undefined} size="sm" class="shrink-0"
              disabled={inactive || !!wait} aria-describedby={inactive || wait ? `wait-${j.id}` : fix.action==="retry"?`retryCost-${j.id}`:undefined} aria-label={retryScene ? undefined : `${label} · ${j.label}`}
              title={fix.action === 'collect' && production.running ? 'Une production est en cours : attends la fin, ou clique sur Arrêter' : fix.label}
              onclick={() => applyRemedy(j, fix)}>{label}</Button>
          {/if}
          <Button variant="ghost" size="sm" class="shrink-0" aria-label="{j.n ? 'Voir la scène' : 'Voir'} · {j.label}" onclick={() => onshow(j)}>{j.n ? 'Voir la scène' : 'Voir'}</Button>
          </div>
        </li>
      {/each}
    </ul>
  </details>
{/if}
