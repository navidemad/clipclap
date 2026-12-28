<script lang="ts">
import ChevronDown from '@lucide/svelte/icons/chevron-down';
import Copy from '@lucide/svelte/icons/copy';
import Save from '@lucide/svelte/icons/save';
import Sparkles from '@lucide/svelte/icons/sparkles';
import Square from '@lucide/svelte/icons/square';
import Undo2 from '@lucide/svelte/icons/undo-2';
import { untrack } from 'svelte';
import { toast } from '@/lib/feedback.svelte';
import { modKey } from '@/lib/platform';
import { production } from '@/lib/production.svelte';
import { storyWriter, writerName } from '@/lib/settings.svelte';
import { STATES } from '@/lib/states';
import { estHiggsfield, siteName } from '@/lib/tabs';
import { elapsed, sentenceStart } from '@/lib/text';
import { field, hint, voletTitre } from '../ui';
import Button from '../ui/Button.svelte';
import Notice from '../ui/Notice.svelte';

// La consigne vidéo de la scène (`state.magi`), pour Happy Wan : écrit d'après ses images, relu ici, jamais envoyé depuis ce panneau.
let { n }: { n: number } = $props();
const uid = $props.id();
const projet = $derived(production.pkg?.id);
const prompt = $derived(production.state.magi?.[n]);
const references = $derived(production.referencesMagi(n));
const aJour = $derived(production.magiAJour(n));
const attente = $derived(production.attenteMagi(n));
const ecriture = $derived(production.ecritureMagi);
const enCours = $derived(ecriture?.projet === projet && ecriture?.n === n ? ecriture : undefined);
const erreur = $derived(production.erreurMagi?.projet === projet && production.erreurMagi?.n === n ? production.erreurMagi.texte : '');
const moteur = $derived(estHiggsfield(production.prochainMoteur) ? siteName(production.prochainMoteur) : 'Happy Wan');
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
  toast('Consigne vidéo enregistrée');
}
async function copier() {
  try {
    await navigator.clipboard.writeText(texte);
    copieManuelle = false;
    toast('Consigne vidéo copiée');
  } catch {
    copieManuelle = true;
    zone?.select();
  }
}
</script>

<details class="group rounded-md bg-app p-3" bind:open={ouvert}>
  <summary class={voletTitre}>
    <h3 class="font-semibold">Consigne vidéo</h3>
    <span class="grow text-xs text-fg-muted">{enCours ? 'Écriture en cours' : !prompt ? 'À écrire' : aJour ? `✓ ${sentenceStart(STATES.ready.word)}` : '! À réécrire'}</span>
    <ChevronDown size={16} aria-hidden="true" class="text-fg-muted move group-open:rotate-180" />
  </summary>
  <div class="mt-2 grid gap-2 text-sm">
    {#if enCours}
      <Notice tone="info" title="{ia} écrit la consigne vidéo">
        <p>Il regarde les images de la scène {n}{enCours.total > 1 ? ` (${enCours.fait + 1} sur ${enCours.total})` : ''}. Aucune vidéo n’est demandée.</p>
        {#snippet aside()}<Button size="sm" onclick={() => production.arreterMagi()}><Square size={14} aria-hidden="true" />Arrêter</Button>{/snippet}
        {#snippet extra()}<p class="text-xs tabular-nums">{elapsed(enCours.depuis, now)}</p>{/snippet}
      </Notice>
    {:else}
      {#if erreur}<p role="alert" class="text-danger">{erreur}</p>{/if}
      <p class="max-w-[90ch]">C’est le texte que {moteur} suit pour animer la scène. Les consignes restent en anglais, sa langue de travail. Seules les répliques entre guillemets sont en français : ce sont les mots que tes personnages prononceront.</p>
      {#if prompt && !aJour}
        <Notice tone="warning" title="Consigne à réécrire">
          <p>Les références, le texte de la scène ou les plans précédents ont changé depuis son écriture.</p>
        </Notice>
      {/if}
      {#if prompt}
        <textarea aria-label="Consigne vidéo de la scène {n}" bind:this={zone} class="{field} h-[52vh] min-h-80 font-mono text-sm" spellcheck="false"
          readonly={production.running} value={texte} oninput={(e) => { retouche = e.currentTarget.value; refus = ''; }}></textarea>
        {#if copieManuelle}<p role="alert" class="text-xs text-danger">Copie automatique impossible. Copie le texte sélectionné avec {modKey()} + C.</p>{/if}
        {#if refus}<p role="alert" class="text-xs text-danger">{refus}</p>{/if}
      {/if}
      <div class="flex flex-wrap items-center gap-2">
        {#if change}
          <Button size="sm" onclick={enregistrer}><Save size={16} aria-hidden="true" />Enregistrer mes retouches</Button>
          <Button size="sm" variant="ghost" onclick={() => { retouche = undefined; refus = ''; }}><Undo2 size={14} aria-hidden="true" />Annuler mes retouches</Button>
          <span class={hint}>La prochaine vidéo de cette scène suivra ton texte.</span>
        {:else if confirmer}
          <Button size="sm" variant="danger" onclick={ecrire}><Sparkles size={14} aria-hidden="true" />Remplacer mon texte</Button>
          <Button size="sm" variant="ghost" onclick={garder}><Undo2 size={14} aria-hidden="true" />Garder mon texte</Button>
        {:else}
          {#if prompt}<Button size="sm" onclick={copier}><Copy size={16} aria-hidden="true" />Copier pour l’utiliser ailleurs</Button>{/if}
          <Button size="sm" aria-describedby="{uid}-ecrire" disabled={!!attente || !!ecriture} title={attente || (ecriture ? 'Attends la fin de l’écriture en cours.' : undefined)}
            onclick={() => { if (prompt?.modifie) confirmer = true; else void ecrire(); }}><Sparkles size={16} aria-hidden="true" />{prompt ? `Réécrire avec ${ia}` : 'Écrire la consigne'}</Button>
          <span id="{uid}-ecrire" class={hint}>{attente && !prompt ? attente : `${ia} regarde les images de la scène et propose un ${prompt ? 'nouveau ' : ''}texte, avec ton abonnement. Aucune vidéo n’est demandée.`}</span>
        {/if}
      </div>
    {/if}
    <ol aria-label="Images à joindre, dans l’ordre" class="flex flex-wrap gap-x-4 gap-y-1 text-xs text-fg-muted">
      {#each references as r, i (r.cle)}<li><span class="font-semibold text-fg">@Image{i + 1}</span> · {r.nom}</li>{/each}
    </ol>
  </div>
</details>
