<script lang="ts">
import { onMount, tick } from 'svelte';
import { rangementCle } from '@/lib/accounts';
import type { Pont } from '@/lib/platform/contrat';
import { cause } from '@/lib/platform/electron';
import { field, hint, label } from './ui';
import Button from './ui/Button.svelte';

let { service, onchange }: { service: NonNullable<Pont['higgsfield']>; onchange?: (cle: boolean) => void } = $props();
let cle = $state<boolean>();
let modifier = $state(false);
let confirmer = $state(false);
let valeur = $state('');
let occupe = $state<'enregistrer' | 'lire' | 'supprimer'>();
let message = $state('');
let erreur = $state('');
let racine: HTMLElement;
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
  agir('lire', async () => {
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
    racine.focus();
    return 'Clé vérifiée et enregistrée sur cet ordinateur.';
  });
const supprimer = () =>
  agir('supprimer', async () => {
    await service.oublier();
    cle = false;
    confirmer = false;
    onchange?.(false);
    await tick();
    racine.focus();
    return 'Clé supprimée de cet ordinateur. Elle reste active chez Higgsfield tant que tu ne la révoques pas dans la console.';
  });
</script>

<div class="grid gap-3" tabindex="-1" bind:this={racine}>
  <p class="text-sm text-fg-muted">La même clé ouvre Happy Wan et Magi 2. Ils se paient à la seconde de vidéo sur ton compte Higgsfield, en plus de tes abonnements. Magi 2 demande en plus une offre Enterprise. Enregistrer ta clé ne lance aucune vidéo.</p>
  {#if saisie}
    <form class="grid gap-3" onsubmit={(e) => { e.preventDefault(); if (complet && !occupe) void enregistrer(); }}>
      <ol class="grid list-decimal gap-1 pl-5 text-sm">
        <li>Ouvre la <a class="text-link underline" href="https://console.higgsfield.ai" target="_blank" rel="noopener noreferrer">console Higgsfield</a> et connecte-toi. Tes vidéos utilisent le crédit de ce compte.</li>
        <li>Crées-y une clé API. Copie tout de suite ses deux parties, l’identifiant et le secret.</li>
        <li>Colle-les ici, réunies par deux-points, sans espace.</li>
      </ol>
      <label class={label}>Clé API
        <input type="password" class="{field} font-mono font-normal" autocomplete="off" aria-describedby="formeCle" bind:value={valeur} />
      </label>
      <p id="formeCle" class={hint}>Sous la forme identifiant:secret. {rangementCle()}</p>
      <div class="flex flex-wrap items-center gap-2">
        <Button size="sm" type="submit" loading={occupe === 'enregistrer'} disabled={!complet} title={complet ? undefined : 'Colle d’abord la clé'}>
          {occupe === 'enregistrer' ? 'Vérification…' : 'Vérifier et enregistrer la clé'}
        </Button>
        {#if modifier}<Button size="sm" variant="ghost" disabled={!!occupe} onclick={() => { modifier = false; valeur = ''; erreur = ''; }}>Garder l’ancienne clé</Button>{/if}
      </div>
    </form>
  {:else if cle}
    <dl class="grid gap-2 text-sm">
      <div><dt class="font-semibold">Où est ta clé ?</dt><dd>{rangementCle()}</dd></div>
      <div><dt class="font-semibold">Pour la changer</dt><dd>Crée une nouvelle clé dans la <a class="text-link underline" href="https://console.higgsfield.ai" target="_blank" rel="noopener noreferrer">console Higgsfield</a>, puis colle-la avec le bouton Remplacer la clé. Désactive ensuite l’ancienne dans la console.</dd></div>
    </dl>
    <div class="flex flex-wrap items-center gap-2">
      {#if confirmer}
        <Button size="sm" variant="danger" loading={occupe === 'supprimer'} onclick={supprimer}>Confirmer la suppression</Button>
        <Button size="sm" variant="ghost" disabled={!!occupe} onclick={() => { confirmer = false; }}>Garder la clé</Button>
      {:else}
        <Button size="sm" disabled={!!occupe} onclick={() => { modifier = true; message = ''; erreur = ''; }}>Remplacer la clé</Button>
        <Button size="sm" variant="danger-ghost" disabled={!!occupe} onclick={() => { confirmer = true; message = ''; erreur = ''; }}>Supprimer la clé</Button>
      {/if}
    </div>
  {/if}
  <p class="text-sm empty:hidden" role="status">{message}</p>
  {#if erreur}<p class="text-sm text-danger" role="alert">{erreur}</p>{/if}
  {#if cle === undefined && erreur}<div><Button size="sm" onclick={lire}>Réessayer</Button></div>{/if}
</div>
