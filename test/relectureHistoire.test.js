import { mount, tick, unmount } from 'svelte';
import { expect, test, vi } from 'vitest';

vi.mock('../src/lib/acp', () => ({ acp: vi.fn() }));

import CreateView from '../src/components/CreateView.svelte';
import RelectureHistoire from '../src/components/create/RelectureHistoire.svelte';
import { acp } from '../src/lib/acp';
import { draft } from '../src/lib/draft.svelte';
import { demandeRelectureHistoire, demandeRetouches, lireRelectureHistoire } from '../src/lib/relectureHistoire';
import { read } from './load.js';

const retouche = (titre) => ({ titre, pourquoi: 'Trop de gestes.', demande: `Allège : ${titre}` });
const lire = (r) => lireRelectureHistoire(JSON.stringify(r));

test('une relecture sans rien à faire, ou un défaut sans correction, ne laisse pas le créateur sans réponse claire', () => {
  expect(lire({ verdict: 'prete', avis: 'Tout tient.', points: [] })).toEqual({ avis: 'Tout tient.', retouches: [] });
  expect(lire({ verdict: 'a_retoucher', avis: 'Presque.', points: [retouche('Scène 5')] }).retouches).toHaveLength(1);
  for (const refuse of [
    { verdict: 'a_retoucher', avis: 'Presque.', points: [] },
    { verdict: 'prete', avis: 'Tout tient.', points: [retouche('Scène 5')] },
    { verdict: 'a_retoucher', avis: 'Presque.', points: [{ ...retouche('Scène 5'), demande: '' }] },
    { verdict: 'a_retoucher', avis: 'Presque.', points: [1, 2, 3, 4, 5, 6].map((n) => retouche(`Scène ${n}`)) },
  ])
    expect(lire(refuse)).toBeUndefined();
  expect(lireRelectureHistoire('Très bonne histoire !')).toBeUndefined();
});

test('après des retouches appliquées, la relecture suivante est moins exigeante : sinon elle ne dit jamais « prête »', () => {
  const donnees = (turns) =>
    JSON.parse(demandeRelectureHistoire('Consigne', turns, 'Texte source', 'Nimbora').split('\n').slice(1).join('\n'));
  const debut = [
    { who: 'me', text: 'METAPROMPT' },
    { who: 'claude', text: 'Version 1' },
  ];
  expect(donnees(debut)).toEqual({ reglages: 'Nimbora', source: 'Texte source', echanges: [{ de: 'IA', texte: 'Version 1' }] });
  const suite = [...debut, { who: 'me', text: demandeRetouches([retouche('Scène 5')]) }, { who: 'claude', text: 'Version 2' }];
  expect(donnees(suite)).toMatchObject({ deja_relue: true, echanges: [{}, { de: 'créateur' }, { texte: 'Version 2' }] });
  // Une simple modification libre n’est pas une relecture.
  expect(donnees([...debut, { who: 'me', text: 'Change la fin' }, debut[1]]).deja_relue).toBeUndefined();
});

test('la relecture regarde aussi le milieu : c’est là que le spectateur du « Garage de Tino » décrochait, après une bonne accroche', () => {
  const points = read('src/public/prompt-relecture-histoire.txt')
    .split('\n')
    .filter((l) => l.startsWith('- le milieu'));
  expect(points).toHaveLength(1);
  // Les deux défauts du film : la vraie menace à 49 s sur 75, et chaque problème réglé dès la scène suivante.
  expect(points[0]).toMatch(/moitié/);
  expect(points[0]).toMatch(/réglé/);
});

// « La Consigne » (28 décembre 2026) : la relecture a ouvert le casier interdit entre deux scènes pour alléger la dernière, et laissé
// « T’as perdu ta place » juste avant « Lui aussi, il a ouvert », quand le héros risquait déjà de disparaître.
test('la relecture garde à l’écran le geste interdit et refuse une menace qui redescend avant la fin', () => {
  const lignes = read('src/public/prompt-relecture-histoire.txt').split('\n');
  const point = (debut) => lignes.filter((l) => l.startsWith(`- ${debut}`));
  expect(point('le geste que le film interdit')).toEqual([expect.stringMatching(/entre deux scènes.*retire un autre geste/)]);
  expect(point('les menaces')).toEqual([expect.stringMatching(/ce que le héros va perdre.*autant que la précédente.*dernière réplique/)]);
  // Une retouche qui ajoute des mots dit où prendre le temps.
  expect(point('demande')).toEqual([expect.stringMatching(/ajoutes des mots.*recompte.*85 %/)]);
});

test('l’idée du créateur part avec ses réglages : sans elle, la relecture réécrivait la dernière réplique qu’il avait imposée', async () => {
  vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response('Consigne'));
  draft.reset();
  Object.assign(draft.d, { phase: 'chat', idea: 'Octave dit « Lui aussi, il a ouvert. »', changes: 'Sans violence' });
  draft.d.turns = [{ who: 'claude', text: 'Version 1' }];
  acp.mockClear();
  acp.mockResolvedValueOnce({ data: JSON.stringify({ verdict: 'prete', avis: 'Tout tient.', points: [] }), cut: false });
  await draft.relire();
  expect(JSON.stringify(acp.mock.calls[0])).toMatch(/Lui aussi, il a ouvert.*Sans violence/);
  draft.reset();
});

