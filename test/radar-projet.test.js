import { mount, tick, unmount } from 'svelte';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { fixture } from './load';

const records = vi.hoisted(() => new Map());
vi.mock('../src/lib/db', () => ({
  projectNameKey: (key) => `__name:${key}`,
  attendreEcritures: vi.fn(async () => {}),
  get: vi.fn(async (s, k) => records.get(`${s}/${k}`)),
  put: vi.fn(async (s, k, v) => records.set(`${s}/${k}`, v)),
  commit: vi.fn(async (rows) => {
    for (const [s, k, v] of rows) records.set(`${s}/${k}`, v);
  }),
  keys: vi.fn(async (s) => [...records.keys()].filter((k) => k.startsWith(`${s}/`)).map((k) => k.slice(s.length + 1))),
}));
vi.mock('../src/lib/tiktok', async (original) => ({ ...(await original()), readTikTok: vi.fn() }));

import SourceAcquire from '../src/components/create/SourceAcquire.svelte';
import Transcript from '../src/components/create/Transcript.svelte';
import { draft } from '../src/lib/draft.svelte';
import { langues } from '../src/lib/platform/transcription';
import { loadProjects, production, projects } from '../src/lib/production.svelte';
import { LANGUES } from '../src/lib/radar';
import { contexteRadar } from '../src/lib/radarProjet';
import * as speech from '../src/lib/speech';
import { readTikTok } from '../src/lib/tiktok';

const video = '7700000000000000001';
const url = `https://www.tiktok.com/@exemple/video/${video}`;
const autre = 'https://www.tiktok.com/@autre/video/7700000000000000002';
const pistes = { actions: ['Annonce le conflit dans le titre.'] };
const contexte = { pistes, lang: 'spanish', nom: 'Guerre des fruits · ES' };
const page = { info: { desc: 'La guerra de las frutas', author: 'exemple', duration: 40 }, subs: [] };
const titres = () => projects.list.map((p) => p.title);

