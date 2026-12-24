import { createReadStream, realpathSync, writeFileSync } from 'node:fs';
import { realpath, stat } from 'node:fs/promises';
import { Readable } from 'node:stream';
import { app, BrowserWindow, protocol, session } from 'electron';
import { CSP, dans, fichierServi, typeMime } from '../../desktop/src/chemins.ts';

if (process.platform === 'darwin' && process.env.STUDIO_VISIBLE !== '1') app.setActivationPolicy('accessory');

const root = realpathSync.native(process.env.STUDIO_KIT);
const headers = { 'content-security-policy': CSP, 'x-content-type-options': 'nosniff', 'cache-control': 'no-cache' };
protocol.registerSchemesAsPrivileged([
  {
    scheme: 'studio',
    privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true, codeCache: true },
  },
]);
app.on('window-all-closed', () => {});
async function ouvrir(api, n) {
  const partition = 'kit-' + api + n;
  const p = session.fromPartition(partition).protocol;
  if (api === 'source') p.registerSource('studio', { routes: [{ match: { host: 'app' }, source: { type: 'directory', root, headers } }] });
  else
    p.handle('studio', async (req) => {
      const url = new URL(req.url);
      const f = url.host === 'app' && req.method === 'GET' ? fichierServi(root, url.pathname) : null;
      const vrai = f && (await realpath(f).catch(() => null));
      const infos = vrai && dans(root, vrai) ? await stat(vrai).catch(() => null) : null;
      if (!infos?.isFile()) return new Response(null, { status: 404 });
      return new Response(Readable.toWeb(createReadStream(vrai)), {
        headers: { ...headers, 'content-length': String(infos.size), 'content-type': typeMime(vrai) },
      });
    });
  const debut = performance.now();
  const fenetre = new BrowserWindow({
    show: false,
    webPreferences: { partition, sandbox: true, contextIsolation: true, nodeIntegration: false },
  });
  try {
    await fenetre.loadURL('studio://app/kit.html');
    const ms = Math.round(performance.now() - debut);
    const rapport = await fenetre.webContents.executeJavaScript(`(async()=>{
      const lire=adresse=>fetch(adresse).then(r=>r.status,()=> 'rejet');
      const wasm=await fetch('/lib/ort-wasm-simd-threaded.jsep.wasm');
      await wasm.body.cancel();
      const kit=await fetch('/kit.html');
      return {origine:location.origin,securise:isSecureContext,kit:document.body.innerText.includes('Kit UI de ClipClap'),csp:kit.headers.get('content-security-policy')===${JSON.stringify(CSP)},wasm:wasm.headers.get('content-type'),absent:await lire('/absent.bin'),hors:await lire('/..%2f..%2fpackage.json')};
    })()`);
    return { ms, ...rapport };
  } finally {
    fenetre.destroy();
  }
}
void app
  .whenReady()
  .then(async () => {
    const rapport = { handle: [], source: [] };
    for (let n = 0; n < 5; n++)
      for (const api of n % 2 ? ['source', 'handle'] : ['handle', 'source']) rapport[api].push(await ouvrir(api, n));
    writeFileSync(process.env.STUDIO_RESULTAT, JSON.stringify(rapport));
    app.quit();
  })
  .catch((e) => {
    console.error(e);
    app.exit(1);
  });
