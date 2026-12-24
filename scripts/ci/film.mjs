// Essais du film avec les vrais FFmpeg et ffprobe, sans paquet ni agents : parcours complet, rendu et montage.
// Usage : bun run test:film, après les deux builds. Le premier passage sur un Mac peut compiler FFmpeg.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { installerVideo } from '../../desktop/essai/preparation.mjs';
import { prepareMacVideo } from '../release/cache-essai.mjs';

if (process.platform !== 'darwin' || process.arch !== 'arm64') throw new Error('Ces essais demandent un Mac Apple Silicon.');
const dir = mkdtempSync(join(tmpdir(), 'studio-video-'));
try {
  const source = join(prepareMacVideo('.', dir), 'darwin-arm64');
  const chemins = { ffmpeg: 'ffmpeg', ffprobe: 'ffprobe' };
  writeFileSync(join(source, 'outils.json'), JSON.stringify({ format: 1, empreinte: 'film', cible: 'darwin-arm64', chemins }));
  const lot = process.env.STUDIO_OUTILS_REELS || installerVideo(source, dir);
  const essais = ['test/parcours/film.mjs', 'test/electron/rendu.mjs', 'test/electron/film.mjs'];
  const { status } = spawnSync('node', ['--test', ...process.argv.slice(2), ...essais], {
    stdio: 'inherit',
    env: { ...process.env, STUDIO_OUTILS_REELS: lot },
  });
  process.exitCode = status ?? 1;
} finally {
  rmSync(dir, { recursive: true, force: true });
}
