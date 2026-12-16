import '@fontsource-variable/onest';
import '@fontsource-variable/unbounded';
import '@/styles/theme.css';
import '@/lib/input';
import { mount } from 'svelte';
import App from '@/components/App.svelte';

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
    const message = document.createElement('p');
    message.setAttribute('role', 'alert');
    message.className = 'm-10 rounded-lg border border-danger bg-danger-soft px-4 py-3';
    message.textContent = 'Le studio est ouvert dans un autre onglet. Continue là-bas ou ferme cet onglet-là puis recharge cette page.';
    target.append(message);
  });
