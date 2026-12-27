<script lang="ts">
import { toast } from '@/lib/feedback.svelte';
import { buildSrt } from '@/lib/parse';
import { montageSteps, os } from '@/lib/platform';
import type { EtatMontage } from '@/lib/platform/montage';
import { production } from '@/lib/production.svelte';
import { card } from '../ui';
import Button from '../ui/Button.svelte';
import Notice from '../ui/Notice.svelte';

// Tout en bas de l’export : la sortie de secours quand ClipClap ne peut pas créer le MP4 lui-même.
let { rendu, outLabel }: { rendu?: EtatMontage; outLabel: string } = $props();
const montage = window.studio?.montage;
// Sans outil de montage, ces étapes sont la seule façon de finir le film.
let ouvert = $state(!montage);
const echec = $derived(!!rendu?.erreur || !!production.montageError);
// Un échec l’ouvre. Relancer ne le referme pas sous les yeux de celui qui suit les étapes.
$effect(() => {
  if (echec) ouvert = true;
});
const enCours = $derived(!!production.progress.montage || !!rendu?.etape);
const prets = $derived(!!production.state.exported && !production.montageError && !enCours);
let issue = $state('');
let showSrt = $state(false);
async function findScript(copy: boolean) {
  issue = '';
  const script = production.state.script;
  if (!script) return;
  try {
    const command = await window.studio.telechargements.script(script.id, script.relative, copy);
    if (!copy) return;
    if (!command) {
      issue = 'Utilise les étapes manuelles ci-dessous.';
      return;
    }
    await navigator.clipboard.writeText(command);
    toast('Commande copiée. Colle-la dans le Terminal et appuie sur Entrée.');
  } catch {
    issue = 'Commande indisponible. Prépare à nouveau le montage ou suis les étapes manuelles.';
  }
}
</script>

{#snippet exporter()}<Button size="sm" disabled={production.running || enCours} title={production.running || enCours ? 'Attends la fin de l’opération en cours.' : undefined} onclick={()=>production.exportMontage()}>Exporter les fichiers pour un montage manuel</Button>{/snippet}

<!-- Sans outil de montage, l’en-tête d’étape propose déjà cet export : la ligne attend qu’il y ait des étapes à suivre. -->
{#if montage || production.state.exported || production.montageError}
<details bind:open={ouvert}>
  <summary class="w-fit cursor-pointer text-xs text-fg-muted">Une autre façon de monter le film</summary>
  <section aria-label="Montage manuel" class="{card} mt-2 grid gap-bloc">
    {#if !prets}
      <p class="text-sm">ClipClap prépare les vidéos, les sous-titres et un script. Tu assembles ensuite le film toi-même avec FFmpeg.</p>
      <div>{@render exporter()}</div>
    {:else}
      <h2 id="tMontage" class="text-lg font-semibold">Assemble ton film sur ton ordinateur</h2>
      <div class="flex flex-wrap gap-2">{@render exporter()}
        <Button size="sm" onclick={()=>showSrt=!showSrt}>{showSrt?'Masquer':'Afficher'} sous-titres.srt</Button></div>
      {#if showSrt}
    <!-- svelte-ignore a11y_no_noninteractive_tabindex (défilement clavier) -->
    <pre role="region" aria-label="Sous-titres SRT" tabindex="0" class="max-h-52 overflow-auto whitespace-pre-wrap text-xs">{buildSrt(production.timeline)||'Aucun sous-titre.'}</pre>{/if}
      <p class="text-sm text-fg-muted">Les fichiers sont prêts. Lance le script pour suivre les 4 étapes du montage avec FFmpeg dans {os==='windows'?'la fenêtre de commande':'le Terminal'}.</p>
      <p class="text-xs text-fg-muted">Le script réutilise les plans inchangés. Pour libérer de la place après le montage, tu peux supprimer le dossier .studio-cache du film. Le prochain montage recalculera les plans.</p>
      {#if production.state.script}
        <div class="flex flex-wrap gap-2">
          <Button onclick={()=>findScript(false)}>Montrer {os==='windows'?'montage.bat':'montage.sh'} dans son dossier</Button>
          {#if os==='mac'}
            <Button onclick={()=>findScript(true)}>Copier la commande de montage</Button>
          {/if}
        </div>
        {#if os==='mac'}<p class="text-sm">Colle la commande dans le Terminal et appuie sur Entrée. Tu peux aussi suivre ces étapes manuelles.</p>{/if}
      {/if}
      {#if issue}
        <Notice tone="danger">{issue}
          {#snippet aside()}<Button size="sm" onclick={()=>issue=''}>Fermer</Button>{/snippet}
        </Notice>
      {/if}
      <ol class="list-decimal space-y-2 pl-5 text-sm marker:font-semibold marker:text-link [overflow-wrap:anywhere]">
        {#each montageSteps(production.state.exportFolder ?? outLabel) as step (step)}<li>{step}</li>{/each}
      </ol>
    {/if}
  </section>
</details>
{/if}
