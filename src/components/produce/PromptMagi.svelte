<script lang="ts">
import ChevronDown from '@lucide/svelte/icons/chevron-down';
import { untrack } from 'svelte';
import { toast } from '@/lib/feedback.svelte';
import { modKey } from '@/lib/platform';
import { production } from '@/lib/production.svelte';
import { storyWriter, writerName } from '@/lib/settings.svelte';
import { elapsed } from '@/lib/text';
import { field, hint } from '../ui';
import Button from '../ui/Button.svelte';
import Notice from '../ui/Notice.svelte';

// Le prompt de la scène, commun à Happy Wan et à Magi 2 : écrit d'après ses images, relu ici, jamais envoyé depuis ce panneau.
let { n }: { n: number } = $props();
const projet = $derived(production.pkg?.id);
const prompt = $derived(production.state.magi?.[n]);
const references = $derived(production.referencesMagi(n));
const aJour = $derived(production.magiAJour(n));
const attente = $derived(production.attenteMagi(n));
const ecriture = $derived(production.ecritureMagi);
const enCours = $derived(ecriture?.projet === projet && ecriture?.n === n ? ecriture : undefined);
const erreur = $derived(production.erreurMagi?.projet === projet && production.erreurMagi?.n === n ? production.erreurMagi.texte : '');
const ia = $derived(writerName(storyWriter()));
// Rouvrir la scène pendant l'écriture ou après un échec montre où elle en est. Ensuite, seul l'utilisateur replie.
let ouvert = $state(untrack(() => !!enCours || !!erreur));
// `undefined` tant que rien n'est retouché : le texte affiché suit alors le prompt enregistré.
let retouche = $state<string>();
let refus = $state('');
let confirmer = $state(false);
let copieManuelle = $state(false);
let zone = $state<HTMLTextAreaElement>();
let now = $state(Date.now());
const texte = $derived(retouche ?? prompt?.texte ?? '');
const change = $derived(retouche !== undefined && retouche.trim() !== prompt?.texte);
$effect(() => {
  if (!enCours) return;
  const timer = setInterval(() => (now = Date.now()), 1000);
  return () => clearInterval(timer);
});
async function ecrire() {
  confirmer = false;
  refus = '';
  retouche = undefined;
  await production.ecrireMagi([n], true);
}
// Garder un texte devenu ancien vaut accord sur la scène actuelle, sinon la vidéo resterait bloquée.
async function garder() {
  confirmer = false;
  if (!aJour) await enregistrer();
}
async function enregistrer() {
  refus = await production.modifierMagi(n, texte);
  if (refus) return;
  retouche = undefined;
  toast('Prompt Higgsfield enregistré');
}
async function copier() {
  try {
    await navigator.clipboard.writeText(texte);
    copieManuelle = false;
    toast('Prompt Higgsfield copié');
  } catch {
    copieManuelle = true;
    zone?.select();
  }
}
</script>

<details class="group rounded-md bg-app p-2" bind:open={ouvert}>
  <summary class="flex cursor-pointer list-none items-center gap-2 text-sm [&::-webkit-details-marker]:hidden">
    <h3 class="font-semibold">Prompt Higgsfield</h3>
    <span class="grow text-xs text-fg-muted">{enCours ? 'Écriture en cours' : !prompt ? 'À écrire' : aJour ? '✓ Prêt' : '! À réécrire'}</span>
    <ChevronDown size={16} aria-hidden="true" class="text-fg-muted move group-open:rotate-180" />
  </summary>
  <div class="mt-2 grid gap-2 text-sm">
    <ol aria-label="Images à joindre, dans l’ordre" class="grid gap-1 text-xs text-fg-muted">
      {#each references as r, i (r.cle)}<li><span class="font-semibold text-fg">@Image{i + 1}</span> · {r.nom}</li>{/each}
    </ol>
    {#if enCours}
      <Notice tone="info" title="{ia} écrit le prompt">
        <p>Il regarde les images de la scène {n}{enCours.total > 1 ? ` (${enCours.fait + 1} sur ${enCours.total})` : ''}. Aucune vidéo n’est demandée.</p>
        {#snippet aside()}<Button size="sm" onclick={() => production.arreterMagi()}>Arrêter</Button>{/snippet}
        {#snippet extra()}<p class="text-xs tabular-nums">{elapsed(enCours.depuis, now)}</p>{/snippet}
      </Notice>
    {:else}
      {#if erreur}<p role="alert" class="text-danger">{erreur}</p>{/if}
      {#if prompt}
        {#if !aJour}
          <Notice tone="warning" title="Prompt à réécrire">
            <p>Les images, la vidéo de raccord ou le texte de la scène ont changé depuis son écriture.</p>
          </Notice>
        {/if}
        <textarea aria-label="Prompt Higgsfield de la scène {n}" bind:this={zone} rows="12" class="{field} font-mono text-xs" spellcheck="false"
          readonly={production.running} value={texte} oninput={(e) => { retouche = e.currentTarget.value; refus = ''; }}></textarea>
        {#if copieManuelle}<p role="alert" class="text-xs text-danger">Copie automatique impossible. Copie le texte sélectionné avec {modKey()} + C.</p>{/if}
        {#if refus}<p role="alert" class="text-xs text-danger">{refus}</p>{/if}
      {/if}
      <div class="flex flex-wrap items-center gap-2">
        {#if change}
          <Button size="sm" onclick={enregistrer}>Enregistrer le prompt</Button>
          <Button size="sm" variant="ghost" onclick={() => { retouche = undefined; refus = ''; }}>Annuler les retouches</Button>
        {:else if confirmer}
          <Button size="sm" variant="danger" onclick={ecrire}>Remplacer mon texte</Button>
          <Button size="sm" variant="ghost" onclick={garder}>Garder mon texte</Button>
        {:else}
          {#if prompt}<Button size="sm" onclick={copier}>Copier le prompt</Button>{/if}
          <Button size="sm" variant={prompt ? 'ghost' : 'secondary'} disabled={!!attente || !!ecriture} title={attente || (ecriture ? 'Attends la fin de l’écriture en cours.' : undefined)}
            onclick={() => { if (prompt?.modifie) confirmer = true; else void ecrire(); }}>{prompt ? 'Réécrire' : 'Écrire le prompt'}</Button>
        {/if}
      </div>
      {#if attente && !prompt}<p class={hint}>{attente}</p>{:else if !prompt}<p class={hint}>{ia} reçoit ces images et le texte de la scène. Cette demande compte dans ton abonnement, sans lancer de vidéo.</p>{/if}
    {/if}
  </div>
</details>
