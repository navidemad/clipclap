<script lang="ts">
import Clapperboard from '@lucide/svelte/icons/clapperboard';
import ExternalLink from '@lucide/svelte/icons/external-link';
import Image from '@lucide/svelte/icons/image';
import KeyRound from '@lucide/svelte/icons/key-round';
import Pencil from '@lucide/svelte/icons/pencil';
import Plug from '@lucide/svelte/icons/plug';
import RefreshCw from '@lucide/svelte/icons/refresh-cw';
import Unplug from '@lucide/svelte/icons/unplug';
import { type Snippet, tick } from 'svelte';
import { type Conn, type Etape, etatCompte, type Raison } from '@/lib/accounts';
import { prixCredits } from '@/lib/bilan';
import type { Mesure } from '@/lib/quota';
import { estHiggsfield, nomCompte, type Site, siteName } from '@/lib/tabs';
import QuotaCompte from './QuotaCompte.svelte';
import { lienIcone, segment, segmentGroup } from './ui';
import ActionMenu from './ui/ActionMenu.svelte';
import Button from './ui/Button.svelte';
import StatusBadge from './ui/StatusBadge.svelte';

// Une étape du film, le service choisi pour elle et le seul geste utile. Le parent sait comment connecter et vérifier.
let {
  etape,
  site,
  usage,
  etat,
  raison,
  consigne,
  id,
  choix = [],
  onchoisir,
  partage = false,
  principal = false,
  bloque,
  onconnecter,
  onverifier,
  ondeconnecter,
  quota,
  credits,
  repli,
  deplie = false,
}: {
  /** Absente : le service ne sert à aucune étape avec les choix actuels, et ne s’affiche jamais comme un problème. */
  etape?: Pick<Etape, 'cle' | 'titre' | 'portee'>;
  site: Site;
  usage: string;
  etat: Conn;
  /** Erreur du dernier contrôle, traduite ici en conseil. */
  raison?: Raison;
  /** Suite d’une connexion en cours. Elle passe avant le conseil. */
  consigne?: string;
  /** Cible du focus quand une erreur renvoie vers ce compte. */
  id?: string;
  /** Services possibles pour cette étape. */
  choix?: readonly Site[];
  onchoisir?: (site: Site) => void;
  /** Le même compte sert déjà à l’étape d’avant : ses commandes restent là-bas. */
  partage?: boolean;
  /** Le prochain geste de l’écran : un seul bouton en dégradé. */
  principal?: boolean;
  /** Pourquoi les commandes attendent. */
  bloque?: string;
  onconnecter?: () => void;
  onverifier?: () => void;
  /** Seulement pour un compte que ClipClap peut oublier lui-même. */
  ondeconnecter?: () => void;
  /** Quota restant, relevé par le dernier contrôle réussi. */
  quota?: Mesure[];
  /** Crédits restants d’un compte payé à l’unité. */
  credits?: number;
  /** Réglage propre à ce service, replié sous la carte. */
  repli?: { id: string; titre: string; contenu: Snippet };
  /** Le réglage replié est justement ce qui bloque : l’ouvrir d’office. */
  deplie?: boolean;
} = $props();
const nom = $derived(siteName(site));
// Seedance se relie avec un compte Dreamina : les commandes portent le nom du compte.
const compte = $derived(nomCompte(site));
const pictos = { ecrire: Pencil, dessiner: Image, animer: Clapperboard };
const Picto = $derived(etape && pictos[etape.cle]);
const vu = $derived(etatCompte(site, etat, raison, !etape));
const message = $derived(etat === 'bad' || etat === 'unknown' ? consigne || vu.message : vu.message);
const variant = $derived(principal ? 'primary' : 'secondary');
const item = 'flex items-center gap-2 rounded-sm px-3 py-2 text-left text-xs hover:bg-card-hover disabled:text-disabled-fg';
// Deux étages : un contrôle du compte qui laisse `deplie` inchangé ne referme pas ce que l’utilisateur a ouvert.
const office = $derived(deplie);
let ouvert = $derived(office);
// Un compte relié mais sans la bonne offre se quitte aussi : se reconnecter rendrait le même, sans rien demander.
const quittable = $derived(!!ondeconnecter && (etat === 'ok' || (etat === 'bad' && raison?.code === 'abonnement')));
let carte: HTMLLIElement;
async function deplier() {
  ouvert = true;
  await tick();
  (carte.querySelector<HTMLElement>('details input') ?? carte.querySelector('summary'))?.focus();
}
</script>

