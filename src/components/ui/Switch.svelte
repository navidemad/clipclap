<script lang="ts">
const hintId = $props.id();
let {
  label,
  description,
  checked = $bindable(false),
  disabled = false,
  onchange,
}: {
  label: string;
  description?: string;
  checked?: boolean;
  disabled?: boolean;
  onchange?: (checked: boolean) => void;
} = $props();
</script>

<button type="button" role="switch" aria-checked={checked} {disabled}
  aria-label={label} aria-describedby={description ? hintId : undefined}
  class="{description ? 'flex w-full justify-between gap-4 text-left' : 'inline-flex gap-2 text-left'} items-center rounded-control text-sm disabled:cursor-not-allowed disabled:text-disabled-fg"
  onclick={() => {
    checked = !checked;
    onchange?.(checked);
  }}>
  {#if description}
    <span class="grid gap-1 font-semibold">{label}
      <span id={hintId} class="text-xs font-normal text-fg-muted">{description}</span>
    </span>
  {/if}
  <span aria-hidden="true" class="flex h-6 w-11 shrink-0 items-center rounded-full p-1 {checked ? 'bg-accent' : 'bg-fg-subtle'}">
    <span class="size-4 rounded-full bg-on-accent move {checked ? 'translate-x-5' : ''}"></span>
  </span>
  {#if !description}{label}{/if}
</button>
