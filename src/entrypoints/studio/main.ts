import '@fontsource-variable/onest';
import '@fontsource-variable/unbounded';
import '@/styles/theme.css';
import '@/lib/input';
import { createRawSnippet, mount } from 'svelte';
import App from '@/components/App.svelte';
import Notice from '@/components/ui/Notice.svelte';

// Les magasins écrivent des instantanés entiers. Deux studios ne peuvent pas
// travailler sur des versions différentes du même film, même après duplication.
const target = document.getElementById('app') as HTMLElement;
// Une fenêtre détruite peut encore détenir le verrou quelques instants, notamment sous Windows.
void navigator.locks
  .request('studio-local', { signal: AbortSignal.timeout(3000) }, async () => {
    mount(App, { target });
    await new Promise<void>(() => {});
  })
  .catch((e) => {
    if (!(e instanceof DOMException) || !['TimeoutError', 'AbortError'].includes(e.name)) throw e;
    // Texte fixe du Studio : rien ne vient de l'extérieur dans ce fragment.
    const children = createRawSnippet(() => ({
      render: () =>
        '<p>Le Studio est ouvert dans une autre fenêtre. Continue dans cette fenêtre. Si tu ne la retrouves pas, redémarre le Studio.</p>',
    }));
    mount(Notice, { target, props: { tone: 'danger', class: 'm-10', children } });
  });
