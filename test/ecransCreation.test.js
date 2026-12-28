import { readFileSync } from 'node:fs';
import { mount, tick, unmount } from 'svelte';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import CreateView from '../src/components/CreateView.svelte';
import { consigneFin } from '../src/lib/adaptation';
import { draft } from '../src/lib/draft.svelte';
import { DEF, settings } from '../src/lib/settings.svelte';

let target;
let app;
const ouvrir = async (d) => {
  Object.assign(draft.d, { transcript: 'Une clé', ...d });
  target = document.createElement('div');
  document.body.append(target);
  app = mount(CreateView, { target, props: { ondone: vi.fn() } });
  await tick();
};
/** Une vignette, par son titre seul : c’est aussi son nom accessible. */
const carte = (titre) =>
  [...target.querySelectorAll('[aria-labelledby$="-titre"]')].find((b) => b.querySelector('[id$="-titre"]').textContent === titre);
const cliquer = async (titre) => {
  carte(titre).click();
  await tick();
};
const styles = () =>
  [...target.querySelectorAll('[aria-label="Styles de personnages"] button[aria-pressed=true]')].map((b) =>
    b.querySelector('img').parentElement.nextElementSibling.textContent.trim(),
  );

beforeEach(() => {
  draft.reset();
  vi.spyOn(draft, 'save').mockResolvedValue();
});
afterEach(async () => {
  await unmount(app);
  target.remove();
  vi.restoreAllMocks();
  Object.assign(settings, DEF);
  draft.reset();
});
const bouton = (texte) => [...target.querySelectorAll('button')].find((b) => b.textContent.trim() === texte);

test('le point de départ se choisit au clavier dès l’ouverture, et la carte vidéo accepte un MP4 déposé', async () => {
  const depot = vi.spyOn(draft, 'dropVideo').mockResolvedValue();
  await ouvrir({ transcript: '' });
  expect(document.activeElement).toBe(carte('Adapter un lien TikTok'));
  // Rien n’est encore demandé à une IA : la nommer ici ferait croire qu’un compte précis est nécessaire pour commencer.
  expect(target.textContent).toContain('L’IA imagine');
  expect(target.textContent).not.toMatch(/Claude|ChatGPT/);
  // Un exemple de lien ou de fichier se prenait pour un vrai contenu.
  expect(target.querySelector('#departs img')).toBeNull();
  const fichier = new File(['mp4'], 'film.mp4', { type: 'video/mp4' });
  const drop = Object.assign(new Event('drop', { bubbles: true, cancelable: true }), { dataTransfer: { files: [fichier] } });
  carte('Adapter une vidéo MP4').dispatchEvent(drop);
  expect(drop.defaultPrevented).toBe(true);
  expect(depot).toHaveBeenCalledWith(fichier);
  expect(draft.d.depart).toBe('video');
});

// Montrer le choix par défaut comme sélectionné ne doit pas l’enregistrer : la consigne sans choix laisse l’IA varier les fruits.
test('sans choix, la bibliothèque montre les fruits humanoïdes sans changer la demande', async () => {
  const avant = draft.firstMessage();
  await ouvrir({ transcript: '', ecran: 'personnages' });
  expect(styles()).toEqual(['Fruits humanoïdes']);
  expect(draft.d.styleId).toBeUndefined();
  expect(draft.firstMessage()).toBe(avant);
  expect(draft.firstMessage()).toContain('fruit humanoïde');
  expect(target.querySelectorAll('[aria-label="Comment choisir"] button')).toHaveLength(2);
  // Une description libre est un choix : la bibliothèque n’en montre plus d’autre.
  draft.d.ctype = 'parfum humanoïde';
  await tick();
  expect(styles()).toEqual([]);
});

