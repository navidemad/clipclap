<script lang="ts">
import KeyRound from '@lucide/svelte/icons/key-round';
import { onMount, tick } from 'svelte';
import type { Pont } from '@/lib/platform/contrat';
import { cause } from '@/lib/platform/electron';
import { card, field, hint, label } from './ui';
import Button from './ui/Button.svelte';

let { service, onchange }: { service: NonNullable<Pont['higgsfield']>; onchange?: (cle: boolean) => void } = $props();
let cle = $state<boolean>();
let modifier = $state(false);
let confirmer = $state(false);
let valeur = $state('');
let occupe = $state<'enregistrer' | 'verifier' | 'supprimer'>();
let message = $state('');
let erreur = $state('');
let titre: HTMLElement;
const saisie = $derived(cle === false || modifier);
const complet = $derived(!!valeur.trim());

async function agir(action: NonNullable<typeof occupe>, faire: () => Promise<string>) {
  occupe = action;
  message = '';
  erreur = '';
  try {
    message = await faire();
  } catch (e) {
    erreur = cause(e).message;
  }
  occupe = undefined;
}
const lire = () =>
  agir('verifier', async () => {
    cle = (await service.etat()).cle;
    return '';
  });
onMount(lire);

const enregistrer = () =>
  agir('enregistrer', async () => {
    await service.enregistrer(valeur.trim());
    // La page ne garde pas la clé une fois chiffrée par le bureau.
    valeur = '';
    cle = true;
    modifier = false;
    onchange?.(true);
    await tick();
    titre.focus();
    return 'Clé vérifiée et enregistrée sur cet ordinateur.';
  });
const verifier = () =>
  agir('verifier', async () => {
    await service.estimer(6, 'wan', '720p');
    return 'Clé vérifiée. Aucune vidéo n’a été créée.';
  });
const supprimer = () =>
  agir('supprimer', async () => {
    await service.oublier();
    cle = false;
    confirmer = false;
    onchange?.(false);
    await tick();
    titre.focus();
    return 'Clé supprimée de cet ordinateur. Elle reste active chez Higgsfield tant que tu ne la révoques pas dans la console.';
  });
</script>

<section class="{card} grid gap-3" aria-labelledby="tHiggsfield">
  <h2 id="tHiggsfield" tabindex="-1" bind:this={titre} class="flex items-center gap-2 text-lg font-semibold"><KeyRound size={20} class="shrink-0 text-link" aria-hidden="true" />Vidéos avec Higgsfield</h2>
  <p class="text-sm text-fg-muted">Happy Wan et Magi 2 créent des vidéos avec le son. Ils se paient à la seconde de vidéo sur ton compte Higgsfield, en plus de tes abonnements. Magi 2 demande en plus une offre Enterprise. Enregistrer ta clé ne lance aucune vidéo.</p>
  {#if saisie}
    <form class="grid gap-3" onsubmit={(e) => { e.preventDefault(); if (complet && !occupe) void enregistrer(); }}>
      <p class="text-sm">Crée une clé API dans la <a class="text-link underline" href="https://console.higgsfield.ai" target="_blank" rel="noopener noreferrer">console Higgsfield</a>, puis colle-la ici en entier.</p>
      <label class={label}>Clé API
        <input type="password" class="{field} font-mono font-normal" autocomplete="off" aria-describedby="formeCle" bind:value={valeur} />
      </label>
      <p id="formeCle" class={hint}>Sous la forme identifiant:secret. Si la console te donne deux parties, réunis-les avec deux-points, sans espace.</p>
      <div class="flex flex-wrap items-center gap-3">
        <Button size="sm" type="submit" loading={occupe === 'enregistrer'} disabled={!complet} title={complet ? undefined : 'Colle d’abord la clé'}>
          {occupe === 'enregistrer' ? 'Vérification…' : 'Vérifier et enregistrer la clé'}
        </Button>
        {#if modifier}<Button size="sm" variant="ghost" disabled={!!occupe} onclick={() => { modifier = false; valeur = ''; erreur = ''; }}>Garder l’ancienne clé</Button>{/if}
        <span class={hint}>Le Studio la chiffre sur cet ordinateur. Elle ne rejoint pas tes sauvegardes.</span>
      </div>
    </form>
  {:else if cle}
    <div class="flex flex-wrap items-center gap-2">
      <p class="grow text-sm">Une clé est enregistrée sur cet ordinateur.</p>
      {#if confirmer}
        <Button size="sm" variant="danger" loading={occupe === 'supprimer'} onclick={supprimer}>Confirmer la suppression</Button>
        <Button size="sm" variant="ghost" disabled={!!occupe} onclick={() => { confirmer = false; }}>Garder la clé</Button>
      {:else}
        <Button size="sm" loading={occupe === 'verifier'} onclick={verifier}>Vérifier la clé</Button>
        <Button size="sm" disabled={!!occupe} onclick={() => { modifier = true; message = ''; erreur = ''; }}>Remplacer la clé</Button>
        <Button size="sm" variant="danger-ghost" disabled={!!occupe} onclick={() => { confirmer = true; message = ''; erreur = ''; }}>Supprimer la clé</Button>
      {/if}
    </div>
  {/if}
  <p class="text-sm" role="status">{message}</p>
  {#if erreur}<p class="text-sm text-danger" role="alert">{erreur}</p>{/if}
  {#if cle === undefined && erreur}<div><Button size="sm" onclick={lire}>Réessayer</Button></div>{/if}
</section>
