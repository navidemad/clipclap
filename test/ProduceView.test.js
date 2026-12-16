import { mount, tick, unmount } from 'svelte';
import { expect, test, vi } from 'vitest';
import ProduceView from '../src/components/ProduceView.svelte';
import { production } from '../src/lib/production.svelte';
import { fixture, parse } from './load';

test('un résultat en attente se récupère sans nouvelle génération ni troisième alerte', async () => {
  production.pkg = parse.parsePackage(parse.mdToHtml(fixture('conforme')));
  production.buildJobs();
  const id = 'char:MAELLE';
  production.state.jobs[id] = { st: 'err', pendingResult: true, request: { id: 'demande' }, err: 'Délai dépassé' };
  const collect = vi.spyOn(production, 'collectOne').mockResolvedValue();
  const retry = vi.spyOn(production, 'runOne').mockResolvedValue();
  vi.spyOn(production, 'absent').mockResolvedValue([]);
  const target = document.createElement('div');
  const app = mount(ProduceView, { target, props: { onview: vi.fn() } });
  try {
    expect(target.querySelector('[aria-label="À régler"]')).toBeNull();
    expect(target.querySelector('[aria-label="Avancement"]').textContent).toContain('Récupérer : Planche de Maëlle');
    expect(target.textContent).not.toContain('Récupère d’abord le résultat de');
    const card = target.querySelector('article');
    expect(card.textContent).toContain('À récupérer');
    const menu = card.querySelector('details');
    for (const action of ['Allonger le délai', 'une génération de plus', 'Demander une nouvelle image']) {
      expect(menu.textContent).toContain(action);
    }
    const buttons = [...card.querySelectorAll('button')].filter((b) => !b.closest('details') && b.textContent.includes('Récupérer'));
    expect(buttons).toHaveLength(1);
    buttons[0].click();
    expect(collect).toHaveBeenCalledWith(id);
    expect(retry).not.toHaveBeenCalled();
    production.state.jobs['char:INES'] = { st: 'err', err: 'Page introuvable' };
    await tick();
    const panel = target.querySelector('details[aria-label="À régler"]');
    expect(panel.open).toBe(true);
    expect(target.querySelector('[aria-label="Avancement"] [role="status"]').classList.contains('sr-only')).toBe(false);
    expect(panel.querySelector('button[aria-label="Voir · Planche de Inès"]')).toBeTruthy();
    expect(retry).not.toHaveBeenCalled();
    expect(panel.querySelectorAll('li')).toHaveLength(2);
    expect(panel.querySelector('summary').textContent).toContain('À régler (2)');
    delete production.state.jobs[id];
    await tick();
    const relance = [...target.querySelectorAll('[aria-label="À régler"] button')].find((b) => b.textContent.includes('Réessayer'));
    relance.click();
    expect(retry).toHaveBeenCalledExactlyOnceWith('char:INES');
    delete production.state.jobs['char:INES'];
  } finally {
    await unmount(app);
    vi.restoreAllMocks();
  }
});

test('les vidéos suffisent au montage même si les planches et la miniature sont absentes', async () => {
  production.pkg = parse.parsePackage(parse.mdToHtml(fixture('conforme')));
  production.state = { jobs: {}, clipSeconds: { 'video:1': 6.04 } };
  production.buildJobs();
  production.ready = { 'video:1': true, 'video:2': true, 'video:3': true, 'scene:1': true };
  production.urls = { 'scene:1': 'blob:portrait', 'video:2': 'blob:clip' };
  vi.spyOn(production, 'absent').mockResolvedValue([]);
  const prepare = vi.spyOn(production, 'exportMontage').mockResolvedValue();
  const target = document.createElement('div');
  const app = mount(ProduceView, { target, props: { onview: vi.fn() } });
  try {
    await tick();
    const action = target.querySelector('[aria-label="Avancement"] button');
    expect(action.textContent).toContain('Préparer le montage');
    action.click();
    expect(prepare).toHaveBeenCalledOnce();
    const shots = target.querySelectorAll('[aria-label="Scènes"] button');
    expect(shots[0].querySelector('img').classList.contains('object-top')).toBe(true);
    expect(shots[0].textContent).toContain('6,04 s');
    expect(shots[0].textContent).toContain('Ma robe');
    expect(shots[1].querySelector('video').getAttribute('src')).toBe('blob:clip');
    expect(target.querySelector('[aria-labelledby="tFilm"]').textContent).not.toContain('À récupérer');
    expect(target.querySelector('#tFeed')).toBeNull();
    shots[1].click();
    await tick();
    expect(target.querySelector('#tScene').textContent).toContain('Scène 2');
  } finally {
    await unmount(app);
    vi.restoreAllMocks();
    production.ready = {};
    production.urls = {};
    production.state = { jobs: {} };
  }
});

test('pendant une nouvelle préparation, les anciens scripts et les boutons de génération restent masqués', async () => {
  production.pkg = parse.parsePackage(parse.mdToHtml(fixture('conforme')));
  production.buildJobs();
  production.state = { jobs: {}, exported: 1 };
  production.ready = { 'video:1': true, 'video:2': true, 'video:3': true };
  production.running = true;
  production.progress.montage = { id: 'montage', title: 'Préparation du montage', stage: 'Copie du fichier 2 sur 6', since: Date.now() };
  vi.spyOn(production, 'absent').mockResolvedValue([]);
  const target = document.createElement('div');
  const app = mount(ProduceView, { target, props: { onview: vi.fn() } });
  try {
    const progress = target.querySelector('[aria-label="Avancement"]');
    expect(progress.textContent).toContain('Copie du fichier 2 sur 6');
    expect(progress.textContent).not.toMatch(/Arrêter|Prêt à lancer/);
    expect(target.querySelector('#tMontage')).toBeNull();
    delete production.progress.montage;
    production.running = false;
    production.montageError = 'Copie interrompue';
    await tick();
    expect(target.querySelector('[role=alert]').textContent).toContain('Copie interrompue');
    expect(production.currentStatus()).toMatch(/^À régler.*montage/i);
    expect(target.querySelector('#tMontage')).toBeNull();
    production.montageError = '';
    await tick();
    expect(target.querySelector('#tMontage').textContent).toContain('Assemble ton film');
  } finally {
    await unmount(app);
    vi.restoreAllMocks();
    delete production.progress.montage;
    production.running = false;
    production.montageError = '';
    production.ready = {};
    production.state = { jobs: {} };
  }
});