// Un style tout prêt donne les mêmes personnages à tout le monde : la phrase le rend unique, sans remplacer sa consigne.
test('un détail s’ajoute au style choisi et part avec lui, mais pas avec une description libre', async () => {
  await ouvrir({ ecran: 'personnages', styleId: 'robots' });
  const champ = target.querySelector('#detailStyle');
  champ.value = 'antennes tordues';
  champ.dispatchEvent(new Event('input', { bubbles: true }));
  champ.dispatchEvent(new Event('change', { bubbles: true }));
  expect(draft.save).toHaveBeenCalled();
  expect(draft.firstMessage()).toMatch(/robot[\s\S]*Détail à ajouter .*antennes tordues/i);
  // Changer de style garde la phrase, même pour les fruits d’office et dans une idée.
  Object.assign(draft.d, { styleId: undefined, idea: 'Un match' });
  await tick();
  expect(target.querySelector('#detailStyle').value).toBe('antennes tordues');
  expect(draft.firstMessage()).toContain('antennes tordues');
  // Une phrase cachée qui partirait quand même contredirait la description.
  draft.d.ctype = 'parfum humanoïde';
  await tick();
  expect(target.querySelector('#detailStyle')).toBeNull();
  expect(draft.firstMessage()).not.toContain('antennes tordues');
});

test('le style conseillé dit pourquoi dans la bibliothèque, sans être choisi', async () => {
  await ouvrir({ transcript: 'Le robot du garage appelle un autre robot.', ecran: 'personnages' });
  const bibliotheque = target.querySelector('[aria-label="Styles de personnages"]');
  expect(bibliotheque.querySelector('button[aria-pressed]').textContent).toMatch(/Robots de récupération.*Conseillé/s);
  expect(bibliotheque.textContent).toContain('Ton histoire parle de machines');
  expect(styles()).toEqual(['Fruits humanoïdes']);
});

test('chaque exemple de description montre une image et remplit le champ', async () => {
  await ouvrir({ transcript: 'Le robot du garage appelle un autre robot.', ecran: 'personnages' });
  await cliquer('Décrire mon style');
  const exemples = [...target.querySelectorAll('[aria-label="Exemples complets"] button')];
  expect(exemples).toHaveLength(6);
  const images = exemples.map((e) => e.querySelector('img').getAttribute('src'));
  expect(new Set(images).size).toBe(6);
  // Le conseil vient en tête avec sa raison, et son image est celle du style conseillé.
  expect(exemples[0].textContent).toMatch(/Conseillé.*robot humanoïde.*parle de machines/s);
  expect(images[0]).toContain('robots');
  exemples[1].click();
  await tick();
  expect(exemples[1].textContent).toContain(target.querySelector('dialog textarea').value);
  expect(exemples[1].getAttribute('aria-pressed')).toBe('true');
});

// Des vignettes ordinaires laissaient croire qu’un second ton remplaçait le premier.
test('les tons sont des cases qui s’additionnent, et « Fidèle à la source » les décoche sans toucher à la fin', async () => {
  await ouvrir({ ecran: 'ton', options: ['longue'] });
  const cases = [...target.querySelectorAll('[aria-label="Ton de l’histoire"] [role=checkbox]')];
  expect(cases.map((c) => c.getAttribute('aria-checked'))).toEqual(['false', 'false', 'false', 'false']);
  expect(carte('Fidèle à la source').getAttribute('aria-pressed')).toBe('true');
  await cliquer('Avec de l’humour');
  await cliquer('Encore plus de drama');
  await cliquer('C’est le dernier épisode');
  expect(cases.filter((c) => c.getAttribute('aria-checked') === 'true')).toHaveLength(2);
  expect(carte('Fidèle à la source').getAttribute('aria-pressed')).toBe('false');
  await cliquer('Fidèle à la source');
  expect(draft.d.options).toEqual(['longue', 'finale']);
});

// Choisir entre deux fins demandait au créateur un avis qu’il n’a pas : ses films sont des épisodes, l’IA trouve la question.
test('un film finit sur une question sans rien choisir, et seul le dernier épisode ferme l’histoire', async () => {
  await ouvrir({ ecran: 'ton' });
  expect(target.textContent).toContain('à suivre');
  expect(draft.firstMessage()).toContain(consigneFin([]));
  // La consigne fidèle ne doit pas réclamer en même temps la fin de la source.
  expect(draft.firstMessage()).toContain('Seule la fin suit mes réglages');
  await cliquer('C’est le dernier épisode');
  expect(target.textContent).toContain('L’histoire se termine vraiment');
  expect(draft.firstMessage()).toContain('dernier épisode');
  expect(draft.firstMessage()).not.toContain(consigneFin([]));
  await cliquer('C’est le dernier épisode');
  expect(draft.d.options).toEqual([]);
});

