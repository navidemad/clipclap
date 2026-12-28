import { type Bornes, CADENCE } from './coupe.ts';
import { LIMITEUR } from './gainVoix.ts';
import { checkedMix, defaultMix, enAss, type Mix } from './mix.ts';
/** Police des sous-titres, livrée avec l'app et copiée à côté du montage : même rendu sur Mac et Windows.
    `ligne` : hauteur ascendante + descendante, en em, que libass prend pour FontSize.
    `espacement` entre les lettres, en 384es de la largeur : sans lui, le contour épais colle les mots. */
export const POLICE = { nom: 'Poppins ExtraBold', fichier: 'polices/Poppins-ExtraBold.ttf', ligne: 1.4, espacement: 0.9 };
/** Les tailles proposées gardent l'échelle d'Arial (1,117 em), celle des films déjà réglés. */
export const emSousTitre = (font: number) => font / 1.117;
/** Style des sous-titres incrustés. Pour un SRT, libass dessine sur 384 × 288 : taille, contour et marge basse
    en 288es de la hauteur, marges de côté en 384es de la largeur. Marges de côté égales pour rester centré,
    assez larges pour passer à gauche de la colonne d'icônes ; marge basse au-dessus de la légende.
    L'aperçu TikTok s'en sert pour placer les sous-titres comme dans le film. */
export const SUB_STYLE = { ...defaultMix, marginL: 60, marginR: 60, refWidth: 384, refHeight: 288 };

/** Taille du film. TikTok demande au moins 1080p pour sa récompense additionnelle (page lue le 28 décembre 2026).
    Les prises en 720p sont agrandies avant les sous-titres : le texte se dessine à la taille finale et reste net. */
export const CADRE = { largeur: 1080, hauteur: 1920 };
/** Écart au 9:16 toléré pour remplir le cadre. Grok rend du 720 × 1264 : sans recadrage, il reste 8 px noirs en haut et en bas.
    Au-delà, une vidéo importée garde ses bandes plutôt que de perdre une partie de l'image. L'aperçu suit la même règle. */
const ECART_CADRE = 0.03;
export const remplitCadre = (largeur: number, hauteur: number) => Math.abs(largeur / hauteur / 0.5625 - 1) <= ECART_CADRE;

/** Morceaux de filtre d'une scène coupée, vides pour une prise entière. */
export function filtresCoupe(coupe?: Bornes) {
  if (!coupe) return { image: '', avant: '' };
  const { debut, fin } = coupe;
  const s = (images: number) => (images / CADENCE).toFixed(6);
  return {
    image: `trim=start_frame=${debut}:end_frame=${fin},setpts=PTS-STARTPTS,`,
    avant: `atrim=start=${s(debut)}:end=${s(fin)},`,
  };
}
type Filtres = ReturnType<typeof filtresCoupe>;

/** Une vidéo du disque, et rien d'autre : ni réseau, ni format qui renvoie à d'autres fichiers. */
export const entree = (fichier: string) => ['-protocol_whitelist', 'file', '-format_whitelist', 'mov,matroska,webm', '-i', fichier];
// Sans liste de formats : FFmpeg l'applique aussi à la liste elle-même et aux fichiers qu'elle nomme.
const suite = (fichier: string) => ['-protocol_whitelist', 'file', '-f', 'concat', '-safe', '1', '-i', fichier];

/** Seul exemplaire des commandes FFmpeg du film. L'app les lance, montage.sh et montage.bat les reçoivent écrites.
    Chacun ajoute ses options générales, ses chemins et ses contrôles. */
