import { preparerPoids } from '../../desktop/src/moteur/poids.ts';
import { chargerRadar } from '../../desktop/src/radar.ts';

try {
  if (process.argv[2] === '--radar') {
    const radar = await chargerRadar(await Bun.stdin.text());
    process.stdout.write(radar);
  } else if (process.argv[2] === '--qwen') {
    const arret = new AbortController();
    process.stdin.on('end', () => arret.abort()).resume();
    try {
      await preparerPoids(process.cwd(), (mb) => console.log(mb), arret.signal);
      console.log('ok');
    } finally {
      process.stdin.destroy();
    }
  }
} catch {
  // Les erreurs de transport peuvent contenir la signature du Radar.
  process.exitCode = 1;
}
