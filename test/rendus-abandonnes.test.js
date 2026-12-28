// @vitest-environment node
// Un rendu interrompu laisse des centaines de Mo. On les reprend sans jamais toucher à autre chose sur le disque.
import { EventEmitter } from 'node:events';
import {
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, test, vi } from 'vitest';
import { Montages } from '../desktop/src/moteur/montages.ts';
import { rendre } from '../desktop/src/moteur/rendu.ts';
import { placeRendu, retirerAbandons, verifierPlace } from '../desktop/src/moteur/travail.ts';
import { defaultMix } from '../src/lib/mix.ts';

const disque = vi.hoisted(() => ({ libre: 0, refus: false }));
const lancer = vi.hoisted(() => vi.fn());
vi.mock('node:child_process', () => ({ spawn: lancer }));
vi.mock('node:fs/promises', async (importOriginal) => {
  const reel = await importOriginal();
  return {
    ...reel,
    statfs: async () => ({ bavail: disque.libre / 4096, bsize: 4096 }),
    rm: (...args) => (disque.refus ? Promise.reject(Object.assign(new Error('retenu'), { code: 'EBUSY' })) : reel.rm(...args)),
  };
});

const dossiers = [];
function dossier() {
  const d = realpathSync(mkdtempSync(join(tmpdir(), 'studio-abandons-')));
  dossiers.push(d);
  return d;
}
afterEach(() => {
  disque.refus = false;
  for (const d of dossiers.splice(0)) rmSync(d, { recursive: true, force: true });
});
const demarrer = (donnees) =>
  new Montages(
    donnees,
    {},
    {},
    () => ({}),
    '',
    () => {},
  );

test('le démarrage retire un rendu abandonné et ne touche à rien d’autre', async () => {
  const donnees = dossier();
  const ailleurs = dossier();
  writeFileSync(join(ailleurs, 'film.mp4'), 'précieux');
  const abandon = join(donnees, 'rendu-aB3xZ9');
  mkdirSync(join(abandon, 'polices'), { recursive: true });
  writeFileSync(join(abandon, '0.mp4'), 'x');
  // Un lien rangé dans le dossier abandonné part avec lui, jamais ce qu'il désigne.
  symlinkSync(ailleurs, join(abandon, 'lien'), 'junction');
  const gardes = [
    'rendu-aB3xZ', // cinq caractères
    'rendu-aB3xZ99', // sept
    'rendu-aB3-Z9', // tiret, jamais produit par mkdtemp
    'Rendu-aB3xZ9x',
    'mon rendu-aB3xZ9',
    'originaux',
  ];
  for (const nom of gardes) mkdirSync(join(donnees, nom));
  mkdirSync(join(donnees, 'originaux', 'rendu-aB3xZ9'));
  writeFileSync(join(donnees, 'rendu-fichie'), 'fichier au même nom');
  symlinkSync(ailleurs, join(donnees, 'rendu-lien00'), 'junction');

  demarrer(donnees);
  await vi.waitFor(() => expect(existsSync(abandon)).toBe(false));

  for (const nom of [...gardes, 'originaux/rendu-aB3xZ9', 'rendu-fichie', 'rendu-lien00'])
    expect(lstatSync(join(donnees, nom)), nom).toBeTruthy();
  expect(readFileSync(join(ailleurs, 'film.mp4'), 'utf8')).toBe('précieux');
});

test('un rendu lancé pendant le nettoyage garde son dossier', async () => {
  const donnees = dossier();
  mkdirSync(join(donnees, 'rendu-ancien'));
  const fin = retirerAbandons(donnees);
  // Créé juste après le relevé, avant la fin des suppressions.
  mkdirSync(join(donnees, 'rendu-neuf00'));
  await fin;
  expect(existsSync(join(donnees, 'rendu-ancien'))).toBe(false);
  expect(existsSync(join(donnees, 'rendu-neuf00'))).toBe(true);
});

test('un dossier retenu ou un dossier de données absent n’empêche pas l’app de démarrer', async () => {
  const donnees = dossier();
  mkdirSync(join(donnees, 'rendu-retenu'));
  disque.refus = true;
  expect(() => demarrer(donnees)).not.toThrow();
  await expect(retirerAbandons(donnees)).resolves.toMatchObject([{ status: 'rejected' }]);
  await expect(retirerAbandons(join(donnees, 'absent'))).resolves.toEqual([]);
});

test('la place demandée couvre un vrai rendu sans refuser un film qui tient largement', async () => {
  // Dix scènes 720p de 6 s montées en 1080p le 28 décembre 2026 : 19,5 Mo de sources, 95 Mo de fichiers de travail et 42 Mo de film livré.
  const mesure = placeRendu(Array.from({ length: 10 }, () => ({ taille: 1_950_000, duree: 6 })));
  expect(mesure).toBeGreaterThan(137e6);
  expect(mesure).toBeLessThan(2 * 137e6);
  // Les mêmes scènes en 4K pèsent vingt fois plus, mais le film sort toujours en 1080 × 1920.
  expect(placeRendu(Array.from({ length: 10 }, () => ({ taille: 45_000_000, duree: 6 })))).toBeLessThan(600e6);

  disque.libre = mesure;
  await expect(verifierPlace('/', mesure)).resolves.toBeUndefined();
  // Le message dit combien libérer, pas seulement que le disque est plein.
  disque.libre = mesure - 41e6;
  await expect(verifierPlace('/', mesure)).rejects.toThrow('Espace disque insuffisant. Libère au moins 50 Mo.');
});

test('un disque trop plein arrête le montage avant tout encodage et sans laisser de dossier', async () => {
  const donnees = dossier();
  const clip = join(donnees, 'plan');
  writeFileSync(clip, 'x'.repeat(1000));
  // ffprobe annonce une scène de 100 s : 19,2 Mo de son au minimum.
  lancer.mockImplementation(() => {
    const p = Object.assign(new EventEmitter(), { stdout: new EventEmitter(), stderr: new EventEmitter(), kill() {} });
    queueMicrotask(() => {
      p.stdout.emit('data', '100.000000\n');
      p.emit('close', 0);
    });
    return p;
  });
  disque.libre = 1e6;
  const outils = { ffmpeg: 'ffmpeg', ffprobe: 'ffprobe', police: '' };
  const sources = { clips: [clip], mix: defaultMix, srt: '' };
  await expect(
    rendre(
      donnees,
      outils,
      sources,
      new AbortController().signal,
      () => {},
      () => expect.unreachable(),
    ),
  ).rejects.toThrow('Espace disque insuffisant. Libère au moins 20 Mo.');
  expect(lancer.mock.calls.map(([programme]) => programme)).toEqual(['ffprobe']);
  expect(readdirSync(donnees)).toEqual(['plan']);
});
