import { mount, tick, unmount } from 'svelte';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import EnvoiTelephone from '../src/components/produce/EnvoiTelephone.svelte';

let app, target, telephone;
beforeEach(() => {
  vi.useFakeTimers();
  telephone = {
    ouvrir: vi.fn(async () => ({ adresse: 'http://192.168.1.5:5000/secret/', expire: Date.now() + 60_000 })),
    fermer: vi.fn(async () => {}),
  };
  window.studio.telephone = telephone;
  target = document.body.appendChild(document.createElement('div'));
  app = mount(EnvoiTelephone, { target, props: { projet: 'film' } });
});
afterEach(async () => {
  if (app) await unmount(app);
  app = undefined;
  target.remove();
  delete window.studio.telephone;
  vi.useRealTimers();
});
const bouton = (texte) => [...target.querySelectorAll('button')].find((b) => b.textContent.trim() === texte);
const reponse = async () => {
  await vi.advanceTimersByTimeAsync(0);
  await tick();
};

test('le code n’ouvre l’accès qu’au clic et le coupe à la fermeture', async () => {
  expect(telephone.ouvrir).not.toHaveBeenCalled();
  bouton('Envoyer vers mon téléphone').click();
  await reponse();
  expect(telephone.ouvrir).toHaveBeenCalledWith('film');
  expect(target.querySelector('svg[role=img] path').getAttribute('d')).toMatch(/^M4 4h1v1h-1z/);
  bouton('Fermer').click();
  await reponse();
  expect(telephone.fermer).toHaveBeenCalledOnce();
  expect(target.querySelector('svg[role=img]')).toBeNull();
});

test('un code expiré disparaît : scanné, il ne mènerait nulle part', async () => {
  bouton('Envoyer vers mon téléphone').click();
  await reponse();
  await vi.advanceTimersByTimeAsync(60_000);
  await tick();
  expect(target.querySelector('svg[role=img]')).toBeNull();
  bouton('Créer un nouveau code').click();
  await reponse();
  expect(telephone.ouvrir).toHaveBeenCalledTimes(2);
  expect(target.querySelector('svg[role=img]')).toBeTruthy();
});

test('un échec reste affiché avec de quoi réessayer', async () => {
  telephone.ouvrir.mockResolvedValueOnce({ erreur: 'Aucun réseau local trouvé.' });
  bouton('Envoyer vers mon téléphone').click();
  await reponse();
  expect(target.querySelector('[role=alert]').textContent).toContain('Aucun réseau local');
  bouton('Réessayer').click();
  await reponse();
  expect(target.querySelector('[role=alert]')).toBeNull();
  expect(target.querySelector('svg[role=img]')).toBeTruthy();
});

test('quitter l’écran pendant l’envoi ferme aussi l’accès', async () => {
  bouton('Envoyer vers mon téléphone').click();
  await reponse();
  await unmount(app);
  app = undefined;
  expect(telephone.fermer).toHaveBeenCalled();
});

test('fermer puis rouvrir vite garde le nouveau code, même si l’ancienne réponse arrive après', async () => {
  let ancienne;
  telephone.ouvrir.mockReturnValueOnce(new Promise((ok) => (ancienne = ok)));
  bouton('Envoyer vers mon téléphone').click();
  bouton('Fermer').click();
  await reponse();
  bouton('Envoyer vers mon téléphone').click();
  await reponse();
  ancienne({ erreur: 'Envoi fermé.' });
  await reponse();
  expect(target.querySelector('[role=alert]')).toBeNull();
  expect(target.querySelector('svg[role=img]')).toBeTruthy();
});
