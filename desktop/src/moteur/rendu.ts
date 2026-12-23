import { spawn } from 'node:child_process';
import { copyFile, mkdir, realpath, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Bornes } from '../../../src/lib/coupe.ts';
import { gainMesure, MESURE_VOIX } from '../../../src/lib/gainVoix.ts';
import type { Mix } from '../../../src/lib/mix.ts';
import { filtresCoupe, POLICE, planMontage } from '../../../src/lib/planMontage.ts';
import { creerTravail, placeRendu, verifierPlace } from './travail.ts';

export interface Sources {
  clips: string[];
  /** Images gardées de chaque clip. Absentes : la prise entière. */
  coupes?: (Bornes | undefined)[];
  mix: Mix;
  srt: string;
  /** Mêmes répliques, mot par mot. Absent si le film affiche des phrases entières. */
  ass?: string;
}
type Outils = { ffmpeg: string; ffprobe: string; police: string };
type Etape = (texte: string, progression: number) => void;
export type SousTitres = 'aucun' | 'incrustes' | 'separes';

/** Lit la sortie de `-progress` et donne la part des images déjà traitées. Un bloc reçu peut couper une ligne en deux. */
export function lecteurImages(total: number, avancer: (part: number) => void) {
  let reste = '';
  return (bloc: string) => {
    const lignes = (reste + bloc).split('\n');
    reste = lignes.pop() ?? '';
    for (const ligne of lignes) {
      const images = /^frame=\s*(\d+)\s*$/.exec(ligne)?.[1];
      // Certaines vidéos n'annoncent pas leur durée : l'étape avance alors seulement à sa fin.
      if (images && total > 0) avancer(Math.min(1, Number(images) / total));
    }
  };
}

/** Avec `lire`, la sortie va à ce lecteur au fil de l'eau et n'est pas rendue. */
function commande(programme: string, args: string[], cwd: string, signal: AbortSignal, lire?: (bloc: string) => void) {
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
      if (lire) lire(String(d));
      else sortie = (sortie + d).slice(-200000);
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

/** Gain en dB de la prise entière. Une mesure impossible laisse le son tel quel : la préparation dira si la vidéo est illisible. */
export function mesurerGain(ffmpeg: string, chemin: string, dossier: string, signal: AbortSignal) {
  return commande(ffmpeg, ['-nostdin', ...entree(chemin), '-map', '0:a:0', '-af', MESURE_VOIX, '-f', 'null', '-'], dossier, signal).then(
    gainMesure,
    () => {
      signal.throwIfAborted();
      return 0;
    },
  );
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
  const { clips, coupes = [], srt, ass = '' } = sources;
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
  const ffSuivi = (total: number, avancer: (part: number) => void, ...args: string[]) =>
    commande(
      outils.ffmpeg,
      ['-nostdin', '-xerror', '-progress', 'pipe:1', '-nostats', '-stats_period', '0.2', ...args],
      travail,
      signal,
      lecteurImages(total, avancer),
    );
  // Un envoi par point gagné, jamais en arrière. Les 100 % n'existent qu'une fois le film livré.
  let texteCourant = '',
    pourcent = 0;
  const annoncer = (texte: string, p: number) => {
    const suivant = Math.max(pourcent, Math.min(99, Math.floor(p)));
    if (texte === texteCourant && suivant === pourcent) return;
    texteCourant = texte;
    pourcent = suivant;
    etape(texte, suivant);
  };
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
    annoncer('Vérification des outils de montage', 0);
    const codecs = await ff('-encoders');
    const filtres = await ff('-filters');
    if (!codecs.includes(' libx264 ') || !codecs.includes(' aac '))
      throw new Error('Les outils de montage sont incomplets. Réinstalle-les.');
    const sousTitres: SousTitres = !srt.trim() ? 'aucun' : !sansIncrustation && filtres.includes(' subtitles ') ? 'incrustes' : 'separes';
    // Fin de la préparation, de l'assemblage puis de l'ajout des sous-titres. Part du temps mesurée sur des films
    // de 24 à 120 s (Mac, décembre 2026) : l'incrustation réencode tout le film, les autres modes le copient.
    const [prepare, assemble, pose] = sousTitres === 'incrustes' ? [50, 55, 94] : [81, 89, 89];
    let images = 0;
    const plan = planMontage(mix);
    for (const [i, chemin] of clips.entries()) {
      const preparer = (part: number) =>
        annoncer(`Préparation de la scène ${i + 1} sur ${clips.length}`, (prepare * (i + part)) / clips.length);
      preparer(0);
      const original = await realpath(chemin);
      const flux = await pistes(original);
      const son = flux.some((p) => p.codec_type === 'audio');
      const bornes = coupes[i];
      const coupe = filtresCoupe(bornes);
      const attendues = bornes ? bornes.fin - bornes.debut : Number(flux.find((p) => p.codec_type === 'video')?.duration) * 30;
      // Le son de la scène prend le dernier quart.
      await ffSuivi(attendues, (part) => preparer(0.75 * part), ...entree(original), ...plan.preparation(coupe), i + '.mp4');
      const video = (await pistes(i + '.mp4'))[0];
      const n = Number(video?.nb_frames);
      if (!Number.isSafeInteger(n) || n <= 0) throw new Error(`La scène ${i + 1} est illisible. Remplace la vidéo.`);
      images += n;
      const audio = son ? entree(original) : ['-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo'];
      const niveau = son ? plan.niveau(await mesurerGain(outils.ffmpeg, original, travail, signal), coupe) : 'apad';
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
    annoncer('Assemblage des images et du son', prepare);
    for (const ext of ['mp4', 'wav']) await writeFile(join(travail, ext + '.txt'), clips.map((_, i) => `file '${i}.${ext}'\n`).join(''));
    const liste = (ext: string) => ['-protocol_whitelist', 'file', '-f', 'concat', '-safe', '1', '-i', ext + '.txt'];
    const { mapping, video, SUBS } = plan;
    await ff(...liste('mp4'), ...liste('wav'), ...mapping, '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', 'brut.mp4');
    const film = sousTitres === 'aucun' ? 'brut.mp4' : 'film.mp4';
    if (sousTitres !== 'aucun') {
      const poser = (part: number) => annoncer('Ajout des sous-titres', assemble + (pose - assemble) * part);
      poser(0);
      await writeFile(join(travail, 'sous-titres.srt'), '\uFEFF' + srt);
      if (sousTitres === 'incrustes') {
        // libass charge tout le dossier de polices : il ne contient que la nôtre.
        await mkdir(join(travail, 'polices'));
        await copyFile(outils.police, join(travail, POLICE.fichier));
        if (ass) await writeFile(join(travail, 'sous-titres.ass'), ass);
        await ffSuivi(images, poser, ...entree('brut.mp4'), '-vf', SUBS, ...video, '-c:a', 'copy', film);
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
    const controler = (part: number) => annoncer('Vérification des images et du son du film', pose + (99 - pose) * part);
    controler(0);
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
    await ffSuivi(
      images,
      controler,
      '-abort_on',
      'empty_output_stream',
      ...entree(film),
      '-map',
      '0:v:0',
      '-map',
      '0:a:0',
      '-f',
      'null',
      '-',
    );
    signal.throwIfAborted();
    annoncer('Enregistrement du film', 99);
    return await livrer(join(travail, film), sousTitres);
  } finally {
    await rm(travail, { recursive: true, force: true, maxRetries: 3 });
  }
}
