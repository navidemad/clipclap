<script lang="ts">
import type { Overlay } from '@/lib/overlay';
import { segment } from './ui';

let {
  choices,
  selected,
  disabled,
  choose,
}: {
  choices: { name: string; overlay: Overlay; preview: Blob }[];
  selected?: Overlay;
  disabled: boolean;
  choose: (overlay: Overlay) => void;
} = $props();

function show(blob: Blob) {
  return (node: HTMLImageElement) => {
    const url = URL.createObjectURL(blob);
    node.src = url;
    return () => URL.revokeObjectURL(url);
  };
}
</script>

<div class="grid grid-cols-3 gap-1" role="group" aria-label="Propositions de calque">
  {#each choices as choice (choice.name)}
    {const active = $derived(selected === choice.overlay)}
    <button class="{segment} grid min-w-0 justify-items-center pb-1" type="button" aria-pressed={active}
      {disabled} title={disabled?'Attends la fin de la création ou de l’enregistrement':undefined}
      onclick={()=>choose(choice.overlay)}>
      <span class="relative w-full aspect-[5/3] overflow-hidden">
        <img alt="" class="absolute w-full top-[-125%]" {@attach show(choice.preview)}/>
      </span>
      <span>{active?'✓ ':''}{choice.name}</span>
    </button>
  {/each}
</div>
