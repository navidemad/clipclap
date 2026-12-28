import { mount, tick, unmount } from 'svelte';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import SubtitleEditor from '../src/components/SubtitleEditor.svelte';
import { mdToHtml, parsePackage } from '../src/lib/parse';
import { production } from '../src/lib/production.svelte';
import { fixture } from './load';

let app;
let target;
beforeEach(() => {
  production.pkg = parsePackage(mdToHtml(fixture('conforme')));
  production.state = { jobs: {} };
  production.buildJobs();
  target = document.createElement('div');
});
afterEach(async () => {
  if (app) await unmount(app);
  app = undefined;
  vi.restoreAllMocks();
});
const bouton = (texte) => [...target.querySelectorAll('button')].find((b) => b.textContent.trim() === texte);
const attendre = () => new Promise((ok) => setTimeout(ok));
function ouvrir(timing) {
  const [scene] = production.prises;
  app = mount(SubtitleEditor, { target, props: { scene: { ...scene, timing } } });
}

// Un calage se juge à l’écoute : s’il est pire, il faut pouvoir revenir aux temps d’avant sans les avoir notés.
test('le dernier calage s’annule et rend les temps d’avant', async () => {
  const props = production.state;
  const avant = [{ start: 0.5, end: 1.2 }];
  const enregistrer = vi.spyOn(production, 'setTiming').mockImplementation(async (_, choix) => {
    props.essai = choix;
    return 'Temps enregistrés.';
  });
  const [scene] = production.prises;
  props.essai = avant;
  app = mount(SubtitleEditor, {
    target,
    props: {
      get scene() {
        return { ...scene, timing: props.essai };
      },
    },
  });
  expect(bouton('Annuler le dernier calage')).toBeUndefined();
  bouton('Revenir à l’estimation').click();
  await attendre();
  await tick();
  bouton('Annuler le dernier calage').click();
  await attendre();
  await tick();
  expect(enregistrer).toHaveBeenLastCalledWith(scene.n, avant);
  expect(target.textContent).toContain('Dernier calage annulé.');
  expect(bouton('Annuler le dernier calage')).toBeUndefined();
});

test('une position choisie dit qu’elle est enregistrée, ou qu’elle ne l’est pas', async () => {
  ouvrir();
  const place = vi.spyOn(production, 'setPosition').mockResolvedValueOnce(true).mockResolvedValueOnce(undefined);
  const centre = [...target.querySelectorAll('[role=group] button')].at(-1);
  centre.click();
  await attendre();
  await tick();
  expect(target.textContent).toContain('✓ Position enregistrée');
  centre.click();
  await attendre();
  await tick();
  expect(target.textContent).toContain('Position non enregistrée');
  expect(place).toHaveBeenCalledTimes(2);
});
