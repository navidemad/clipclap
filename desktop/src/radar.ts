import { verifierRadar } from '../../src/lib/radar.ts';
import type { Stockage } from './stockage.ts';

// L'accès signé est propre à ce poste. Il ne fait partie ni des préférences exportables ni des clés lisibles par la page.
export async function lireRadar(
  stockage: Stockage,
  coffre: Pick<typeof import('electron').safeStorage, 'encryptStringAsync' | 'decryptStringAsync'>,
  fichier: unknown,
  charger: (url: string) => Promise<string>,
) {
  try {
    const ancien = stockage.lire('accesRadar').accesRadar;
    if (fichier === undefined && ancien === undefined) return null;
    const acces = fichier === undefined ? await coffre.decryptStringAsync(Buffer.from(String(ancien), 'base64')) : undefined;
    const url = acces?.result ?? fichier;
    verifierUrl(url);
    const radar = verifierRadar(JSON.parse(await charger(url)));
    if (fichier !== undefined || acces?.shouldReEncrypt)
      await stockage.ecrire({ accesRadar: (await coffre.encryptStringAsync(url)).toString('base64') });
    return radar;
  } catch {
    throw new Error('Lecture du Radar impossible');
  }
}

function verifierUrl(url: unknown): asserts url is string {
  if (
    typeof url !== 'string' ||
    url.length > 512 ||
    !/^https:\/\/api\.apify\.com\/v2\/key-value-stores\/[a-zA-Z0-9]+\/records\/radar-[a-f0-9]{32}\?signature=[a-zA-Z0-9._%~-]+$/.test(url)
  )
    throw Error();
}
export async function chargerRadar(url: string) {
  verifierUrl(url);
  const res = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(15000) });
  if (!res.ok || !res.body) throw Error();
  let texte = '';
  for await (const bloc of res.body.pipeThrough(new TextDecoderStream())) {
    texte += bloc;
    if (texte.length > 256000) throw Error();
  }
  return texte;
}
