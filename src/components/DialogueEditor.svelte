<script lang="ts">
import CircleAlert from '@lucide/svelte/icons/circle-alert';
import Pencil from '@lucide/svelte/icons/pencil';
import Save from '@lucide/svelte/icons/save';
import X from '@lucide/svelte/icons/x';
import { tick } from 'svelte';
import { dialogueCheck } from '@/lib/dialogueCheck';
import { revisedPrompt, spoken } from '@/lib/dialogueEdit';
import type { Scene } from '@/lib/parse';
import { production } from '@/lib/production.svelte';
import { paroleScene } from '@/lib/rythme';
import { field, label } from './ui';
import Button from './ui/Button.svelte';

let {
  scene,
  demo,
  noms = [],
  ligne = false,
}: {
  scene: Pick<Scene, 'n' | 'vid' | 'dur'>;
  demo: boolean;
  /** Qui dit chaque réplique, dans l’ordre : sans lui, « Réplique 2 » ne dit pas de qui elle est. */
  noms?: string[];
  /** Au bout d’une ligne de liste : bouton court, puis les champs sur toute la largeur. */
  ligne?: boolean;
} = $props();
let original = $state('');
let lines = $state<string[]>([]);
let saving = $state(false);
let message = $state('');
const lock = $derived(demo ? undefined : production.dialogueLock(scene.n));
const ecrite = $derived({ ...scene, vid: revisedPrompt(original, lines) });
const preview = $derived(dialogueCheck(ecrite));
const parole = $derived(paroleScene(ecrite));
const invalid = $derived(!preview.lines.length || preview.lines.length !== lines.length);
let container: HTMLDivElement;
async function toggle(edit: boolean) {
  original = edit ? scene.vid : '';
  lines = spoken(original);
  message = '';
  await tick();
  container.querySelector<HTMLElement>(edit ? 'input' : 'button')?.focus();
}
async function save() {
  if (saving || lock || invalid) return;
  saving = true;
  const ok = demo || (await production.editDialogue(scene.n, original, lines));
  saving = false;
  if (ok) await toggle(false);
  message = demo
    ? 'Exemple du Kit, aucun film modifié.'
    : ok
      ? 'Répliques enregistrées.'
      : 'Modification impossible. Vérifie le texte puis rouvre la scène.';
}
</script>

<div bind:this={container} class="grid justify-items-start gap-2 {ligne ? (original ? 'col-span-full' : 'max-w-(--panneau-fixe)') : 'mt-2'}">
  {#if original}
    <p class="text-xs text-fg-muted">Garde les indications de jeu entre parenthèses. Elles ne seront pas affichées dans les sous-titres.</p>
    {#each lines as _,i (i)}
      <label class="{label} w-full">Réplique {i+1}{noms[i] ? ` · ${noms[i]}` : ''}<input class="{field} font-normal" bind:value={lines[i]} disabled={saving}/></label>
    {/each}
    <div role="status" class="text-xs">
      <p>{parole.resume}</p>
      <!-- La même alerte qu’avant de payer les vidéos (« AlerteRythme »), dès l’écriture. -->
      {#if parole.alerte}<p class="flex items-center gap-1 font-semibold text-warning"><CircleAlert size={14} class="shrink-0" aria-hidden="true" />{parole.alerte}</p>{/if}
      {#each preview.issues as issue (issue)}<p class="text-warning">{issue}</p>{/each}
      {#if invalid}<p>Écris du texte pour chaque réplique.</p>{/if}
    </div>
    <div class="flex flex-wrap gap-2">
      <Button size="sm" disabled={saving} title={saving?'Enregistrement en cours':undefined} onclick={()=>toggle(false)}><X size={16} aria-hidden="true" />Annuler</Button>
      <Button size="sm" disabled={invalid||!!lock||saving} title={lock || (invalid?'Complète chaque réplique':saving?'Enregistrement en cours':undefined)} onclick={save}><Save size={16} aria-hidden="true" />Enregistrer les répliques</Button>
    </div>
  {:else if !lock}
    <Button size="sm" aria-label="Corriger les répliques · Scène {scene.n}" onclick={()=>toggle(true)}><Pencil size={16} aria-hidden="true" />{ligne ? 'Corriger' : `Corriger les répliques · Scène ${scene.n}`}</Button>
  {/if}
  {#if lock}<p class="text-xs text-fg-muted">{lock}</p>{/if}
  <p role="status" class={message ? 'text-xs' : 'sr-only'}>{message}</p>
</div>
