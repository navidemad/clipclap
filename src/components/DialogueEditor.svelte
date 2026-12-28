<script lang="ts">
import Pencil from '@lucide/svelte/icons/pencil';
import { tick } from 'svelte';
import { dialogueCheck } from '@/lib/dialogueCheck';
import { revisedPrompt, spoken } from '@/lib/dialogueEdit';
import type { Scene } from '@/lib/parse';
import { production } from '@/lib/production.svelte';
import { field, label } from './ui';
import Button from './ui/Button.svelte';

let { scene, demo }: { scene: Pick<Scene, 'n' | 'vid' | 'dur'>; demo: boolean } = $props();
let original = $state('');
let lines = $state<string[]>([]);
let saving = $state(false);
let message = $state('');
const lock = $derived(demo ? undefined : production.dialogueLock(scene.n));
const preview = $derived(dialogueCheck({ ...scene, vid: revisedPrompt(original, lines) }));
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

<div bind:this={container} class="mt-2 grid justify-items-start gap-2">
  {#if original}
    <p class="text-xs text-fg-muted">Garde les indications de jeu entre parenthèses. Elles ne seront pas affichées dans les sous-titres.</p>
    {#each lines as _,i (i)}
      <label class="{label} w-full">Réplique {i+1}<input class="{field} font-normal" bind:value={lines[i]} disabled={saving}/></label>
    {/each}
    <div role="status" class="text-xs">
      <p>{preview.count} mot{preview.count>1?'s':''} · {(preview.count/scene.dur).toLocaleString('fr-FR',{maximumFractionDigits:1})} mot/s</p>
      {#each preview.issues as issue (issue)}<p class="text-warning">{issue}</p>{/each}
      {#if invalid}<p>Écris du texte pour chaque réplique.</p>{/if}
    </div>
    <div class="flex flex-wrap gap-2">
      <Button size="sm" disabled={saving} title={saving?'Enregistrement en cours':undefined} onclick={()=>toggle(false)}>Annuler</Button>
      <Button size="sm" disabled={invalid||!!lock||saving} title={lock || (invalid?'Complète chaque réplique':saving?'Enregistrement en cours':undefined)} onclick={save}>Enregistrer les répliques</Button>
    </div>
  {:else if !lock}
    <Button size="sm" onclick={()=>toggle(true)}><Pencil size={16} aria-hidden="true" />Corriger les répliques · Scène {scene.n}</Button>
  {/if}
  {#if lock}<p class="text-xs text-fg-muted">{lock}</p>{/if}
  <p role="status">{message}</p>
</div>
