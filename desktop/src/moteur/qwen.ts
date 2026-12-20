import { execFile } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { HZ, MAX_SAMPLES } from '../../../src/lib/passages.ts';
import { tarSysteme } from '../outils.ts';
import { archiveQwen, audio, modele, version } from './poids.ts';

const lancer = promisify(execFile);
export function wav(pcm: Float32Array) {
  if (!(pcm instanceof Float32Array) || !pcm.length || pcm.length > MAX_SAMPLES) throw new Error('Passage audio invalide.');
  const b = Buffer.alloc(44 + pcm.length * 2);
  b.write('RIFF');
  b.writeUInt32LE(b.length - 8, 4);
  b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(HZ, 24);
  b.writeUInt32LE(HZ * 2, 28);
  b.writeUInt16LE(2, 32);
  b.writeUInt16LE(16, 34);
  b.write('data', 36);
  b.writeUInt32LE(b.length - 44, 40);
  pcm.forEach((v, i) => {
    b.writeInt16LE(Math.round(Math.min(1, Math.max(-1, v)) * 32767), 44 + i * 2);
  });
  return b;
}

export class Qwen {
  private dossier?: string;
  private occupe = false;
  private arret = new AbortController();
  constructor(
    private cache: string,
    private language: string,
    private progres: (mb?: number) => void,
    private charger: typeof import('./poids.ts').preparerPoids,
  ) {}
  fermer() {
    this.arret.abort();
    if (!this.occupe) void this.nettoyer();
  }
  private async nettoyer() {
    if (this.dossier) await rm(this.dossier, { recursive: true, force: true, maxRetries: 5 }).catch(() => {});
  }
  private async preparer(signal: AbortSignal) {
    const archive = archiveQwen(process.platform + '-' + process.arch);
    this.progres();
    await this.charger(this.cache, this.progres, signal);
    signal.throwIfAborted();
    // Extraire uniquement l'archive vérifiée dans un répertoire neuf à chaque tâche.
    this.dossier = await mkdtemp(join(this.cache, 'session-'));
    await lancer(tarSysteme(), ['-xf', join(this.cache, archive.nom), '-C', this.dossier], { signal, windowsHide: true });
  }
  async passage(pcm: Float32Array, pret: () => void) {
    if (this.occupe) throw new Error('Passage déjà en cours.');
    const data = wav(pcm);
    this.occupe = true;
    const signal = this.arret.signal;
    try {
      if (!this.dossier) await this.preparer(signal);
      signal.throwIfAborted();
      const cwd = this.dossier;
      if (!cwd) throw new Error('Dossier absent');
      pret();
      const exe = process.platform === 'win32' ? join(cwd, 'llama-mtmd-cli.exe') : join(cwd, 'llama-' + version, 'llama-mtmd-cli');
      const son = join(cwd, 'passage.wav');
      await writeFile(son, data, { signal, mode: 0o600 });
      const langue = this.language[0].toUpperCase() + this.language.slice(1);
      const format = `{{ '<|im_start|>system\\n<|im_end|>\\n<|im_start|>user\\n' + messages[-1]['content'] + '<|im_end|>\\n<|im_start|>assistant\\nlanguage ${langue}<asr_text>' }}`;
      const { stdout } = await lancer(
        exe,
        [
          '-m',
          join(this.cache, modele.nom),
          '--mmproj',
          join(this.cache, audio.nom),
          '--audio',
          son,
          '--no-warmup',
          '-ngl',
          'all',
          '--temp',
          '0',
          '-c',
          '2048',
          '-n',
          '512',
          '--jinja',
          '--chat-template',
          format,
          '-p',
          '<__media__>',
        ],
        { cwd, signal, windowsHide: true, timeout: 180000 },
      );
      return stdout.trim();
    } finally {
      this.occupe = false;
      if (signal.aborted) await this.nettoyer();
    }
  }
}
