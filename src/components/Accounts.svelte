<script lang="ts">
import CircleCheck from '@lucide/svelte/icons/circle-check';
import CircleDashed from '@lucide/svelte/icons/circle-dashed';
import CircleX from '@lucide/svelte/icons/circle-x';
import RefreshCw from '@lucide/svelte/icons/refresh-cw';
import { accountsSummary } from '@/lib/accounts';
import type { Conn } from '@/lib/production.svelte';
import { settings, storyWriter } from '@/lib/settings.svelte';
import { type Site, siteName } from '@/lib/tabs';

import { tooltip } from './tooltip';
import Button from './ui/Button.svelte';

let { conn, oncheck, disabled = false }: { conn: Record<Site, Conn>; oncheck: () => void; disabled?: boolean } = $props();
const checking = $derived(Object.values(conn).includes('checking'));
const active = $derived<Site[]>([...(storyWriter() === 'claude' ? (['claude'] as const) : []), 'gpt', settings.moteurVideo]);
const states: Record<Conn, [string, string, string]> = {
  unknown: ['Non vérifié', 'Le compte sera vérifié au lancement.', 'border border-fg-muted'],
  checking: ['Vérif…', 'Vérification en cours.', 'bg-info'],
  ok: ['Prêt', 'Connecté et prêt à recevoir ta demande.', 'bg-success'],
  bad: ['À reconnecter', 'Reconnecte ce compte, puis vérifie à nouveau.', 'bg-danger'],
};
const summary = $derived(accountsSummary(active.map((site) => conn[site])));
const Icon = $derived({ ok: CircleCheck, bad: CircleX, checking: RefreshCw, unknown: CircleDashed }[summary.tone]);
const color = $derived({ ok: 'text-success', bad: 'text-danger', checking: 'text-info', unknown: 'text-fg-muted' }[summary.tone]);
</script>

<div class="flex flex-wrap items-center gap-4">
  <span class="flex items-center gap-2 text-sm font-medium" aria-live="polite">
    <Icon size={18} class="{color} {summary.tone === 'checking' ? 'animate-spin' : ''}" aria-hidden="true" />
    {summary.tone === 'unknown' ? 'Vérification à faire' : summary.label}
  </span>
  {#each active as site (site)}
    {@const [label, detail, dot] = states[conn[site]]}
    <span use:tooltip={detail} data-tip-right class="flex items-center gap-2 text-sm text-fg-muted">
      <span class="size-2 rounded-full {dot}"></span>{siteName(site)} · {label}
    </span>
  {/each}
  <Button class="ml-auto" size="sm" disabled={checking || disabled} title={disabled ? 'Disponible une fois les outils installés' : undefined} onclick={oncheck}>
    Vérifier les comptes
  </Button>
</div>
