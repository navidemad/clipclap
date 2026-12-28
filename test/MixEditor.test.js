import { mount, tick, unmount } from 'svelte';
import { expect, test, vi } from 'vitest';
import MixEditor from '../src/components/MixEditor.svelte';
import { production } from '../src/lib/production.svelte';
import { fixture, parse } from './load';

test('la taille se juge sur la réplique la plus longue, même après un changement de scénario', async () => {
  const target = document.createElement('div');
  production.pkg = parse.parsePackage(parse.mdToHtml(fixture('conforme')));
  const app = mount(MixEditor, { target });
  try {
    const subtitle = () => target.querySelector('figure [aria-live="polite"]').textContent.trim();
    expect(subtitle()).toBe("C'était toi. Depuis le début.");
    production.pkg.scenes[2].vid = '';
    await tick();
    expect(subtitle()).toBe('Ma robe ?! Qui a fait ça ?');
    production.pkg.scenes[0].vid = '';
    await tick();
    expect(subtitle()).toBe("Je n'ai rien vu.");
    production.pkg = undefined;
    await tick();
    expect(subtitle()).toMatch(/^Exemple/);
  } finally {
    await unmount(app);
  }
});

test('la coupe des blancs est cochée pour un ancien film, et la décocher s’enregistre avec les autres réglages', async () => {
  const target = document.body.appendChild(document.createElement('div'));
  production.pkg = parse.parsePackage(parse.mdToHtml(fixture('conforme')));
  production.state.mix = { font: 12, marginV: 85, outline: 1, yellow: true, mots: false };
  const setMix = vi.spyOn(production, 'setMix').mockResolvedValue(true);
  const app = mount(MixEditor, { target });
  try {
    await tick();
    const label = [...target.querySelectorAll('label')].find((l) =>
      l.textContent.includes('Couper les blancs au début et à la fin des scènes'),
    );
    const cases = label.querySelector('input');
    expect(cases.checked).toBe(true);
    cases.click();
    target.querySelector('form').dispatchEvent(new Event('submit', { cancelable: true }));
    await tick();
    expect(setMix.mock.calls[0][0]).toMatchObject({ font: 12, couper: false });
  } finally {
    setMix.mockRestore();
    production.state.mix = undefined;
    await unmount(app);
    target.remove();
  }
});

test('une vignette montre le vrai rendu de chaque choix, et un ancien réglage reste celui du film tant qu’on n’en change pas', async () => {
  const target = document.body.appendChild(document.createElement('div'));
  production.pkg = parse.parsePackage(parse.mdToHtml(fixture('conforme')));
  // « Moyen » n’a plus de vignette pour les autres films : celui-ci la garde.
  production.state.mix = { font: 11, marginV: 70, outline: 2, yellow: true, mots: false };
  const setMix = vi.spyOn(production, 'setMix').mockResolvedValue(true);
  const app = mount(MixEditor, { target });
  try {
    await tick();
    const groupe = (nom) => [...target.querySelectorAll('fieldset')].find((f) => f.querySelector('legend')?.textContent === nom);
    const choix = (nom, valeur) => [...groupe(nom).querySelectorAll('label')].find((l) => l.textContent.trim().endsWith(valeur));
    expect(choix('Taille', 'Moyen').querySelector('input').checked).toBe(true);
    expect(choix('Contour', 'Très fin')).toBeUndefined();
    // La vignette passe par le même rendu que le film, pas par une image d’illustration.
    const rendu = choix('Contour', 'Épais').querySelector('figure .text-center');
    expect(rendu.querySelectorAll('span')).not.toHaveLength(0);
    // Toujours blanc, mot par mot, jamais petit, même pour un film réglé autrement.
    expect(rendu.style.color).toBe('');
    expect(groupe('Couleur') ?? groupe('Affichage') ?? choix('Taille', 'Petit')).toBeUndefined();
    expect(target.textContent).not.toMatch(/musique/i);
    choix('Contour', 'Fin').querySelector('input').click();
    await tick();
    target.querySelector('form').dispatchEvent(new Event('submit', { cancelable: true }));
    await tick();
    expect(setMix.mock.calls[0][0]).toMatchObject({ font: 11, outline: 1 });
  } finally {
    setMix.mockRestore();
    production.state.mix = undefined;
    await unmount(app);
    target.remove();
  }
});
