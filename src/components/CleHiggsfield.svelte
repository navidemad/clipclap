<script lang="ts">
import { onMount, tick } from 'svelte';
import type { Pont } from '@/lib/platform/contrat';
import { cause } from '@/lib/platform/electron';
import { card, field, hint, label } from './ui';
import Button from './ui/Button.svelte';

let { service }: { service: NonNullable<Pont['higgsfield']> } = $props();
let cle = $state<boolean>();
let modifier = $state(false);
let confirmer = $state(false);
let id = $state('');
let secret = $state('');
let occupe = $state<'enregistrer' | 'verifier' | 'supprimer'>();
let message = $state('');
let erreur = $state('');
let titre: HTMLElement;
const saisie = $derived(cle === false || modifier);
const complet = $derived(!!id.trim() && !!secret.trim());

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
    await service.enregistrer(id.trim(), secret.trim());
    // La page ne garde pas la clé une fois chiffrée par le bureau.
    id = '';
    secret = '';
    cle = true;
    modifier = false;
    await tick();
    titre.focus();
    return 'Clé vérifiée et enregistrée sur cet ordinateur.';
  });
const verifier = () =>
  agir('verifier', async () => {
    await service.estimer(6);
    return 'Clé vérifiée. Aucune vidéo n’a été créée.';
  });
const supprimer = () =>
  agir('supprimer', async () => {
    await service.oublier();
    cle = false;
    confirmer = false;
    await tick();
    titre.focus();
    return 'Clé supprimée de cet ordinateur. Elle reste active chez Higgsfield tant que tu ne la révoques pas dans la console.';
  });
</script>

<section class="{card} grid gap-3" aria-labelledby="tHiggsfield">
  <h2 id="tHiggsfield" tabindex="-1" bind:this={titre} class="text-lg font-semibold">Magi 2 avec Higgsfield</h2>
  <p class="text-sm text-fg-muted">Magi 2 crée des vidéos avec le son. Il se paie à la seconde de vidéo sur ton compte Higgsfield, en plus de tes abonnements. Enregistrer ta clé ne lance aucune vidéo.</p>
  {#if saisie}
    <form class="grid gap-3" onsubmit={(e) => { e.preventDefault(); if (complet && !occupe) void enregistrer(); }}>
      <p class="text-sm">Crée une clé API dans la <a class="text-link underline" href="https://console.higgsfield.ai" target="_blank" rel="noopener noreferrer">console Higgsfield</a>, puis colle ses deux parties ici.</p>
      <div class="grid grid-cols-2 gap-4">
        <label class={label}>Identifiant de la clé
          <input class="{field} font-mono font-normal" autocomplete="off" spellcheck="false" bind:value={id} />
        </label>
        <label class={label}>Secret de la clé
          <input type="password" class="{field} font-mono font-normal" autocomplete="off" bind:value={secret} />
        </label>
      </div>
      <div class="flex flex-wrap items-center gap-3">
        <Button size="sm" type="submit" loading={occupe === 'enregistrer'} disabled={!complet} title={complet ? undefined : 'Colle d’abord l’identifiant et le secret'}>
          {occupe === 'enregistrer' ? 'Vérification…' : 'Vérifier et enregistrer la clé'}
        </Button>
        {#if modifier}<Button size="sm" variant="ghost" disabled={!!occupe} onclick={() => { modifier = false; id = ''; secret = ''; erreur = ''; }}>Garder l’ancienne clé</Button>{/if}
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
