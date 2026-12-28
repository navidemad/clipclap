<script lang="ts">
import Copy from '@lucide/svelte/icons/copy';
import { commandeGrok } from '@/lib/accounts';
import { toast } from '@/lib/feedback.svelte';
import { modKey, os } from '@/lib/platform';
import { segment, segmentGroup } from './ui';
import Button from './ui/Button.svelte';
import Notice from './ui/Notice.svelte';

// Grok bloque toute vidéo tant que son partage des données est refusé, et lui seul peut changer ce réglage.
/** Le contrôle du compte échoue tant que ce réglage bloque : un compte prêt l’a donc déjà changé. */
let { pret = false }: { pret?: boolean } = $props();
const systemes = [
  ['mac', 'Mac'],
  ['windows', 'Windows'],
] as const;
// Ouvert sur l’ordinateur du créateur. L’autre onglet sert à qui prépare un second poste.
let systeme = $state<'mac' | 'windows'>(os === 'windows' ? 'windows' : 'mac');
const terminal = $derived(systeme === 'windows' ? 'Windows PowerShell' : 'Terminal');
const recherche = $derived(systeme === 'windows' ? 'le menu Démarrer' : `Spotlight (${modKey('mac')} + Espace)`);
let echec = $state(false);
async function copier(texte: string) {
  try {
    await navigator.clipboard.writeText(texte);
    echec = false;
    toast('Commande copiée');
  } catch {
    echec = true;
  }
}
</script>

{#snippet commande(texte: string, nom: string)}
  <div class="mt-1 flex items-center gap-2 rounded-md bg-sunk p-2">
    <code class="min-w-0 grow font-mono text-xs wrap-anywhere select-all">{texte}</code>
    <Button size="sm" class="shrink-0" aria-label="Copier {nom}" onclick={() => copier(texte)}><Copy size={14} aria-hidden="true" />Copier</Button>
  </div>
{/snippet}

<div class="grid grid-cols-1 gap-3">
  {#if pret}
    <p>C’est déjà fait : Grok peut créer tes vidéos. Il a donc le droit de conserver tes textes et tes images, et de s’en servir pour s’entraîner. Pour lui retirer ce droit, suis ces étapes. Il ne pourra plus créer de vidéo.</p>
  {:else}
    <p>Grok refuse de créer une vidéo tant qu’il n’a pas le droit de conserver ce que tu lui envoies. Ce réglage se change une seule fois, dans Grok Build.</p>
    <Notice tone="warning" title="À savoir avant de commencer">Si tu suis ces étapes, Grok peut garder tes textes et tes images, et s’en servir pour s’entraîner. Si tu ne veux pas, choisis Happy Wan dans « Animer ».</Notice>
  {/if}
  <div class="{segmentGroup} justify-self-start" role="group" aria-label="Étapes pour ton ordinateur">
    {#each systemes as [cle, nom] (cle)}
      <button type="button" class={segment} aria-pressed={systeme === cle} onclick={() => (systeme = cle)}>{nom}</button>
    {/each}
  </div>
  <ol class="grid list-decimal grid-cols-1 gap-3 pl-5">
    {#if !pret}<li>Si ton compte n’est pas encore connecté, clique sur «&nbsp;Connecter&nbsp;Grok&nbsp;».</li>{/if}
    <li>Ouvre {terminal} depuis {recherche}, colle cette commande, puis appuie sur Entrée. Grok Build s’ouvre.{@render commande(commandeGrok(systeme), 'la commande qui ouvre Grok')}</li>
    <li>Dans Grok Build, écris cette commande, puis appuie sur Entrée.{@render commande('/privacy', '/privacy')}</li>
    <li>Sur la ligne « Coding data, retention, and training », choisis <strong>{pret ? 'Opt out' : 'Opt in'}</strong>.</li>
    <li>Ferme la fenêtre et reviens ici. Vérifie Grok avec le bouton de cette carte ou son menu « … ».</li>
  </ol>
  {#if systeme === 'windows'}
    <p class="text-fg-muted">Ces étapes suivent la documentation de Grok. Elles n’ont pas encore été essayées sur un PC Windows.</p>
  {/if}
  {#if echec}<p role="alert" class="text-danger">Copie automatique impossible. Sélectionne la commande, puis copie-la avec {modKey()} + C.</p>{/if}
  {#if !pret}
    <p class="text-fg-muted">La ligne affiche ZDR ou Admin managed ? Le choix revient à l’administrateur de ton équipe. Connecte un compte personnel ou choisis un autre moteur.</p>
  {/if}
</div>
