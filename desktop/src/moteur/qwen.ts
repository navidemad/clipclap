import { execFile } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { HZ, MAX_SAMPLES } from '../../../src/lib/passages.ts';
import { recuperer } from '../mise-a-jour.ts';
import { tarSysteme } from '../outils.ts';

const lancer = promisify(execFile);
const version = 'b13385';
const depot = 'https://huggingface.co/ggml-org/Qwen3-ASR-1.7B-GGUF/resolve/3b2c29585c2180452ccb14d3b6b58127f352400d/';
const modele = {
  nom: 'Qwen3-ASR-1.7B-Q8_0.gguf',
  taille: 2165035232,
  sha256: 'cd5f5ce9d7c9c03ff47d54d7f2726e63a39e61e3001640c5d08b6e4d3aed1e6d',
};
const audio = {
  nom: 'mmproj-Qwen3-ASR-1.7B-Q8_0.gguf',
  taille: 355709376,
  sha256: '24eaf9a96fa94fe36ed0c1de68d44cccdb3f2229ee614e5b1b5bab951bc37883',
};
export function archiveQwen(cible: string) {
  if (cible === 'darwin-arm64')
    return {
      nom: `llama-${version}-bin-macos-arm64.tar.gz`,
      taille: 17713295,
      sha256: '7452697d8b16dade819838c5c66aa9b71da2b31a6db9208ccbb06eaed6454d25',
    };
  if (cible === 'win32-x64')
    return {
      nom: `llama-${version}-bin-win-vulkan-x64.zip`,
      taille: 30794111,
      sha256: 'ac22c05456292832788abea7e6f904e540d4dd3051be223dee4287c86ba3916e',
    };
  throw new Error('Transcription indisponible sur ce système. Importe les sous-titres.');
}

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
    private telecharger: typeof fetch,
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
    let total = 0,
      dernier = 0;
    this.progres();
    for (const fichier of [archive, audio, modele]) {
      signal.throwIfAborted();
      const base = fichier === archive ? `https://github.com/ggml-org/llama.cpp/releases/download/${version}/` : depot;
      await recuperer(
        base + fichier.nom,
        fichier,
        this.cache,
        this.telecharger,
        signal,
        (n) => {
          const mb = Math.floor((total + n) / 1e6);
          if (mb >= dernier + 5) {
            dernier = mb;
            this.progres(mb);
          }
        },
        true,
      );
      total += fichier.taille;
    }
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
