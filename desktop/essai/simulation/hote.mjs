// Ce double est compilé uniquement pour les paquets d’essai.
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { setTimeout as attendre } from 'node:timers/promises';

const profil = resolve(process.cwd(), '../..');
function envoyer(m) {
  const c = Buffer.from(JSON.stringify(m));
  const n = Buffer.alloc(4);
  n.writeUInt32LE(c.length);
  process.stdout.write(Buffer.concat([n, c]));
}
let b = Buffer.alloc(0);
for await (const m of process.stdin) {
  b = Buffer.concat([b, m]);
  if (b.length >= 4 && b.length >= 4 + b.readUInt32LE(0)) break;
}
const q = JSON.parse(b.toString('utf8', 4));
if (!q.check) {
  const ecrire = (donnees) => appendFileSync(join(profil, 'commandes'), JSON.stringify(donnees) + '\n');
  // Les relectures partent sans clic : elles ne comptent ni comme adaptation ni comme scénario.
  const relire = q.text?.startsWith('Tu relis une histoire');
  const images = q.text?.includes('"a_relire"') && JSON.parse(q.text.slice(q.text.lastIndexOf('\n{') + 1)).a_relire;
  if (relire || images) {
    ecrire({ phase: 'relecture' });
    envoyer({ started: true, stream: true });
    const avis = images && images.map(({ cle }) => ({ cle, verdict: 'garder', raison: 'Fidèle.' }));
    envoyer({ part: JSON.stringify(images ? { avis } : { verdict: 'prete', avis: 'Tout tient.', points: [] }) });
  } else if (['claude', 'codex-text', 'codex-write'].includes(q.agent)) {
    envoyer({ started: true, stream: true });
    const premiere = !existsSync(join(profil, 'adaptation'));
    writeFileSync(join(profil, 'adaptation'), 'ok');
    ecrire({ phase: premiere ? 'adaptation' : 'package' });
    envoyer({ part: premiere ? 'Une robe volée, deux témoins.' : readFileSync(join(profil, 'package.md'), 'utf8') });
  } else if (['codex', 'grok'].includes(q.agent)) {
    const id = q.collect ?? q.id;
    if (!/^[a-z0-9-]+$/i.test(id) || !id) throw new Error('Tentative absente');
    const cache = join(profil, 'cache-' + id);
    envoyer({ started: true });
    ecrire({ phase: q.collect ? 'lecture' : 'envoi', id, agent: q.agent });
    if (!q.collect) writeFileSync(cache, readFileSync(join(profil, q.agent === 'grok' ? 'scene.mp4' : 'planche.png')), { flag: 'wx' });
    if (!q.collect && !existsSync(join(profil, 'premiere'))) {
      writeFileSync(join(profil, 'premiere'), id);
      await attendre(60000);
    }
    envoyer({ part: readFileSync(cache).toString('base64') });
  } else throw new Error('Service inattendu ' + q.agent);
}
envoyer({ done: true });
