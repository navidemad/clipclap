import { mount, unmount } from 'svelte';
import { afterEach, expect, test, vi } from 'vitest';

const base = vi.hoisted(() => ({ pkgs: {}, state: {} }));
vi.mock('../src/lib/db', async (original) => ({
  ...(await original()),
  get: async (magasin, cle) => base[magasin][cle],
  keys: async (magasin) => Object.keys(base[magasin]),
}));

import HistoireFilm from '../src/components/produce/HistoireFilm.svelte';
import { texteDesTours, texteDuHtml } from '../src/lib/texteBrut';
import { fixture, parse } from './load';

const ia = (etape, text) => ({ who: 'claude', text, ecriture: { etape, dureeMs: 1, caracteresRecus: 1, compact: false } });
const moi = (text) => ({ who: 'me', text });
let app;
let target;
async function lire(tours) {
  const html = parse.mdToHtml(fixture('conforme'));
  base.pkgs = { f1: { id: 'f1', title: 'La Robe Volée', html, added: 0, origin: 'claude', ...(tours && { draftId: 'd1' }) } };
  base.state = tours ? { 'draft:d1': { id: 'd1', turns: tours } } : {};
  const film = parse.parsePackage(html);
  film.id = 'f1';
  target = document.createElement('div');
  document.body.append(target);
  app = mount(HistoireFilm, { target, props: { film, retour: 'Retour au montage', onview: vi.fn(), onretour: vi.fn() } });
  [...target.querySelectorAll('button')].find((b) => b.textContent.includes('Lire le texte complet')).click();
  await vi.waitFor(() => expect(target.querySelector('dialog[open] textarea').value).not.toBe(''));
  return target.querySelector('dialog[open]');
}
afterEach(async () => {
  if (app) await unmount(app);
  target?.remove();
  app = target = undefined;
});

test('l’Histoire d’un film rend la réponse de l’IA entière, suites comprises et sans les échanges d’avant', async () => {
  const fenetre = await lire([
    moi('Adapte'),
    ia('Adaptation', 'Ma proposition'),
    moi('Écris'),
    ia('Scénario', '# HISTOIRE : La Robe\n## SCÈNE 1\n[SUITE]'),
    moi('SUITE'),
    ia('Suite', '## SCÈNE 2'),
  ]);
  expect(fenetre.querySelector('textarea').value).toBe('# HISTOIRE : La Robe\n## SCÈNE 1\n\n## SCÈNE 2');
  expect(fenetre.textContent).toContain('tel que l’IA l’a écrit');
});

test('un film sans réponse d’origine montre son scénario enregistré, et ne le fait pas passer pour celui de l’IA', async () => {
  const fenetre = await lire();
  expect(fenetre.querySelector('textarea').value).toContain('# 🎬 HISTOIRE : La Robe Volée');
  expect(fenetre.textContent).toContain('n’a pas été gardée');
  expect(fenetre.textContent).not.toContain('tel que l’IA l’a écrit');
});

test('seule la dernière rédaction compte : une version abandonnée ne s’y mélange pas', () => {
  const tours = [ia('Scénario', 'Ancien'), ia('Suite', 'Ancienne suite'), ia('Modification', 'Autre fin'), ia('Scénario', 'Nouveau')];
  expect(texteDesTours(tours)).toBe('Nouveau');
  expect(texteDesTours([ia('Scénario', 'Illisible'), ia('Réécriture', 'Refait'), ia('Suite', 'Fin')])).toBe('Refait\n\nFin');
});

test('un ancien brouillon sans nom d’étape ne rend pas un texte tronqué', () => {
  expect(texteDesTours([ia(undefined, 'Début'), ia(undefined, 'Fin')])).toBe('');
});

test('le scénario remis en texte se relit comme l’original', () => {
  const html = parse.mdToHtml(fixture('conforme'));
  expect(parse.parsePackage(parse.mdToHtml(texteDuHtml(html)))).toEqual(parse.parsePackage(html));
});
