import { mount, tick, unmount } from 'svelte';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import EnvoiTelephone from '../src/components/produce/EnvoiTelephone.svelte';
import PublierTikTok from '../src/components/produce/PublierTikTok.svelte';
import { production } from '../src/lib/production.svelte';

let app, target, telephone;
beforeEach(() => {
  vi.useFakeTimers();
  telephone = {
    ouvrir: vi.fn(async () => ({ adresse: 'http://192.168.1.5:5000/secret/', expire: Date.now() + 60_000, miniature: true, texte: true })),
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
  await reponse();
  expect(telephone.ouvrir).toHaveBeenCalledOnce();
  bouton('Fermer').click();
  bouton('Envoyer vers mon téléphone').click();
  await reponse();
  ancienne({ erreur: 'Envoi fermé.' });
  await reponse();
  expect(target.querySelector('[role=alert]')).toBeNull();
  expect(target.querySelector('svg[role=img]')).toBeTruthy();
});

test('une description oubliée se voit avant de scanner, et seul ce qui part vraiment est annoncé', async () => {
  const ouvrirAvec = async (contenu) => {
    telephone.ouvrir.mockResolvedValueOnce({ adresse: 'http://192.168.1.5:5000/secret/', expire: Date.now() + 60_000, ...contenu });
    bouton('Envoyer vers mon téléphone').click();
    await reponse();
    const texte = target.querySelector('dialog').textContent;
    bouton('Fermer').click();
    return texte;
  };
  const complet = await ouvrirAvec({ miniature: true, texte: true });
  expect(complet).toContain('Le film, la miniature et la description t’attendent sur le téléphone.');
  expect(complet).not.toContain('pas encore de description');
  const sansTexte = await ouvrirAvec({ miniature: true, texte: false });
  expect(sansTexte).toContain('Le film et la miniature t’attendent');
  expect(sansTexte).toContain('Ce film n’a pas encore de description.');
  expect(await ouvrirAvec({ miniature: false, texte: false })).toContain('Le film t’attend sur');
});

test('la musique choisie se lit à côté du code, avec son lien : c’est là qu’on publie', async () => {
  const musique = { titre: 'GLORY — Ogryzek', lien: 'https://www.tiktok.com/search?q=GLORY' };
  telephone.ouvrir.mockResolvedValueOnce({
    adresse: 'http://192.168.1.5:5000/s/',
    expire: Date.now() + 60_000,
    miniature: false,
    texte: true,
    musique,
  });
  bouton('Envoyer vers mon téléphone').click();
  await reponse();
  const lien = target.querySelector('dialog a');
  expect([lien.textContent, lien.getAttribute('href')]).toEqual([musique.titre, musique.lien]);
  expect(target.querySelector('dialog').textContent).toContain('Le film, le nom de la musique et la description');
  // ClipClap ne sait pas si le compte y a droit : il ne la présente jamais comme sûre.
  expect(target.querySelector('dialog').textContent).toContain('Vérifie qu’elle est disponible');
});

test('un clic juste après la saisie attend l’enregistrement : les hashtags partent aussi sur le téléphone', async () => {
  await unmount(app);
  target.replaceChildren();
  production.pkg = { id: 'film', scenes: [] };
  production.state = { jobs: {} };
  const garder = vi.spyOn(production, 'modifierPublication').mockImplementation(async (publication) => {
    await new Promise((ok) => setTimeout(ok, 100));
    production.state.publication = publication;
    return '';
  });
  let envoyee;
  telephone.ouvrir.mockImplementation(async () => {
    envoyee = JSON.parse(JSON.stringify(production.state.publication));
    return { erreur: 'Fin' };
  });
  app = mount(PublierTikTok, { target });
  await tick();
  const saisir = (champ, valeur) => {
    champ.value = valeur;
    champ.dispatchEvent(new Event('input', { bubbles: true }));
    champ.dispatchEvent(new Event('change', { bubbles: true }));
  };
  saisir(target.querySelector('textarea'), 'Viré !');
  saisir(target.querySelector('input[placeholder^="#"]'), '#garage');
  bouton('Envoyer vers mon téléphone').click();
  await vi.advanceTimersByTimeAsync(500);
  expect(envoyee).toEqual({ description: 'Viré !', hashtags: ['garage'] });
  // Un texte refusé ne part pas dans son ancienne version sans le dire.
  bouton('Fermer').click();
  garder.mockResolvedValue('Texte non enregistré.');
  telephone.ouvrir.mockClear();
  saisir(target.querySelector('input[placeholder^="#"]'), '#autre');
  bouton('Envoyer vers mon téléphone').click();
  await reponse();
  expect(target.querySelector('dialog [role=alert]').textContent).toContain('Texte non enregistré.');
  expect(telephone.ouvrir).not.toHaveBeenCalled();
  garder.mockRestore();
  production.pkg = null;
  production.state = { jobs: {} };
});