// Avant, il fallait penser à l’écrire dans son idée. La bible impose un cliffhanger, sauf si le dernier épisode est annoncé.
test('le dernier épisode d’une série se coche aussi', async () => {
  await ouvrir({ ecran: 'ton', idea: 'La suite', bible: { nom: 'Les Pressés', episode: 2 } });
  expect(draft.firstMessage()).not.toContain('partie 2');
  await cliquer('C’est le dernier épisode');
  expect(draft.firstMessage()).toContain('C’est le dernier épisode');
});

test('le retournement d’un ancien brouillon part encore et se retire, sans être proposé aux autres', async () => {
  await ouvrir({ ecran: 'ton', options: ['twist'] });
  expect(draft.firstMessage()).toContain('révélation finale');
  expect(carte('Gros retournement final').getAttribute('aria-checked')).toBe('true');
  await cliquer('Gros retournement final');
  expect(draft.firstMessage()).not.toContain('révélation finale');
  // La vignette reste jusqu’au changement d’écran : un clic à côté se rattrape.
  expect(carte('Gros retournement final').getAttribute('aria-checked')).toBe('false');
  draft.d.ecran = 'duree';
  await tick();
  draft.d.ecran = 'ton';
  await tick();
  expect(carte('Gros retournement final')).toBeUndefined();
});

// Ce choix change toute l’histoire : posé après six écrans, il obligeait à tout relire.
test('la façon de faire se choisit dès que la source est là, et la demande la garde', async () => {
  await ouvrir({ transcript: '', depart: 'texte', ecran: 'source' });
  expect(carte('Adaptation fidèle')).toBeUndefined();
  draft.d.transcript = 'Qui a pris ma robe ?';
  await tick();
  expect(carte('Adaptation fidèle').getAttribute('aria-pressed')).toBe('true');
  await cliquer('Réinventer le concept');
  expect(draft.d.reinvent).toBe(true);
  expect(draft.save).toHaveBeenCalled();
  draft.d.ecran = 'demande';
  await tick();
  expect(bouton('Réinventer le concept').getAttribute('aria-pressed')).toBe('true');
  Object.assign(draft.d, { idea: 'Un match', ecran: 'source' });
  await tick();
  expect(carte('Explorer trois pistes').getAttribute('aria-pressed')).toBe('true');
});

// Happy Wan se paie à la seconde : le coût du film se décide ici. Un abonnement n’a pas de prix à la vidéo.
test('chaque durée annonce son prix avec Happy Wan, dans la définition choisie, et aucun avec Grok', async () => {
  settings.moteurVideo = 'wan';
  await ouvrir({ ecran: 'duree' });
  expect(carte('90 à 110 s').textContent).toMatch(/Environ 10,00\s\$US/);
  const champ = target.querySelector('input[type=number]');
  champ.value = '300';
  champ.dispatchEvent(new Event('input', { bubbles: true }));
  await tick();
  expect(champ.closest('div').textContent).toMatch(/Environ 30,00\s\$US/);
  settings.definitionWan = '480p';
  await tick();
  expect(carte('90 à 110 s').textContent).toMatch(/Environ 5,00\s\$US/);
  settings.moteurVideo = 'grok';
  await tick();
  expect(target.textContent).not.toContain('$US');
  expect(target.textContent).toContain('Compris dans ton abonnement');
});

test('« Garder les réglages conseillés » mène à la demande sans refaire un choix, ni revenir sur un refus', async () => {
  await ouvrir({ ecran: 'personnages', transcript: 'Le robot du garage appelle un autre robot.', duration: 95 });
  const raccourci = () => bouton('Garder les réglages conseillés');
  draft.d.styleId = 'drama-verre';
  draft.d.ecran = 'duree';
  await tick();
  // L’automatique choisi exprès est une réponse, même si rien ne le distingue d’un écran jamais ouvert.
  await cliquer('Automatique');
  draft.d.ecran = 'ambiance';
  await tick();
  raccourci().click();
  await tick();
  expect(draft.d).toMatchObject({ ecran: 'demande', styleId: 'drama-verre', options: [] });
  expect(raccourci()).toBeUndefined();
  // Sans réponse du créateur, les conseils s’appliquent.
  Object.assign(draft.d, { ecran: 'camera', styleId: undefined, regles: undefined });
  await tick();
  raccourci().click();
  await tick();
  expect(draft.d).toMatchObject({ ecran: 'demande', styleId: 'robots', options: ['longue'] });
});

