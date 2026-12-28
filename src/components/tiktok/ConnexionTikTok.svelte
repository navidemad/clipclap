<script lang="ts">
import Copy from '@lucide/svelte/icons/copy';
import { rangementCle } from '@/lib/accounts';
import { compteTikTok } from '@/lib/compteTikTokEtat.svelte';
import { toast } from '@/lib/feedback.svelte';
import { card, field, hint, label } from '../ui';
import Button from '../ui/Button.svelte';
import Notice from '../ui/Notice.svelte';

// TikTok exige une clé d'app. ClipClap n'a pas de serveur pour en protéger une commune : chacun crée la sienne, en mode test.
let { onfini, onretour }: { onfini?: () => void; onretour?: () => void } = $props();
const REDIRECTION = 'http://127.0.0.1:*/callback/';
let cle = $state('');
let secret = $state('');
const complet = $derived(!!cle.trim() && !!secret.trim());
const attente = $derived(compteTikTok.occupe === 'connexion');
async function connecter() {
  if (!(await compteTikTok.connecter(cle.trim(), secret.trim()))) return;
  // La page ne garde pas la clé une fois chiffrée par le bureau.
  cle = secret = '';
  onfini?.();
}
async function copier() {
  try {
    await navigator.clipboard.writeText(REDIRECTION);
    toast('Adresse copiée.');
  } catch {
    toast('Copie impossible. Sélectionne l’adresse et copie-la.');
  }
}
</script>

<section class="{card} grid grid-cols-2 items-start gap-sections" aria-labelledby="tTikTok">
  <div class="grid gap-sections">
    <div class="grid gap-2">
      <h2 id="tTikTok" class="text-xl font-semibold">Suis ton compte TikTok</h2>
      <p class="text-fg-muted">ClipClap relève tes abonnés et les vues de tes vidéos publiques, puis te dit où tu en es des 10&nbsp;000&nbsp;abonnés et des 100&nbsp;000&nbsp;vues sur 30&nbsp;jours. Il lit ton compte, il n’y publie rien.</p>
    </div>
    <div class="grid gap-controle rounded-control bg-input p-3 text-sm">
      <h3 class="font-semibold">C’est facultatif</h3>
      <p>Tu peux créer tes films et les publier sans relier ton compte. Pour le relier, il te faut&nbsp;:</p>
      <ul class="grid list-disc gap-1 pl-5">
        <li>un compte développeur TikTok, à créer à l’étape&nbsp;1&nbsp;;</li>
        <li>l’adresse d’un site à toi, demandée à l’étape&nbsp;4.</li>
      </ul>
      <p>Sans site, laisse cette page de côté&nbsp;: tes chiffres restent visibles dans TikTok.</p>
    </div>
    <div class="grid gap-bloc">
      <h3 class="font-semibold">Crée ta clé, une seule fois</h3>
      <ol class="grid list-decimal gap-3 pl-5 text-sm">
        <li>Crée un compte sur <a class="text-link underline" href="https://developers.tiktok.com/signup" target="_blank" rel="noopener noreferrer">TikTok for Developers</a>.</li>
        <li>Dans «&nbsp;Manage apps&nbsp;», clique sur «&nbsp;Connect an app&nbsp;». Garde le type «&nbsp;Other&nbsp;» et choisis un nom unique, par exemple «&nbsp;ClipClap&nbsp;» suivi du nom de ta chaîne.</li>
        <li>En haut de la page de l’app, passe sur «&nbsp;Sandbox&nbsp;», puis clique sur «&nbsp;Create Sandbox&nbsp;». Ce mode test évite la validation de TikTok.</li>
        <li>Remplis la présentation de l’app. TikTok demande l’adresse d’un site à toi&nbsp;: elle convient aussi pour «&nbsp;Terms of Service URL&nbsp;» et «&nbsp;Privacy Policy URL&nbsp;». Dans «&nbsp;Platforms&nbsp;», choisis «&nbsp;Desktop&nbsp;».</li>
        <li>Dans «&nbsp;Products&nbsp;», ajoute «&nbsp;Login Kit&nbsp;» et colle cette adresse dans «&nbsp;Redirect URI&nbsp;»&nbsp;:
          <span class="mt-2 flex items-center gap-2"><code class="min-w-0 rounded-sm bg-sunk px-2 py-1 font-mono text-xs select-all">{REDIRECTION}</code>
          <Button size="sm" class="shrink-0" aria-label="Copier l’adresse de redirection" onclick={copier}><Copy size={14} aria-hidden="true" />Copier</Button></span>
        </li>
        <li>Dans «&nbsp;Scopes&nbsp;», ajoute <code class="font-mono text-xs">user.info.stats</code> et <code class="font-mono text-xs">video.list</code>. Clique sur «&nbsp;Apply changes&nbsp;».</li>
        <li>Dans «&nbsp;Sandbox settings&nbsp;», sous «&nbsp;Target users&nbsp;», ajoute ton compte TikTok. TikTok peut mettre jusqu’à une heure à l’afficher.</li>
      </ol>
    </div>
  </div>
  <form class="grid gap-4" onsubmit={(e) => { e.preventDefault(); if (complet && !compteTikTok.occupe) void connecter(); }}>
    <h3 class="font-semibold">Colle ta clé</h3>
    <p class="text-sm">Copie les deux valeurs de la partie «&nbsp;Credentials&nbsp;» de ta sandbox.</p>
    <label class={label}>Client key
      <input type="text" class="{field} font-mono font-normal" autocomplete="off" spellcheck="false" disabled={attente} bind:value={cle} />
    </label>
    <label class={label}>Client secret
      <input type="password" class="{field} font-mono font-normal" autocomplete="off" aria-describedby="rangementTikTok" disabled={attente} bind:value={secret} />
    </label>
    <p id="rangementTikTok" class={hint}>{rangementCle()}</p>
    <div class="flex flex-wrap items-center gap-2">
      <Button variant="primary" type="submit" loading={attente} disabled={!complet} title={complet ? undefined : 'Colle d’abord les deux valeurs'}>Connecter mon compte TikTok</Button>
      {#if attente}<Button variant="ghost" onclick={() => compteTikTok.annuler()}>Annuler</Button>
      {:else if onretour}<Button variant="ghost" onclick={onretour}>Garder l’ancienne clé</Button>{/if}
    </div>
    <p class="text-sm empty:hidden" role="status">{attente ? 'Accepte l’accès sur la page de TikTok, dans ton navigateur. ClipClap attend ta réponse.' : ''}</p>
    {#if compteTikTok.erreur}<Notice tone="danger" title="Compte non connecté">{compteTikTok.erreur}</Notice>{/if}
  </form>
</section>