beforeEach(() => {
  records.clear();
  projects.list = [];
  readTikTok.mockReset().mockResolvedValue(page);
  draft.reset();
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const releve = (code, lecture) => ({
  toutes: [{ auteur: 'exemple', video }],
  profiles: code ? { exemple: code } : {},
  lectures: lecture ? { [video]: lecture } : {},
});

test('la langue de la chaîne devient celle de la transcription, et une langue inconnue garde son nom', () => {
  // Le pays visé précise le public, pas la langue parlée.
  expect(contexteRadar(url, releve('ES-MX')).lang).toBe('spanish');
  const connues = Object.keys(LANGUES).filter((code) => Object.hasOwn(langues, contexteRadar(url, releve(code)).lang));
  expect(connues).toEqual(['FR', 'ES', 'PT', 'EN', 'DE', 'IT', 'AR']);
  // « french » par défaut ferait transcrire une vidéo roumaine en français sans prévenir.
  expect(contexteRadar(url, releve('RO')).lang).toBe('roumain');
  expect(contexteRadar(url, releve()).lang).toBeUndefined();
});

test('le projet porte l’idée lue en français, et seulement si la légende en disait une', () => {
  expect(contexteRadar(url, releve('ES-MX', { concept: 'belle-mère voleuse' })).nom).toBe('Belle-mère voleuse · ES');
  expect(contexteRadar(url, releve('ES', { concept: '' })).nom).toBeUndefined();
  expect(contexteRadar(url, releve('ES')).nom).toBeUndefined();
});

test.each(['échec', 'arrêt'])(
  'après un %s de TikTok, le lien reste affiché sans projet créé et Récupérer reprend pistes et langue',
  async (cas) => {
    if (cas === 'échec') readTikTok.mockRejectedValueOnce(new Error('TikTok a refusé la page (403).'));
    else
      readTikTok.mockImplementationOnce(async () => {
        draft.abort();
        return page;
      });
    const target = document.createElement('div');
    const app = mount(SourceAcquire, { target, props: { modelSize: '80 Mo' } });
    try {
      await draft.fetchTikTok(url, false, contexte);
      await tick();
      // Un projet enregistré ici serait vide, et le Radar masquerait la vidéo comme déjà adaptée.
      expect([...records.keys()]).toEqual([]);
      expect(draft.d.id).toBe('');
      expect(draft.hasContent()).toBe(false);
      expect(target.querySelector('#cUrl').value).toBe(url);
      expect(target.textContent).toContain('en espagnol');
      target.querySelector('form').dispatchEvent(new Event('submit', { cancelable: true }));
      await vi.waitFor(() => expect(draft.d.url).toBe(url));
      expect(records.get(`state/draft:${draft.d.id}`)).toMatchObject({ url, pistesRadar: pistes, lang: 'spanish' });
      await vi.waitFor(() => expect(titres()).toEqual([contexte.nom]));
    } finally {
      await unmount(app);
    }
  },
);

test('déposer le MP4 après un refus de TikTok garde le lien, la langue, les pistes et le nom du Radar', async () => {
  // C'est ce que demande le message d'erreur. Sans le lien, le Radar reproposerait la vidéo et l'espagnol serait transcrit en français.
  vi.spyOn(draft, 'makeFrames').mockResolvedValue();
  const confirmer = vi.fn(() => false);
  vi.stubGlobal('confirm', confirmer);
  readTikTok.mockRejectedValueOnce(new Error('403'));
  await draft.fetchTikTok(url, false, contexte);
  const mp4 = new File(['clip'], 'video.mp4', { type: 'video/mp4' });
  await draft.dropVideo(mp4);
  expect(confirmer.mock.calls[0][0]).toContain('choisie dans le Radar');
  expect([...records.keys()]).toEqual([]);
  confirmer.mockReturnValue(true);
  await draft.dropVideo(mp4);
  expect(records.get(`state/draft:${draft.d.id}`)).toMatchObject({ url, lang: 'spanish', pistesRadar: pistes });
  expect(titres()).toEqual([contexte.nom]);
});

test('un autre lien ne reprend ni les pistes, ni la langue, ni le nom de la vidéo du Radar', async () => {
  readTikTok.mockRejectedValueOnce(new Error('403'));
  await draft.fetchTikTok(url, false, contexte);
  // Le champ annonce la langue du lien saisi avant même l'envoi.
  expect(draft.langPour(autre)).toBe('french');
  await draft.fetchTikTok(autre);
  expect(draft.d).toMatchObject({ url: autre, lang: 'french' });
  expect(draft.d.pistesRadar).toBeUndefined();
  expect(titres()).toEqual(['La guerra de las frutas']);
  // Même règle une fois la vidéo du Radar lue, quand on change de source dans le projet.
  draft.reset();
  await draft.fetchTikTok(url, false, contexte);
  await draft.fetchTikTok(autre);
  expect(draft.d).toMatchObject({ url: autre, lang: 'french' });
  expect(draft.d.pistesRadar).toBeUndefined();
});

test('relire la même vidéo garde ses pistes et la langue corrigée à la main', async () => {
  // Sans vidéo téléchargée, le créateur clique à nouveau sur Récupérer : ses choix doivent survivre.
  await draft.fetchTikTok(url, false, contexte);
  draft.d.lang = 'portuguese';
  await draft.fetchTikTok(`${url}?lang=fr`);
  expect(draft.d).toMatchObject({ lang: 'portuguese', pistesRadar: pistes });
  // Une langue choisie à la main reste un réglage du créateur, même pour une autre vidéo.
  await draft.fetchTikTok(autre);
  expect(draft.d.lang).toBe('portuguese');
});

test('un nouveau projet repart en français, sans le lien du Radar', async () => {
  readTikTok.mockRejectedValueOnce(new Error('403'));
  await draft.fetchTikTok(url, false, contexte);
  draft.reset();
  expect(draft.amorce).toBeNull();
  expect(draft.langPour(url)).toBe('french');
});

test('une langue que la transcription locale ignore se dit à l’écran et rien ne se transcrit en français', async () => {
  vi.spyOn(draft, 'makeFrames').mockResolvedValue();
  const recognize = vi.spyOn(speech, 'recognize').mockResolvedValue({ text: 'Bonjour' });
  readTikTok.mockResolvedValue({ ...page, video: { index: 0, total: 1, blob: new Blob(['clip'], { type: 'video/mp4' }) } });
  await draft.fetchTikTok(url, true, { lang: 'roumain', nom: 'Guerre des fruits · RO' });
  expect(recognize).not.toHaveBeenCalled();
  expect(titres()).toEqual(['Guerre des fruits · RO']);
  const target = document.createElement('div');
  const app = mount(Transcript, { target, props: { modelSize: '80 Mo' } });
  const bouton = () => [...target.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Transcrire la vidéo');
  try {
    await tick();
    expect(target.querySelector('select').selectedOptions[0].textContent).toBe('roumain, non prise en charge');
    expect(target.querySelector('#langueInconnue').textContent).toContain('Vidéo en roumain');
    expect(bouton().disabled).toBe(true);
    // Une variante garde l'avertissement, pas un français inventé.
    await draft.variant(projects.list[0]);
    expect(draft.d.lang).toBe('roumain');
    // Le créateur garde la main si la chaîne s'est trompée de langue.
    draft.d.lang = 'french';
    await tick();
    expect(bouton().disabled).toBe(false);
    const ecrire = vi.spyOn(window.studio.stockage, 'ecrire');
    await draft.transcribe();
    expect(recognize).toHaveBeenCalledOnce();
    // Le modèle est là : l’app s’en souvient au prochain lancement et ne redemande plus de clic.
    expect(ecrire).toHaveBeenCalledWith({ transcription: { modele: true } });
  } finally {
    await unmount(app);
    draft.modelePret = false;
  }
});

test('le nom venu du Radar reste au brouillon : le film prend le titre du scénario et le créateur peut renommer', async () => {
  await draft.fetchTikTok(url, false, contexte);
  const cle = `draft:${draft.d.id}`;
  await production.importText(fixture('conforme'), 'claude', JSON.parse(JSON.stringify(draft.d)));
  await loadProjects();
  expect(projects.list.find((p) => p.key.startsWith('pkg:')).title).toBe('La Robe Volée');
  expect(projects.list.find((p) => p.key === cle).title).toBe(contexte.nom);
  // Avec deux titres différents, seul ce lien dit à la barre latérale qu’il s’agit du même projet.
  expect(projects.list.find((p) => p.key.startsWith('pkg:')).brouillon).toBe(cle);
  await production.renameProject(cle, 'Mon titre');
  await loadProjects();
  expect(projects.list.find((p) => p.key === cle).title).toBe('Mon titre');
});

test('deux parties d’une série donnent deux projets que l’on distingue dans la liste', () => {
  const r = { toutes: [{ video, auteur: 'exemple' }], profiles: { exemple: 'ES' }, lectures: { [video]: { concept: 'disparus' } } };
  expect(contexteRadar(url, r).nom).toBe('Disparus · ES');
  r.lectures[video] = { concept: 'disparus', serie: 'appétit criminel', episode: 3 };
  expect(contexteRadar(url, r).nom).toBe('Appétit criminel · partie 3 · ES');
});