test('le conseil de l’IA porte son nom sur le bon concept, jamais « Mon choix » sous le dernier', async () => {
  const concepts = readFileSync('test/fixtures/concepts.md', 'utf8');
  await ouvrir({
    phase: 'concepts',
    turns: [
      { who: 'me', text: 'demande' },
      { who: 'claude', text: concepts },
    ],
  });
  const [un, deux, trois] = [...target.querySelectorAll('[aria-label^="Développer ce concept"]')].map((b) => b.parentElement.textContent);
  expect(deux).toContain('Conseillé par Claude');
  expect(deux).toContain('triche en un seul plan');
  expect(un + trois).not.toMatch(/Conseillé|triche/);
  expect(target.textContent).not.toContain('Mon choix');
});

// Changer un prénom par l’IA pouvait changer le reste. Ce que le créateur écrit doit rester, et l’ancienne version aussi.
test('corriger la proposition soi-même l’enregistre sans IA, et les deux versions se reprennent', async () => {
  await ouvrir({
    phase: 'chat',
    turns: [
      { who: 'me', text: 'demande' },
      { who: 'claude', text: '## Histoire\nMaëlle ment.' },
    ],
  });
  const demander = vi.spyOn(draft, 'askChange');
  bouton('Modifier moi-même').click();
  await tick();
  const champ = target.querySelector('#corriger');
  expect(champ.value).toBe('## Histoire\nMaëlle ment.');
  const ecrire = (texte) => {
    champ.value = texte;
    champ.dispatchEvent(new Event('input', { bubbles: true }));
    champ.dispatchEvent(new Event('change', { bubbles: true }));
  };
  // Un champ vidé par erreur ne vide pas l’histoire.
  ecrire(' ');
  expect(draft.d.turns[1].text).toContain('Maëlle');
  ecrire('## Histoire\nLéa ment. <img src=x>');
  await tick();
  expect(draft.d.turns[1]).toMatchObject({ text: '## Histoire\nLéa ment. <img src=x>', origine: '## Histoire\nMaëlle ment.' });
  expect(draft.save).toHaveBeenCalled();
  bouton('Terminer ma correction').click();
  await tick();
  expect(target.querySelector('#turns').textContent).toMatch(/Corrigé par toi.*Léa ment/s);
  expect(target.querySelector('#turns img')).toBeNull();
  bouton('Reprendre la version de Claude').click();
  await tick();
  expect(draft.d.turns[1].text).toContain('Maëlle');
  bouton('Reprendre ma correction').click();
  await tick();
  expect(draft.d.turns[1].text).toContain('Léa');
  expect(demander).not.toHaveBeenCalled();
});

const suite = {
  ecran: 'source',
  idea: 'Tino ouvre la porte',
  bible: { nom: 'Les Pressés', episode: 2, personnages: 'TINO · Citron, garagiste' },
};
const remplir = async (libelle, valeur) => {
  const champ = [...target.querySelectorAll('label')].find((l) => l.textContent.trim() === libelle).querySelector('input, textarea');
  champ.value = valeur;
  champ.dispatchEvent(new Event('input', { bubbles: true }));
  await tick();
};

test('un nouveau personnage s’ajoute à la suite, et un nom de la série bloque la demande en disant pourquoi', async () => {
  await ouvrir(suite);
  bouton('Ajouter un personnage').click();
  await tick();
  await tick();
  expect(document.activeElement.id).toBe('nouveau-0');
  await remplir('Nom', 'Tino');
  expect(bouton('Continuer').disabled).toBe(true);
  expect(bouton('Continuer').title).toContain('Tino est déjà dans la série');
  await remplir('Nom', 'Bruno');
  await remplir('Rôle dans l’épisode', 'Le nouveau patron');
  expect(bouton('Continuer').disabled).toBe(false);
  expect(draft.d.nouveaux).toEqual([{ nom: 'Bruno', role: 'Le nouveau patron', type: '' }]);
  bouton('Retirer').click();
  await tick();
  expect(draft.d.nouveaux).toBeUndefined();
});

test('un premier film ne propose pas de nouveau personnage : ils le sont tous', async () => {
  await ouvrir({ ecran: 'source', idea: 'Le pari' });
  expect(bouton('Ajouter un personnage')).toBeUndefined();
});
