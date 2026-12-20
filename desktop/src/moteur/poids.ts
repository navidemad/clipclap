import { recuperer } from '../mise-a-jour.ts';
export const version = 'b13385';
const depot = 'https://huggingface.co/ggml-org/Qwen3-ASR-1.7B-GGUF/resolve/3b2c29585c2180452ccb14d3b6b58127f352400d/';
export const modele = {
  nom: 'Qwen3-ASR-1.7B-Q8_0.gguf',
  taille: 2165035232,
  sha256: 'cd5f5ce9d7c9c03ff47d54d7f2726e63a39e61e3001640c5d08b6e4d3aed1e6d',
};
export const audio = {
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

export async function preparerPoids(cache: string, progres: (mb: number) => void, signal: AbortSignal) {
  const archive = archiveQwen(process.platform + '-' + process.arch);
  let total = 0,
    dernier = 0;

  for (const fichier of [archive, audio, modele]) {
    signal.throwIfAborted();
    const base = fichier === archive ? `https://github.com/ggml-org/llama.cpp/releases/download/${version}/` : depot;
    await recuperer(
      base + fichier.nom,
      fichier,
      cache,
      fetch,
      signal,
      (n) => {
        const mb = Math.floor((total + n) / 1e6);
        if (mb >= dernier + 5) {
          dernier = mb;
          progres(mb);
        }
      },
      true,
    );
    total += fichier.taille;
  }
}
