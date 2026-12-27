<script lang="ts">
import Clapperboard from '@lucide/svelte/icons/clapperboard';
import Image from '@lucide/svelte/icons/image';
import KeyRound from '@lucide/svelte/icons/key-round';
import Pencil from '@lucide/svelte/icons/pencil';
import Plug from '@lucide/svelte/icons/plug';
import RefreshCw from '@lucide/svelte/icons/refresh-cw';
import { type Snippet, tick } from 'svelte';
import { type Conn, etatCompte, type Raison } from '@/lib/accounts';
import type { Mesure } from '@/lib/quota';
import { estHiggsfield, type Site, siteName } from '@/lib/tabs';
import QuotaCompte from './QuotaCompte.svelte';
import ActionMenu from './ui/ActionMenu.svelte';
import Button from './ui/Button.svelte';
import StatusBadge from './ui/StatusBadge.svelte';

// Un compte, son rôle dans le film et le seul geste utile. Le parent sait comment connecter et vérifier.
let {
  site,
  role,
  usage,
  etat,
  raison,
  consigne,
  id,
  facultatif = false,
  principal = false,
  bloque,
  onconnecter,
  onverifier,
  note,
  quota,
  repli,
}: {
  site: Site;
  role: string;
  usage: string;
  etat: Conn;
  /** Erreur du dernier contrôle, traduite ici en conseil. */
  raison?: Raison;
  /** Suite d’une connexion en cours. Elle passe avant le conseil. */
  consigne?: string;
  /** Cible du focus quand une erreur renvoie vers ce compte. */
  id?: string;
  /** Un service inutile avec les choix actuels ne s’affiche jamais comme un problème. */
  facultatif?: boolean;
  /** Le prochain geste de l’écran : un seul bouton en dégradé. */
  principal?: boolean;
  /** Pourquoi les commandes attendent. */
  bloque?: string;
  onconnecter?: () => void;
  onverifier?: () => void;
  note?: Snippet;
  /** Quota restant, relevé par le dernier contrôle réussi. */
  quota?: Mesure[];
  /** Réglage propre à ce service, replié sous la ligne. */
  repli?: { id: string; titre: string; contenu: Snippet };
} = $props();
const nom = $derived(siteName(site));
// Le pictogramme montre ce que le service apporte au film, pas la marque.
const Picto = $derived(site === 'claude' ? Pencil : site === 'gpt' ? Image : Clapperboard);
const vu = $derived(etatCompte(site, etat, raison, facultatif));
const message = $derived(etat === 'bad' || etat === 'unknown' ? consigne || vu.message : vu.message);
const item = 'flex items-center gap-2 rounded-sm px-3 py-2 text-left text-xs hover:bg-card-hover disabled:text-disabled-fg';
let ouvert = $state(false);
let ligne: HTMLLIElement;
async function deplier() {
  ouvert = true;
  await tick();
  (ligne.querySelector<HTMLElement>('details input') ?? ligne.querySelector('summary'))?.focus();
}
</script>

<li bind:this={ligne} class="grid gap-2 rounded-control border border-border-subtle p-3">
  <div class="flex items-center gap-3">
    <span class="grid size-10 shrink-0 place-items-center rounded-control bg-accent/12 text-link"><Picto size={20} aria-hidden="true" /></span>
    <div class="grid min-w-0 grow gap-1">
      <div class="flex items-center gap-2">
        <h3 {id} tabindex="-1" class="font-semibold">{nom}</h3>
        <span class="text-sm text-fg-muted">{role}</span>
        <StatusBadge status={vu.status} label={vu.label} />
      </div>
      <p class="text-sm text-fg-muted">{usage}</p>
      <p class="text-sm empty:hidden" role="status">{message}</p>
      {@render note?.()}
      {#if quota}<QuotaCompte {nom} mesures={quota} />
      {:else if estHiggsfield(site) && etat === 'ok'}<p class="text-sm">Higgsfield ne donne pas ton solde à ClipClap. <a class="text-link underline" href="https://console.higgsfield.ai" target="_blank" rel="noopener noreferrer">Voir mon solde chez Higgsfield</a></p>{/if}
    </div>
    {#if onconnecter && onverifier && etat !== 'checking'}
      {#if vu.geste === 'cle'}
        <Button size="sm" variant={principal ? 'primary' : 'secondary'} onclick={deplier}><KeyRound size={14} aria-hidden="true" />{raison && raison.code !== 'cle_absente' ? 'Corriger ma clé' : 'Ajouter ma clé'}</Button>
      {:else if vu.geste === 'reessayer'}
        <Button size="sm" variant={principal ? 'primary' : 'secondary'} disabled={!!bloque} title={bloque} aria-label="Réessayer {nom}" onclick={onverifier}><RefreshCw size={14} aria-hidden="true" />Réessayer</Button>
      {:else if vu.geste}
        <Button size="sm" variant={principal ? 'primary' : 'secondary'} disabled={!!bloque} title={bloque} onclick={onconnecter}><Plug size={14} aria-hidden="true" />Connecter {nom}</Button>
      {/if}
      <ActionMenu label={nom}>
        {#if vu.geste !== 'reessayer'}
          <button type="button" role="menuitem" tabindex="-1" class={item} disabled={!!bloque} title={bloque} onclick={onverifier}><RefreshCw size={16} aria-hidden="true" />Vérifier {nom}</button>
        {/if}
        {#if estHiggsfield(site)}
          {#if vu.geste !== 'cle'}<button type="button" role="menuitem" tabindex="-1" class={item} onclick={deplier}><KeyRound size={16} aria-hidden="true" />Gérer ma clé</button>{/if}
        {:else if vu.geste !== 'connecter'}
          <button type="button" role="menuitem" tabindex="-1" class={item} disabled={!!bloque} title={bloque} onclick={onconnecter}><Plug size={16} aria-hidden="true" />Reconnecter {nom}</button>
        {/if}
      </ActionMenu>
    {/if}
  </div>
  {#if repli}
    <details bind:open={ouvert} class="ml-10 pl-bloc text-sm">
      <summary id={repli.id} class="w-fit cursor-pointer text-link">{repli.titre}</summary>
      <div class="mt-2">{@render repli.contenu()}</div>
    </details>
  {/if}
</li>