export function planMontage(options: Mix) {
  const mix = checkedMix(options);
  const taille = (emSousTitre(mix.font) * POLICE.ligne).toFixed(2);
  // Le filtre `ass` lit le fichier sans démultiplexeur : le FFmpeg livré n'en a pas pour ce format.
  const phrase = `subtitles=sous-titres.srt:fontsdir=polices:force_style='FontName=${POLICE.nom},FontSize=${taille},Spacing=${POLICE.espacement},Bold=1,PrimaryColour=${mix.yellow ? '&H0000FFFF' : '&H00FFFFFF'},Outline=${mix.outline},Shadow=0,Alignment=2,MarginL=${SUB_STYLE.marginL},MarginR=${SUB_STYLE.marginR},MarginV=${mix.marginV}'`;
  const SUBS = enAss(mix) ? 'ass=sous-titres.ass:fontsdir=polices' : phrase;

  // FFmpeg choisit seul selon les dimensions reçues (`a` = iw/ih). Ni % ni guillemet double : cmd.exe lit cette même chaîne.
  const proche = `lte(abs(a/0.5625-1),${ECART_CADRE})`;
  const { largeur: l, hauteur: h } = CADRE;
  // Un seul redimensionnement, de la prise à la taille du film. Lanczos rend mieux les détails d'un 720p agrandi que le filtre par défaut.
  const image = (coupe: Filtres) =>
    `scale=w='if(${proche},max(${l},${h}*a),min(${l},${h}*a))':h='if(${proche},max(${h},${l}/a),min(${h},${l}/a))':flags=lanczos,` +
    `crop=w='min(iw,${l})':h='min(ih,${h})':exact=1,pad=${l}:${h}:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=30,${coupe.image}format=yuv420p`;
  // Gain constant mesuré par l'app sur la prise entière (gainVoix.ts). Le remplissage vient après : il reste muet.
  // Dix millisecondes de fondu à chaque bord, prise entière ou coupée : une onde tranchée net claque au raccord.
  // Le son peut finir avant ou après l'image. Retourné, il se fond à sa vraie fin, sans calcul que cmd.exe ne sait pas faire.
  const niveau = (gain: number | string, coupe: Filtres, duree: string) =>
    `${coupe.avant}volume=${gain}dB,aresample=48000,${LIMITEUR},asetpts=N/SR/TB,atrim=end=${duree},` +
    'afade=t=in:d=0.01,areverse,afade=t=in:d=0.01,areverse,apad';
  const pcm = (source: string[], filtre: string, duree: string, sortie: string) => [
    ...source,
    ...['-map', '0:a:0', '-af', filtre, '-t', duree, '-ar', '48000', '-ac', '2', '-c:a', 'pcm_s16le', sortie],
  ];
  const video = ['-c:v', 'libx264', '-crf', '18', '-preset', 'medium'];
  return {
    mix,
    // À 30 i/s, l’horloge MP4 par défaut (1 000 Hz) peut tronquer la dernière image au raccord.
    // 30 000 Hz donnent exactement 1 000 unités par image avant la concaténation sans réencodage.
    // Après fps et la coupe, un tick vaut une image. Donner à libass l’instant dans le film,
    // puis rendre au plan son horloge locale pour le concaténer sans décalage. Les scripts
    // gardent des plans sans texte dans leur cache et incrustent après assemblage.
    image: (clip: string, coupe: Filtres, sortie: string, imagesAvant?: number) => [
      ...entree(clip),
      '-map',
      '0:V:0',
      '-an',
      '-vf',
      image(coupe) + (imagesAvant === undefined ? '' : `,setpts=PTS+${imagesAvant},${SUBS},setpts=PTS-${imagesAvant}`),
      ...video,
      '-movie_timescale',
      '30000',
      sortie,
    ],
    /** Le remplissage dépasse toujours la scène : `duree`, celle de l'image préparée, borne le son avant un seul encodage AAC. */
    son: (clip: string, gain: number | string, coupe: Filtres, duree: string, sortie: string) =>
      pcm(entree(clip), niveau(gain, coupe, duree), duree, sortie),
    silence: (duree: string, sortie: string) => pcm(['-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo'], 'apad', duree, sortie),
    // Le son du film vient uniquement des prises. La musique s’ajoute dans TikTok, pour les droits.
    assembler: (images: string, sons: string, sortie: string) => [
      ...suite(images),
      ...suite(sons),
      '-map',
      '0:v:0',
      '-map',
      '1:a:0',
      '-c:v',
      'copy',
      '-c:a',
      'aac',
      '-b:a',
      '192k',
      sortie,
    ],
    incruster: (film: string, sortie: string) => [...entree(film), '-vf', SUBS, ...video, '-c:a', 'copy', sortie],
    separer: (film: string, srt: string, sortie: string) => [
      ...entree(film),
      '-f',
      'srt',
      '-i',
      srt,
      '-map',
      '0',
      '-map',
      '1',
      '-c',
      'copy',
      '-c:s',
      'mov_text',
      sortie,
    ],
    /** Décode le film entier : une piste absente ou illisible est une erreur. */
    controler: (film: string) => ['-abort_on', 'empty_output_stream', ...entree(film), '-map', '0:v:0', '-map', '0:a:0', '-f', 'null', '-'],
  };
}
