<script lang="ts">
import CircleCheck from '@lucide/svelte/icons/circle-check';
import CircleDashed from '@lucide/svelte/icons/circle-dashed';
import CircleX from '@lucide/svelte/icons/circle-x';
import RefreshCw from '@lucide/svelte/icons/refresh-cw';
import { accountsSummary } from '@/lib/accounts';
import type { Conn } from '@/lib/production.svelte';
import { type Site, siteName } from '@/lib/tabs';

import { tooltip } from './tooltip';
import Button from './ui/Button.svelte';

// `compact` : dans le rail, l’icône au-dessus du libellé ; sa forme change avec l’état et le mot reste dans le nom et l’infobulle.
let {
  conn,
  oncheck,
  onaccount,
  compact = false,
}: { onaccount?: (site: Site) => void; conn: Record<Site, Conn>; oncheck: () => void; compact?: boolean } = $props();
const checking = $derived(Object.values(conn).includes('checking'));
const active: Site[] = ['gpt', 'grok'];
const states: Record<Conn, [string, string, string]> = {
  unknown: ['Non vérifié', 'Le compte sera vérifié au lancement.', 'border border-fg-muted'],
  checking: ['Vérif…', 'Vérification en cours.', 'bg-info'],
  ok: ['Prêt', 'Connecté et prêt à recevoir ta demande.', 'bg-success'],
  bad: ['À reconnecter', 'Consulte Dépannage, puis vérifie à nouveau.', 'bg-danger'],
};
const summary = $derived(accountsSummary(active.map((site) => conn[site])));
const Icon = $derived({ ok: CircleCheck, bad: CircleX, checking: RefreshCw, unknown: CircleDashed }[summary.tone]);
const color = $derived({ ok: 'text-success', bad: 'text-danger', checking: 'text-info', unknown: 'text-fg-muted' }[summary.tone]);
const panelId = $props.id();
let panel: HTMLElement;

const unknown = $derived(active.find((s) => conn[s] === 'unknown'));
const label = $derived(unknown && active.some((s) => conn[s] === 'ok') ? siteName(unknown) + ' à vérifier' : summary.label);
function place(button: HTMLButtonElement) {
  const box = button.getBoundingClientRect();
  // Dans le rail, le panneau s’ouvre à droite du bouton, calé sur son bas : il ne sort pas de l’écran.
  // Sa hauteur n’est connue qu’une fois ouvert : on l’ancre par le bas plutôt que de la deviner.
  panel.style.left = compact ? `${box.right + 16}px` : `${Math.min(box.left, window.innerWidth - 248)}px`;
  panel.style.top = compact ? 'auto' : `${box.bottom + 6}px`;
  panel.style.bottom = compact ? `${window.innerHeight - box.bottom}px` : 'auto';
}
const name = $derived(`Comptes · ${label === 'Comptes' ? 'Non vérifiés' : label}`);
</script>

<section class={compact ? '' : 'min-w-0 flex-1'} aria-label="Comptes">
  {#if compact}
    <div use:tooltip={name} data-tip-right>
      <Button variant="ghost" size="rail" aria-label={name} popovertarget={panelId} onclick={(e) => place(e.currentTarget)}>
        <Icon size={22} class="shrink-0 {color} {summary.tone === 'checking' ? 'animate-spin' : ''}" aria-hidden="true" />Comptes
      </Button>
    </div>
  {:else}
    <Button variant="ghost" size="sm" align="start" fullWidth aria-label={name} popovertarget={panelId} onclick={(e) => place(e.currentTarget)}>
      <Icon size={16} class="shrink-0 {color} {summary.tone === 'checking' ? 'animate-spin' : ''}" aria-hidden="true" />{label}
    </Button>
  {/if}
  <div bind:this={panel} id={panelId} popover="auto" class="floating-menu {compact ? 'origin-bottom-left' : 'origin-top-left'} fixed inset-auto m-0 w-58 rounded-card border border-border-strong bg-raised px-3 py-2.5 text-fg shadow-lg">
    <div class="grid gap-2">
      <div class="flex items-center justify-between">
        <h2 class="text-xs font-medium uppercase tracking-wider text-fg-subtle">Comptes</h2>
        <Button variant="ghost" size="sm" aria-label="Vérifier les comptes" title={checking ? 'Vérification en cours' : 'Vérifier les comptes'} disabled={checking} onclick={oncheck}>
          <RefreshCw size={16} class={checking ? 'animate-spin' : ''} aria-hidden="true" />
        </Button>
      </div>
      <div class="grid">
        {#each active as site (site)}
          {@const name=siteName(site)}
          {@const [label, detail, dot] = states[conn[site]]}
          <div use:tooltip={detail} data-tip-right>
            <Button variant="ghost" size="sm" align="start" fullWidth aria-label="{name} · {label} · Aide à la connexion" onclick={() => { panel.hidePopover(); if (onaccount) onaccount(site); else oncheck(); }}>
              <span class="size-2 shrink-0 rounded-full {dot}"></span>{name}
              <span class="ml-auto text-fg-muted">{label}</span>
            </Button>
          </div>
        {/each}
      </div>
    </div>
  </div>
</section>
