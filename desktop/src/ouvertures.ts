import { randomUUID } from 'node:crypto';
import { lstat, open } from 'node:fs/promises';
import { extname, isAbsolute } from 'node:path';
import { Readable } from 'node:stream';

// Seul le système peut proposer un fichier. La page reçoit un jeton à usage unique, sans chemin.
export class Ouvertures {
  private file = new Set<string>();
  private offre?: { chemin: string; id: string };
  proposer(args: string[]) {
    for (const chemin of args) {
      if (typeof chemin !== 'string' || !isAbsolute(chemin) || chemin.includes('\0') || /^[/\\]{2}/.test(chemin)) continue;
      if (process.platform === 'win32' && !/^[a-z]:[/\\][^:]+$/i.test(chemin)) continue;
      // .studio-local : sauvegardes faites avant ClipClap.
      if (!/^\.(?:studio|clipclap|studio-local)$/i.test(extname(chemin))) continue;
      if (this.file.size < 16) this.file.add(chemin);
    }
    return !!this.file.size;
  }
  suivante() {
    const chemin = this.file.values().next().value;
    if (!chemin) return;
    if (!this.offre) this.offre = { chemin, id: randomUUID() };
    return { id: this.offre.id, nom: 'copie' + extname(chemin).toLowerCase() };
  }
  async lire(id: string) {
    if (!this.offre || this.offre.id !== id) return new Response(null, { status: 404 });
    const { chemin } = this.offre;
    this.offre = undefined;
    this.file.delete(chemin);
    try {
      const avant = await lstat(chemin);
      if (!avant.isFile()) throw new Error();
      const fd = await open(chemin, 'r');
      try {
        const apres = await fd.stat();
        if (!apres.isFile() || apres.dev !== avant.dev || apres.ino !== avant.ino || apres.size !== avant.size || !apres.size)
          throw new Error();
        return new Response(Readable.toWeb(fd.createReadStream({ end: apres.size - 1 })) as ReadableStream, {
          headers: {
            'content-type': 'application/octet-stream',
            'content-length': String(apres.size),
            'cache-control': 'no-store',
            'content-security-policy': "default-src 'none'; sandbox",
            'x-content-type-options': 'nosniff',
          },
        });
      } catch (e) {
        await fd.close();
        throw e;
      }
    } catch {
      return new Response(null, { status: 404 });
    }
  }
}
