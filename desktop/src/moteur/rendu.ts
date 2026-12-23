import { spawn } from 'node:child_process';
import { copyFile, mkdir, realpath, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Mix } from '../../../src/lib/mix.ts';
import { POLICE, planMontage } from '../../../src/lib/planMontage.ts';
import { creerTravail, placeRendu, verifierPlace } from './travail.ts';

export interface Sources {
  clips: string[];
  musique?: string;
  mix: Mix;
  srt: string;
  /** Mêmes répliques, mot par mot. Absent si le film affiche des phrases entières. */
  ass?: string;
}
type Outils = { ffmpeg: string; ffprobe: string; police: string };
type Etape = (texte: string, progression: number) => void;
export type SousTitres = 'aucun' | 'incrustes' | 'separes';

function commande(programme: string, args: string[], cwd: string, signal: AbortSignal) {
  signal.throwIfAborted();
  return new Promise<string>((ok, non) => {
    const p = spawn(programme, ['-hide_banner', '-v', 'error', ...args], { cwd, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    let sortie = '',
      erreur = '',
      demarrage = false;
    const arreter = () => p.kill('SIGKILL');
    const delai = setTimeout(arreter, 30 * 60_000);
    signal.addEventListener('abort', arreter, { once: true });
    p.stdout.on('data', (d) => {
      sortie = (sortie + d).slice(-200000);
    });
    p.stderr.on('data', (d) => {
      erreur = (erreur + d).slice(-4000);
    });
    p.on('error', () => {
      demarrage = true;
    });
    p.on('close', (code) => {
      clearTimeout(delai);
      signal.removeEventListener('abort', arreter);
      if (signal.aborted) non(signal.reason);
      else if (demarrage) non(new Error('Outils de montage indisponibles. Relance le Studio.'));
      else if (code !== 0)
        non(
          new Error(
            /no space left|disk full/i.test(erreur)
              ? 'Libère de la place sur le disque.'
              : 'Montage impossible. Vérifie le son et les vidéos des scènes.',
          ),
        );
      else ok(sortie);
    });
  });
}

const local = ['-protocol_whitelist', 'file', '-format_whitelist', 'mov,matroska,webm'];
const entree = (chemin: string) => [...local, '-i', chemin];
interface Piste {
  codec_type: string;
  codec_name: string;
  duration: string;
  nb_frames: string;
  width: number;
  height: number;
  avg_frame_rate: string;
  sample_rate: string;
  channels: number;
}

// Entrées résolues par le moteur. Seuls nos noms relatifs et indices entrent dans les listes de concaténation.
export async function rendre<T>(
  dossier: string,
  outils: Outils,
  sources: Sources,
  signal: AbortSignal,
  etape: Etape,
  livrer: (chemin: string, sousTitres: SousTitres) => Promise<T>,
  sansIncrustation = false,
) {
  signal.throwIfAborted();
  const { clips, srt, ass = '' } = sources;
  const mix = { ...sources.mix, mots: !!ass };
  if (!clips.length || clips.length > 500 || typeof srt !== 'string' || srt.length > 1_000_000)
    throw new Error('Vérifie les scènes et les sous-titres du film.');
  const mesures: { taille: number; duree: number }[] = [];
  for (const chemin of clips) {
    const original = await realpath(chemin);
    const duree = await commande(
      outils.ffprobe,
      ['-show_entries', 'format=duration', '-of', 'default=nk=1:nw=1', ...entree(original)],
      dossier,
      signal,
    );
    // Durée inconnue : la scène ne compte pas, plutôt que de refuser un film qui tiendrait peut-être.
    mesures.push({ taille: (await stat(original)).size, duree: Number.parseFloat(duree) || 0 });
  }
  await verifierPlace(dossier, placeRendu(mesures));
  const travail = await creerTravail(dossier);
  const ff = (...args: string[]) => commande(outils.ffmpeg, ['-nostdin', '-xerror', ...args], travail, signal);
  const pistes = async (fichier: string): Promise<Piste[]> => {
    const resultat = await commande(
      outils.ffprobe,
      [
        '-show_entries',
        'stream=codec_type,codec_name,duration,nb_frames,width,height,avg_frame_rate,sample_rate,channels',
        '-of',
        'json',
        ...entree(fichier),
      ],
      travail,
      signal,
    );
    return JSON.parse(resultat).streams;
  };
  try {
    etape('Vérification des outils de montage', 0);
    const codecs = await ff('-encoders');
    const filtres = await ff('-filters');
    if (!codecs.includes(' libx264 ') || !codecs.includes(' aac '))
      throw new Error('Les outils de montage sont incomplets. Réinstalle-les.');
    const sousTitres: SousTitres = !srt.trim() ? 'aucun' : !sansIncrustation && filtres.includes(' subtitles ') ? 'incrustes' : 'separes';
    let images = 0;
    const plan = planMontage(mix, 1);
    for (const [i, chemin] of clips.entries()) {
      etape(`Préparation de la scène ${i + 1} sur ${clips.length}`, Math.round((70 * i) / clips.length));
      const original = await realpath(chemin);
      const son = (await pistes(original)).some((p) => p.codec_type === 'audio');
      await ff(...entree(original), ...plan.preparation, i + '.mp4');
      const video = (await pistes(i + '.mp4'))[0];
      const n = Number(video?.nb_frames);
      if (!Number.isSafeInteger(n) || n <= 0) throw new Error(`La scène ${i + 1} est illisible. Remplace la vidéo.`);
      images += n;
      const audio = son ? entree(original) : ['-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo'];
      const niveau = son && filtres.includes(' loudnorm ') ? plan.level : 'apad';
      await ff(
        ...audio,
        '-map',
        '0:a:0',
        '-af',
        niveau,
        '-t',
        (n / 30).toFixed(7),
        '-ar',
        '48000',
        '-ac',
        '2',
        '-c:a',
        'pcm_s16le',
        i + '.wav',
      );
    }
    etape('Assemblage des images et du son', 70);
    for (const ext of ['mp4', 'wav']) await writeFile(join(travail, ext + '.txt'), clips.map((_, i) => `file '${i}.${ext}'\n`).join(''));
    if (mix.music && mix.volume) {
      if (!sources.musique) throw new Error('Choisis à nouveau la musique du film.');
      await copyFile(sources.musique, join(travail, 'musique.' + mix.music));
    }
    const liste = (ext: string) => ['-protocol_whitelist', 'file', '-f', 'concat', '-safe', '1', '-i', ext + '.txt'];
    const { mapping, video, SUBS } = planMontage(mix, images / 30);
    await ff(...liste('mp4'), ...liste('wav'), ...mapping, '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', 'brut.mp4');
    const film = sousTitres === 'aucun' ? 'brut.mp4' : 'film.mp4';
    if (sousTitres !== 'aucun') {
      etape('Ajout des sous-titres', 80);
      await writeFile(join(travail, 'sous-titres.srt'), '\uFEFF' + srt);
      if (sousTitres === 'incrustes') {
        // libass charge tout le dossier de polices : il ne contient que la nôtre.
        await mkdir(join(travail, 'polices'));
        await copyFile(outils.police, join(travail, POLICE.fichier));
        if (ass) await writeFile(join(travail, 'sous-titres.ass'), ass);
        await ff(...entree('brut.mp4'), '-vf', SUBS, ...video, '-c:a', 'copy', film);
      } else
        await ff(
          ...entree('brut.mp4'),
          '-f',
          'srt',
          '-i',
          'sous-titres.srt',
          '-map',
          '0',
          '-map',
          '1',
          '-c',
          'copy',
          '-c:s',
          'mov_text',
          film,
        );
    }
    etape('Vérification des images et du son du film', 90);
    const flux = await pistes(film);
    const v = flux.find((p) => p.codec_type === 'video');
    const a = flux.find((p) => p.codec_type === 'audio');
    if (
      v?.codec_name !== 'h264' ||
      v.width !== 720 ||
      v.height !== 1280 ||
      v.avg_frame_rate !== '30/1' ||
      Number(v.nb_frames) !== images ||
      a?.codec_name !== 'aac' ||
      a.channels !== 2 ||
      a.sample_rate !== '48000' ||
      !(Math.abs(Number(a.duration) - images / 30) < 0.08) ||
      (sousTitres === 'separes' && !flux.some((p) => p.codec_name === 'mov_text'))
    )
      throw new Error('Film incomplet. Vérifie les scènes puis relance le montage.');
    await ff('-abort_on', 'empty_output_stream', ...entree(film), '-map', '0:v:0', '-map', '0:a:0', '-f', 'null', '-');
    signal.throwIfAborted();
    etape('Enregistrement du film', 98);
    return await livrer(join(travail, film), sousTitres);
  } finally {
    await rm(travail, { recursive: true, force: true, maxRetries: 3 });
  }
}