// Une scène trop pleine ne se découvrait qu’une fois le scénario écrit, parfois la vidéo payée.
test('une scène trop pleine se voit à côté de la validation, et s’allège en un clic ou avec les retouches', async () => {
  vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response('Consigne'));
  const askChange = vi.spyOn(draft, 'askChange').mockResolvedValue(false);
  draft.reset();
  draft.d.phase = 'chat';
  draft.d.turns = [{ who: 'claude', text: read('test/fixtures/scene-trop-pleine.md') }];
  const target = document.body.appendChild(document.createElement('div'));
  const app = mount(CreateView, { target, props: { ondone: vi.fn() } });
  const bouton = (nom) => [...target.querySelectorAll('button')].find((b) => b.textContent.includes(nom));
  try {
    await tick();
    const lien = target.querySelector('a[href="#tropPleines"]');
    expect(lien.parentElement.textContent).toContain('Scène 2 trop pleine');
    expect(target.querySelector('#tropPleines').textContent).toMatch(/9.s de paroles sur 10.s/);
    // Le créateur reste libre de valider.
    expect(target.querySelector('#writeFilm').disabled).toBe(false);
    bouton('Faire alléger la scène').click();
    expect(askChange).toHaveBeenLastCalledWith(expect.stringMatching(/Scène 2.*Vise 8,5.s/));
    const points = [retouche('Scène 3')];
    acp.mockResolvedValueOnce({ data: JSON.stringify({ verdict: 'a_retoucher', avis: 'Presque.', points }), cut: false });
    await draft.relire();
    await tick();
    expect(bouton('Faire alléger')).toBeUndefined();
    bouton('Appliquer cette retouche').click();
    expect(askChange).toHaveBeenLastCalledWith(expect.stringMatching(/Allège : Scène 3[\s\S]*Scène 2.*Vise 8,5.s/));
    // Corrigée à la main, la scène ne se signale plus.
    draft.d.turns[0].text = draft.d.turns[0].text.replace('(10 s, 23 h 50', '(15 s, 23 h 50');
    await tick();
    expect(target.querySelector('#tropPleines')).toBeNull();
    expect(target.querySelector('a[href="#tropPleines"]')).toBeNull();
  } finally {
    await unmount(app);
    target.remove();
    askChange.mockRestore();
    draft.reset();
  }
});

test('une retouche décochée ne part pas à l’auteur', async () => {
  const target = document.body.appendChild(document.createElement('div'));
  const onappliquer = vi.fn();
  const relecture = { avis: 'Presque.', retouches: [retouche('Scène 5'), retouche('Scène 8')] };
  const app = mount(RelectureHistoire, { target, props: { relecture, auteur: 'Claude', disabled: false, onappliquer } });
  const bouton = () => target.querySelector('button');
  expect(bouton().textContent).toContain('ces 2 retouches');
  const cases = target.querySelectorAll('input');
  cases[0].click();
  await tick();
  bouton().click();
  expect(onappliquer).toHaveBeenCalledWith([relecture.retouches[1]]);
  cases[1].click();
  await tick();
  expect(bouton().disabled).toBe(true);
  await unmount(app);
  target.remove();
});

test('deux retouches au même titre s’affichent et se refusent séparément : la page plantait et perdait l’avis', async () => {
  const target = document.body.appendChild(document.createElement('div'));
  const onappliquer = vi.fn();
  const points = ['Coupe le début.', 'Coupe la fin.'].map((demande) => ({ ...retouche('Allège le dialogue'), demande }));
  const relecture = lire({ verdict: 'a_retoucher', avis: 'Presque.', points });
  const app = mount(RelectureHistoire, { target, props: { relecture, auteur: 'Claude', disabled: false, onappliquer } });
  target.querySelector('input').click();
  await tick();
  target.querySelector('button').click();
  expect(onappliquer).toHaveBeenCalledWith([relecture.retouches[1]]);
  await unmount(app);
  target.remove();
});

test('l’avis ne vaut que pour la version relue, et une réponse coupée ne passe pas pour un avis', async () => {
  vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response('Consigne'));
  draft.reset();
  draft.d.phase = 'chat';
  draft.d.turns = [{ who: 'claude', text: 'Version 1' }];
  const data = JSON.stringify({ verdict: 'prete', avis: 'Tout tient.', points: [] });
  acp.mockResolvedValueOnce({ data, cut: true });
  await draft.relire();
  expect(draft.relecture).toBeUndefined();
  acp.mockResolvedValueOnce({ data, cut: false });
  await draft.relire();
  expect(draft.relecture).toEqual({ avis: 'Tout tient.', retouches: [] });
  expect(draft.d.turns).toHaveLength(1);
  draft.d.turns.push({ who: 'me', text: 'Change la fin' }, { who: 'claude', text: 'Version 2' });
  expect(draft.relecture).toBeUndefined();
  draft.reset();
});

test('des retouches cochées passent avant la validation : deux boutons principaux feraient valider une histoire à reprendre', async () => {
  vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response('Consigne'));
  draft.reset();
  draft.d.phase = 'chat';
  draft.d.turns = [{ who: 'claude', text: 'Version 1' }];
  const points = [retouche('Scène 5'), retouche('Scène 8')];
  acp.mockResolvedValueOnce({ data: JSON.stringify({ verdict: 'a_retoucher', avis: 'Presque.', points }), cut: false });
  await draft.relire();
  const target = document.body.appendChild(document.createElement('div'));
  const app = mount(CreateView, { target, props: { ondone: vi.fn() } });
  const principaux = () => [...target.querySelectorAll('button.bg-drama')].map((b) => b.textContent.trim());
  try {
    await tick();
    expect(principaux()).toEqual(['Appliquer ces 2 retouches']);
    expect(target.querySelector('#writeFilm').disabled).toBe(false);
    // Tout refuser, c’est garder l’histoire : la validation redevient la suite.
    for (const c of target.querySelectorAll('[aria-label="Relecture de l’histoire"] input')) c.click();
    await tick();
    expect(principaux()).toEqual(['Valider l’adaptation et écrire le scénario']);
  } finally {
    await unmount(app);
    target.remove();
    draft.reset();
  }
});
