<script lang="ts">
import { toastState } from '@/lib/feedback.svelte';
</script>

<div
  role="status"
  aria-live="polite"
  class="pointer-events-none fixed bottom-5 left-1/2 z-50 max-w-[calc(100%-32px)] -translate-x-1/2 rounded-lg bg-ink px-4 py-3 font-semibold text-bg shadow-lg fade {toastState.on
    ? 'opacity-100'
    : 'opacity-0'}"
>
  {toastState.text}
</div>
