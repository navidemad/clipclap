import { mount, tick, unmount } from 'svelte';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import EnvoiTelephone from '../src/components/produce/EnvoiTelephone.svelte';
import PublierTikTok from '../src/components/produce/PublierTikTok.svelte';
import { production } from '../src/lib/production.svelte';

// La base copie ce qu’elle reçoit, comme dans l’app : une donnée encore liée à l’écran est refusée.
const base = vi.hoisted(() => new Map());
vi.mock('../src/lib/db', async (original) => ({
  ...(await original()),
  put: async (magasin, cle, valeur) => void base.set(`${magasin}:${cle}`, structuredClone(valeur)),
}));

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

test('avant le clic, le bloc dit à quoi s’attendre ; le code s’affiche sur place et « Arrêter l’envoi » coupe l’accès', async () => {
  expect(telephone.ouvrir).not.toHaveBeenCalled();
  expect(target.textContent).toMatch(/QR code s’affiche ici, valable 30\s?minutes[\s\S]*même Wi-Fi/);
  bouton('Envoyer vers mon téléphone').click();
  await reponse();
  expect(telephone.ouvrir).toHaveBeenCalledWith('film');
  expect(target.querySelector('svg[role=img] path').getAttribute('d')).toMatch(/^M4 4h1v1h-1z/);
  // Une fenêtre cacherait la description et la musique que l’on veut encore corriger.
  expect(target.querySelector('dialog')).toBeNull();
  bouton('Arrêter l’envoi').click();
  await reponse();
  expect(telephone.fermer).toHaveBeenCalledOnce();
  expect(target.querySelector('svg[role=img]')).toBeNull();
});

test('un code expiré disparaît : scanné, il ne mènerait nulle part', async () => {
  bouton('Envoyer vers mon téléphone').click();
  await reponse();
  // Le compte à rebours se lit, sans être annoncé chaque seconde par un lecteur d’écran.
  const chrono = target.querySelector('[role=timer]');
  expect(chrono.textContent).toContain('1:00');
  expect([chrono.getAttribute('aria-live'), chrono.closest('[aria-live=polite]')]).toEqual(['off', null]);
  await vi.advanceTimersByTimeAsync(15_000);
  await tick();
  expect(chrono.textContent).toContain('0:45');
  await vi.advanceTimersByTimeAsync(45_000);
  await tick();
  expect(target.querySelector('svg[role=img]')).toBeNull();
  expect(telephone.fermer).toHaveBeenCalled();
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

test('cliquer deux fois garde le nouveau code, même si l’ancienne réponse arrive après', async () => {
  let ancienne;
  telephone.ouvrir.mockReturnValueOnce(new Promise((ok) => (ancienne = ok)));
  bouton('Envoyer vers mon téléphone').click();
  await reponse();
  expect(telephone.ouvrir).toHaveBeenCalledOnce();
  // Pendant la préparation, un second clic remplace la demande.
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
    const texte = target.textContent;
    bouton('Arrêter l’envoi').click();
    await tick();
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

test('la musique choisie est annoncée avec le film : la carte Musique, juste à côté, la montre déjà', async () => {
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
  expect(target.textContent).toContain('Le film, le nom de la musique et la description');
  expect(target.textContent).not.toContain(musique.titre);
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
  garder.mockResolvedValue('Texte non enregistré.');
  telephone.ouvrir.mockClear();
  saisir(target.querySelector('input[placeholder^="#"]'), '#autre');
  bouton('Réessayer').click();
  await reponse();
  expect(target.querySelector('[role=alert]').textContent).toContain('Texte non enregistré.');
  expect(telephone.ouvrir).not.toHaveBeenCalled();
  garder.mockRestore();
  production.pkg = null;
  production.state = { jobs: {} };
});

// Vu le 31 décembre 2026 : retoucher la description sans toucher aux hashtags affichait « Opération interrompue », et le texte était perdu.
test('retoucher un seul des deux champs enregistre le texte, avec l’autre champ tel qu’il était', async () => {
  await unmount(app);
  target.replaceChildren();
  production.pkg = { id: 'film', scenes: [] };
  production.state = { jobs: {}, publication: { description: 'Tu tiendrais, toi ?', hashtags: ['garage', 'histoire'] } };
  app = mount(PublierTikTok, { target });
  await tick();
  const saisir = async (champ, valeur) => {
    champ.value = valeur;
    champ.dispatchEvent(new Event('input', { bubbles: true }));
    champ.dispatchEvent(new Event('change', { bubbles: true }));
    await vi.advanceTimersByTimeAsync(500);
    await tick();
  };
  try {
    await saisir(target.querySelector('textarea'), 'Où est Basile ?');
    expect(target.querySelector('[role=alert]')).toBeNull();
    expect(base.get('state:film').publication).toEqual({ description: 'Où est Basile ?', hashtags: ['garage', 'histoire'], modifie: true });
    // Une deuxième retouche repart de ce qui vient d’être enregistré.
    await saisir(target.querySelector('textarea'), 'Basile est-il vivant ?');
    expect(base.get('state:film').publication.description).toBe('Basile est-il vivant ?');
    await saisir(target.querySelector('input[placeholder^="#"]'), '#suspense');
    expect(base.get('state:film').publication).toEqual({ description: 'Basile est-il vivant ?', hashtags: ['suspense'], modifie: true });
  } finally {
    production.pkg = null;
    production.state = { jobs: {} };
  }
});

test('un texte corrigé après l’affichage du code propose un nouveau code : le téléphone a encore l’ancien', async () => {
  await unmount(app);
  production.state = { jobs: {}, essai: 'ancien texte' };
  const props = {
    projet: 'film',
    get contenu() {
      return production.state.essai;
    },
  };
  app = mount(EnvoiTelephone, { target, props });
  bouton('Envoyer vers mon téléphone').click();
  await reponse();
  expect(bouton('Créer un nouveau code')).toBeUndefined();
  production.state.essai = 'nouveau texte';
  await tick();
  bouton('Créer un nouveau code').click();
  await reponse();
  expect(telephone.ouvrir).toHaveBeenCalledTimes(2);
  expect(bouton('Créer un nouveau code')).toBeUndefined();
});

// Découvert une fois le téléphone en main, le texte manquant oblige à revenir à l’ordinateur et à refaire un code.
test('sans description, le manque se dit avant de créer le code, sans empêcher l’envoi', async () => {
  expect(target.textContent).not.toContain('Pas encore de description');
  await unmount(app);
  app = mount(EnvoiTelephone, { target, props: { projet: 'film', description: false } });
  await tick();
  expect(target.textContent).toContain('Pas encore de description');
  // TikTok demande de signaler un contenu fait par IA : le rappel est dans les étapes, au moment de publier.
  expect(target.querySelector('ol').textContent).toContain('Contenu généré par l’IA');
  bouton('Envoyer vers mon téléphone').click();
  await reponse();
  expect(telephone.ouvrir).toHaveBeenCalledOnce();
});
