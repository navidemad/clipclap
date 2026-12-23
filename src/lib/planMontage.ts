import { audioMap, checkedMix, defaultMix, type Mix } from './mix.ts';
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

export function planMontage(options: Mix, seconds: number) {
  const mix = checkedMix(options);
  const mapping = audioMap(mix, seconds);
  const taille = (emSousTitre(mix.font) * POLICE.ligne).toFixed(2);
  // Le filtre `ass` lit le fichier sans démultiplexeur : le FFmpeg livré n'en a pas pour ce format.
  const phrase = `subtitles=sous-titres.srt:fontsdir=polices:force_style='FontName=${POLICE.nom},FontSize=${taille},Spacing=${POLICE.espacement},Bold=1,PrimaryColour=${mix.yellow ? '&H0000FFFF' : '&H00FFFFFF'},Outline=${mix.outline},Shadow=0,Alignment=2,MarginL=${SUB_STYLE.marginL},MarginR=${SUB_STYLE.marginR},MarginV=${mix.marginV}'`;
  const SUBS = mix.mots ? 'ass=sous-titres.ass:fontsdir=polices' : phrase;

  const image = 'scale=720:1280:force_original_aspect_ratio=decrease,pad=720:1280:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=30,format=yuv420p';
  const level = 'loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000,asetpts=N/SR/TB,apad';
  const video = ['-c:v', 'libx264', '-crf', '18', '-preset', 'medium'];
  // À 30 i/s, l’horloge MP4 par défaut (1 000 Hz) peut tronquer la dernière image au raccord.
  // 30 000 Hz donnent exactement 1 000 unités par image avant la concaténation sans réencodage.
  const preparation = ['-map', '0:V:0', '-an', '-vf', image, ...video, '-movie_timescale', '30000'];
  return { mix, mapping, SUBS, preparation, video, level };
}
