import { mount, unmount } from 'svelte';
import { assert, expect, test, vi } from 'vitest';
import Button from '../src/components/ui/Button.svelte';
import Switch from '../src/components/ui/Switch.svelte';

test('le libellé principal reste lisible sur le dégradé et sur une ligne dans une carte étroite', async () => {
  const target = document.createElement('div');
  const app = mount(Button, { target, props: { variant: 'primary' } });
  const button = target.querySelector('button');
  assert(button);
  expect(button.classList.contains('bg-drama')).toBe(true);
  expect(button.classList.contains('text-on-accent')).toBe(true);
  expect(button.classList.contains('whitespace-nowrap')).toBe(true);
  expect(button.type).toBe('button');
  await unmount(app);
});

test.each(['primary', 'secondary', 'ghost', 'danger-ghost'] as const)(
  '%s inactif reste lisible et ne lance aucune demande',
  async (variant) => {
    const target = document.createElement('div');
    const onclick = vi.fn();
    const app = mount(Button, { target, props: { variant, disabled: true, onclick } });
    const button = target.querySelector('button');
    assert(button);
    expect(button.disabled).toBe(true);
    expect(button.classList.contains('text-disabled-fg')).toBe(true);
    // Garder les actions discrètes en retrait et permettre le survol du motif d'indisponibilité.
    expect(button.classList.contains('bg-disabled-bg')).toBe(!variant.endsWith('ghost'));
    expect(button.classList.contains('border-dashed')).toBe(variant.endsWith('ghost'));
    expect(button.classList.contains('pointer-events-none')).toBe(false);
    expect(button.className).not.toContain('bg-drama');
    button.click();
    expect(onclick).not.toHaveBeenCalled();
    await unmount(app);
  },
);

test('une demande en cours interdit le double envoi', async () => {
  const target = document.createElement('div');
  const app = mount(Button, { target, props: { loading: true } });
  expect(target.querySelector('button:disabled[aria-busy=true] svg')).toBeTruthy();
  await unmount(app);
});

test('le lecteur d’écran suit la valeur du choix après activation', async () => {
  const target = document.createElement('div');
  const onchange = vi.fn();
  const app = mount(Switch, { target, props: { label: 'Joindre les images', onchange } });
  const toggle = target.querySelector<HTMLButtonElement>('[role=switch]');
  assert(toggle);
  expect(toggle.getAttribute('aria-checked')).toBe('false');
  toggle.click();
  await Promise.resolve();
  expect(onchange).toHaveBeenCalledWith(true);
  expect(toggle.getAttribute('aria-checked')).toBe('true');
  await unmount(app);
});
