// En premier : dans l'application de bureau, chrome.* doit exister avant que les modules du studio s'évaluent.
import '@/lib/platform/electron';
import '@fontsource-variable/onest';
import '@fontsource-variable/unbounded';
import '@/styles/theme.css';
import '@/lib/input';
import { mount } from 'svelte';
import App from '@/components/App.svelte';

// Les magasins écrivent des instantanés entiers. Deux studios ne peuvent pas
// travailler sur des versions différentes du même film, même après duplication.
const target = document.getElementById('app') as HTMLElement;
void navigator.locks.request('studio-local', { ifAvailable: true }, async (lock) => {
  if (!lock) {
    const message = document.createElement('p');
    message.setAttribute('role', 'alert');
    message.className = 'm-10 rounded-lg border border-err bg-err-soft px-4 py-3';
    message.textContent = 'Le studio est ouvert dans un autre onglet. Continue là-bas ou ferme cet onglet-là puis recharge cette page.';
    target.append(message);
    return;
  }
  mount(App, { target });
  // Le navigateur libère le verrou à la destruction du document.
  await new Promise<void>(() => {});
});
