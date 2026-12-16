/* Kit UI : les composants du studio sur une page, pour les vérifier et les montrer aux agents.
   Ouvert par chrome-extension://<id>/kit.html, ou http://127.0.0.1:4173/kit.html avec bun run preview. */
import '@fontsource-variable/onest';
import '@fontsource-variable/unbounded';
import '@/styles/theme.css';
import '@/lib/input';
import { mount } from 'svelte';
import Kit from '@/components/Kit.svelte';

mount(Kit, { target: document.getElementById('app') as HTMLElement });
