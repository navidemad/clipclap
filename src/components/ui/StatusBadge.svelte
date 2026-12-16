<script lang="ts">
import { STATES, type Status } from '@/lib/states';

let { status, label, detail, size = 'sm' }: { status: Status; label?: string; detail?: string; size?: 'sm' | 'md' | 'strip' } = $props();
const state = $derived(Object.values(STATES).find((s) => s.status === status) ?? STATES.absent);
const Icon = $derived(state.icon);
</script>

<span class="badge inline-flex w-fit items-center {size === 'strip' ? 'gap-0.5 px-0.5 py-0.5 text-xs' : size === 'sm' ? 'gap-1 px-1 py-0.5 text-xs' : 'gap-1 px-3 py-1 text-sm'} {detail ? 'rounded-md' : 'rounded-full'} border font-medium whitespace-nowrap {state.cls}">
  <Icon aria-hidden="true" size={size === 'md' ? 16 : 14} class={status === 'running' ? 'animate-spin' : ''} />
  {#if detail}
    <span class="grid text-left leading-tight"><span>{label}</span><span>{detail}</span></span>
  {:else}
    {label ?? state.word.replace(/^./, c => c.toUpperCase())}
  {/if}
</span>
