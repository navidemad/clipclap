<script lang="ts">
import { STATES, type Status } from '@/lib/states';

let { status, label, size = 'sm' }: { status: Status; label?: string; size?: 'sm' | 'md' } = $props();
const state = $derived(Object.values(STATES).find((s) => s.status === status) ?? STATES.absent);
const Icon = $derived(state.icon);
</script>

<span class="badge inline-flex w-fit items-center gap-1 rounded-full border font-medium whitespace-nowrap {state.cls} {size === 'sm' ? 'px-1 py-0.5 text-xs' : 'px-3 py-1 text-sm'}">
  <Icon aria-hidden="true" size={size === 'sm' ? 14 : 16} class={status === 'running' ? 'animate-spin' : ''} />
  {label ?? state.word.replace(/^./, c => c.toUpperCase())}
</span>