<li bind:this={carte} class="flex min-w-0 flex-col gap-bloc rounded-control border border-border-subtle p-4">
  <div class="flex min-h-8 items-center gap-2">
    <svelte:element this={etape ? 'h3' : 'h4'} {id} tabindex="-1" class="flex items-center gap-2 text-lg font-semibold">
      {#if Picto}<Picto size={20} class="shrink-0 text-link" aria-hidden="true" />{/if}{etape?.titre ?? nom}
    </svelte:element>
    <StatusBadge status={vu.status} label={vu.label} />
    {#if !partage && onconnecter && onverifier && etat !== 'checking'}
      <div class="ml-auto">
        <ActionMenu label={compte}>
          {#if vu.geste !== 'reessayer'}
            <button type="button" role="menuitem" tabindex="-1" class={item} disabled={!!bloque} title={bloque} onclick={onverifier}><RefreshCw size={16} aria-hidden="true" />Vérifier {compte}</button>
          {/if}
          {#if estHiggsfield(site)}
            {#if vu.geste !== 'cle'}<button type="button" role="menuitem" tabindex="-1" class={item} onclick={deplier}><KeyRound size={16} aria-hidden="true" />Gérer ma clé Higgsfield</button>{/if}
          {:else if vu.geste !== 'connecter' && !quittable}
            <button type="button" role="menuitem" tabindex="-1" class={item} disabled={!!bloque} title={bloque} onclick={onconnecter}><Plug size={16} aria-hidden="true" />Reconnecter {compte}</button>
          {/if}
          {#if quittable}<button type="button" role="menuitem" tabindex="-1" class={item} onclick={ondeconnecter}><Unplug size={16} aria-hidden="true" />Déconnecter {compte}</button>{/if}
        </ActionMenu>
      </div>
    {/if}
  </div>
  {#if etape}
    {#if choix.length > 1}
      <div class="flex flex-wrap items-center gap-x-bloc gap-y-1">
        <div class={segmentGroup} role="group" aria-label="Service pour {etape.titre.toLowerCase()}">
          {#each choix as s (s)}
            <button type="button" class={segment} aria-pressed={s === site} onclick={() => onchoisir?.(s)}>{siteName(s)}</button>
          {/each}
        </div>
        {#if etape.portee}<p class="text-xs">{etape.portee}</p>{/if}
      </div>
    {:else}
      <p class="flex min-h-10 items-center text-sm text-fg-muted">Toujours avec {nom}</p>
    {/if}
  {/if}
  <p class="text-sm text-fg-muted">{usage}</p>
  {#if partage}
    <p class="text-sm">Le même compte {nom} que pour écrire.</p>
  {:else}
    <p class="text-sm empty:hidden" role="status">{message}</p>
    <!-- Juste sous son texte : le quota et les réglages repliés viennent après. -->
    {#if onconnecter && onverifier && etat !== 'checking' && vu.geste && !(ouvert && vu.geste === 'cle')}
      <div>
        {#if vu.geste === 'cle'}
          <Button {variant} onclick={deplier}><KeyRound size={16} aria-hidden="true" />{raison && raison.code !== 'cle_absente' ? 'Corriger ma clé' : 'Ajouter ma clé'}</Button>
        {:else if vu.geste === 'reessayer'}
          <Button {variant} disabled={!!bloque} title={bloque} aria-label="Réessayer {compte}" onclick={onverifier}><RefreshCw size={16} aria-hidden="true" />Réessayer</Button>
        {:else}
          <Button {variant} disabled={!!bloque} title={bloque} onclick={onconnecter}><Plug size={16} aria-hidden="true" />Connecter {compte}</Button>
        {/if}
      </div>
    {/if}
    {#if quota}<QuotaCompte {nom} mesures={quota} />
    {:else if credits !== undefined && etat === 'ok'}<p class="text-sm tabular-nums">{prixCredits(credits)} sur ton compte Dreamina</p>
    {:else if estHiggsfield(site) && etat === 'ok'}<a class="{lienIcone} w-fit text-sm text-link" href="https://console.higgsfield.ai" target="_blank" rel="noopener noreferrer" title="Higgsfield ne donne pas ton solde à ClipClap"><ExternalLink size={16} aria-hidden="true" />Voir mon solde chez Higgsfield</a>{/if}
    {#if repli}
      <details bind:open={ouvert} class="text-sm">
        <summary id={repli.id} class="w-fit cursor-pointer text-link">{repli.titre}</summary>
        <div class="mt-2">{@render repli.contenu()}</div>
      </details>
    {/if}
  {/if}
</li>
