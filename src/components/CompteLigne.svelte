<script lang="ts">
import Clapperboard from '@lucide/svelte/icons/clapperboard';
import Image from '@lucide/svelte/icons/image';
import KeyRound from '@lucide/svelte/icons/key-round';
import Pencil from '@lucide/svelte/icons/pencil';
import Plug from '@lucide/svelte/icons/plug';
import RefreshCw from '@lucide/svelte/icons/refresh-cw';
import type { Conn } from '@/lib/production.svelte';
import type { Status } from '@/lib/states';
import { estHiggsfield, type Site, siteName } from '@/lib/tabs';
import Button from './ui/Button.svelte';
import StatusBadge from './ui/StatusBadge.svelte';

// Un compte, son rôle dans le film et ses deux gestes. Le parent sait comment connecter et vérifier.
let {
  site,
  role,
  usage,
  etat,
  id,
  facultatif = false,
  message = '',
  bloque,
  onconnecter,
  onverifier,
}: {
  site: Site;
  role: string;
  usage: string;
  etat: Conn;
  /** Cible du focus quand une erreur renvoie vers ce compte. */
  id?: string;
  /** Un service inutile avec les choix actuels ne s’affiche jamais comme un problème. */
  facultatif?: boolean;
  message?: string;
  /** Pourquoi les deux boutons attendent. */
  bloque?: string;
  onconnecter?: () => void;
  onverifier?: () => void;
} = $props();
const nom = $derived(siteName(site));
// Le pictogramme montre ce que le service apporte au film, pas la marque.
const Picto = $derived(site === 'claude' ? Pencil : site === 'gpt' ? Image : Clapperboard);
const etats: Record<Conn, [Status, string]> = {
  ok: ['ready', 'Prêt'],
  checking: ['running', 'Vérification…'],
  bad: ['blocked', 'À connecter'],
  unknown: ['pending', 'À vérifier'],
};
const [status, label] = $derived<[Status, string]>(facultatif && etat === 'bad' ? ['pending', 'Non connecté'] : etats[etat]);
</script>

<li class="flex items-center gap-3 rounded-control border border-border-subtle p-3">
  <span class="grid size-10 shrink-0 place-items-center rounded-control bg-accent/12 text-link"><Picto size={20} aria-hidden="true" /></span>
  <div class="grid min-w-0 grow gap-1">
    <div class="flex items-center gap-2">
      <h3 class="font-semibold">{nom}</h3>
      <span class="text-sm text-fg-muted">{role}</span>
    </div>
    <p class="text-sm text-fg-muted">{usage}</p>
    <p class="text-sm empty:hidden" role="status">{message}</p>
  </div>
  <StatusBadge {status} {label} size="md" />
  {#if onconnecter}<Button size="sm" {id} disabled={!!bloque} title={bloque} onclick={onconnecter}>{#if estHiggsfield(site)}<KeyRound size={14} aria-hidden="true" />Gérer ma clé{:else}<Plug size={14} aria-hidden="true" />Connecter {nom}{/if}</Button>{/if}
  {#if onverifier}<Button size="sm" disabled={!!bloque} title={bloque} onclick={onverifier}><RefreshCw size={14} aria-hidden="true" />Vérifier {nom}</Button>{/if}
</li>
