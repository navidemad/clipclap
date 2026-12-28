import { type Bornes, bornesValides } from './coupe';
import { defaultMix, enAss, type Mix } from './mix';
/** Zones que l'application recouvre ou rogne (en % du cadre 9:16, approximatives), relevées sur des captures d'iPhone
    le 28 décembre 2026. La vidéo y remplit un écran plus allongé qu'elle : `bords` est perdu à gauche comme à droite.
    `colonne` : l'avatar et le premier compteur avancent plus que les icônes du dessous. */
export const PHONE_ZONES = {
  top: 14,
  bottom: 20,
  bords: 5,
  colonne: [
    { de: 38, a: 61, largeur: 17 },
    { de: 61, a: 80, largeur: 15.5 },
  ],
};
export { emSousTitre, POLICE, SUB_STYLE } from './planMontage';

import { CADRE, entree, filtresCoupe, planMontage } from './planMontage';
/** Les noms viennent des tâches du film. Aucune recherche par motif dans le dossier.
    `gains` : gain en dB de chaque scène, `coupes` : images gardées. L'app les mesure, pas les scripts. */
export function montage(
  files: string[],
  subtitles = true,
  options: Mix = defaultMix,
  gains: number[] = files.map(() => 0),
  coupes: (Bornes | undefined)[] = files.map(() => undefined),
) {
  const plan = planMontage(options);
  const { mix } = plan;
  if (!files.length || files.some((f) => !/^\d{2,}-scene\.(mp4|webm)$/.test(f)) || new Set(files).size !== files.length)
    throw new Error('Liste de scènes incorrecte. Vérifie les vidéos.');
  if (gains.length !== files.length || !gains.every(Number.isFinite)) throw new Error('Niveau des voix incorrect. Relance l’export.');
  if (!bornesValides(coupes, files.length)) throw new Error('Coupe des scènes incorrecte. Relance l’export.');
  const filtres = coupes.map(filtresCoupe);
  const bornes = coupes.map((c) => (c ? `${c.debut}-${c.fin}` : 'entiere'));
  // Garder les erreurs et le temps encodé, sans noyer les étapes sous les détails des codecs.
  // -nostdin : sans lui, un « q » tapé dans la fenêtre arrête FFmpeg sans erreur et tronque la scène.
  const ffmpeg = 'ffmpeg -hide_banner -loglevel error -stats -y -nostdin -xerror';
  // Bash et cmd.exe lisent les mêmes guillemets. Les variables des scripts restent actives à l'intérieur.
  const ligne = (args: string[]) => args.map((a) => (/^[\w.:-]+$/.test(a) ? a : `"${a}"`)).join(' ');
  const check = '[1/4] Vérification de FFmpeg et des fichiers';
  const scene = (index: string, file: string) => `[2/4] Scène ${index} sur ${files.length} - Préparation de la vidéo ${file}`;
  const join = '[3/4] Assemblage des images et du son';
  const copy = '[4/4] Copie du film sans sous-titres';
  const separate = '[4/4] Ajout des sous-titres sur une piste séparée';
  const embed = '[4/4] Incrustation des sous-titres dans la vidéo';
  const fallback = 'Sous-titres séparés dans film-sous-titres-separes.mp4. TikTok ne les affichera pas. Installe FFmpeg avec libass.';
  // Chaque script lit les filtres de la scène dans deux variables, vides pour une prise entière.
  const variables = (v: (nom: string) => string) => ({ image: v('image'), avant: v('avant') });
  const dansSh = variables((nom) => `\${${nom}}`);
  const dansBat = variables((nom) => `%${nom}%`);
  const measure = 'ffprobe -v error -select_streams v:0 -show_entries stream=duration -of csv=p=0';
  const probe = (file: string) => `ffprobe -v error -select_streams a:0 -show_entries stream=codec_type -of csv=p=0 ${ligne(entree(file))}`;
  // Toutes les sorties restent dans le dossier temporaire du film jusqu'au contrôle final.
  const raw = 'film-sans-sous-titres.mp4';
  const separateFile = 'film-sous-titres-separes.mp4';
  const frames = 'ffprobe -v error -select_streams v:0 -show_entries stream=nb_frames -of csv=p=0';
  const subtitleTrack = 'ffprobe -v error -select_streams s:0 -show_entries stream=codec_name -of csv=p=0';
  const verifying = 'Vérification des images et du son du film…';
  const concat = (dir: string) => `${ffmpeg} ${ligne(plan.assembler(`${dir}/liste.txt`, `${dir}/son.txt`, `${dir}/${raw}`))}`;
  const mux = (dir: string) => `${ffmpeg} ${ligne(plan.separer(`${dir}/${raw}`, 'sous-titres.srt', `${dir}/${separateFile}`))}`;
  const burn = (dir: string) => `${ffmpeg} ${ligne(plan.incruster(`${dir}/${raw}`, `${dir}/film.mp4`))}`;
  const decode = (path: string) => `ffmpeg -v error -nostdin -xerror ${ligne(plan.controler(path))}`;
  // SHA-256 des octets, sans démultiplexage. Aucun chemin ni commande lus dans le cache.
  const hash = (file: string) => `ffmpeg -v error -nostdin -xerror -f data -i "${file}" -map 0 -c copy -f hash -hash sha256 -`;
  // Changer le numéro avec la recette de normalisation, ou pour écarter des plans abîmés (v8 : film en 1080 × 1920).
  // Le style et le SRT interviennent uniquement après l’assemblage.
  const recipe = `video-${CADRE.largeur}x${CADRE.hauteur}-30-pcm48-v8`;
  const audioRecipe = 'aac-v1';
  const SH = `#!/bin/bash
set -e
cd "$(dirname "$0")"
echo "${check}"
if ! command -v ffmpeg >/dev/null || ! command -v ffprobe >/dev/null; then
  echo "Installe FFmpeg et ffprobe : brew install ffmpeg"
  exit 1
fi
ffmpeg -version >/dev/null
ffprobe -version >/dev/null
filters=$(ffmpeg -hide_banner -filters 2>/dev/null)
${
  subtitles
    ? `test -s sous-titres.srt${enAss(mix) ? ' && test -s sous-titres.ass' : ''} || { echo "Sous-titres manquants. Prépare le montage à nouveau."; exit 1; }
if ! echo "$filters" | grep -q " subtitles "; then echo "Sans libass, les sous-titres seront séparés."; fi`
    : ''
}
for f in ${files.join(' ')}; do
  test -s "$f" || { echo "Vidéo manquante : $f"; exit 1; }
done
tmp=$(mktemp -d studio-XXXXXXXX)
trap 'rm -rf -- "$tmp"' EXIT
trap 'echo "Montage interrompu. Vérifie les fichiers et relance le montage." >&2' ERR
cache=.studio-cache
signature() {
  cat "$tmp/source.txt" > "$tmp/$f.txt" &&
  ${hash('$tmp/$f.mp4')} >> "$tmp/$f.txt" &&
  ${hash('$tmp/$f.wav')} >> "$tmp/$f.txt"
}
reprendre() {
  test -s "$cache/$f.txt" &&
  cp "$cache/$f.mp4" "$tmp/$f.mp4" &&
  cp "$cache/$f.wav" "$tmp/$f.wav" &&
  signature &&
  cmp -s "$tmp/$f.txt" "$cache/$f.txt"
}
ffmpeg -version > "$tmp/outils.txt"
ffprobe -version >> "$tmp/outils.txt"
echo "${recipe}" >> "$tmp/outils.txt"
echo "${audioRecipe}" > "$tmp/mix.txt"
expected=0
i=0
for f in ${files.join(' ')}; do
  i=$((i + 1))
  echo "${scene('$i', '$f')}"
  case "$f" in
${files
  .map((f, n) => {
    const { image, avant } = filtres[n];
    return `    ${f}) gain=${gains[n]} bornes=${bornes[n]} image="${image}" avant="${avant}" ;;`;
  })
  .join('\n')}
  esac
  cat "$tmp/outils.txt" > "$tmp/source.txt"
  echo "gain $gain images $bornes" >> "$tmp/source.txt"
  ${hash('$f')} >> "$tmp/source.txt"
  if reprendre; then
    echo "  Plan repris · $f"
  else
    ${ffmpeg} ${ligne(plan.image('$f', dansSh, '$tmp/$f.mp4'))}
    duration="$(${measure} "$tmp/$f.mp4")"
    audio="$(${probe('$f')})"
    if [ -z "$audio" ]; then
      echo "  Scène muette - Ajout de silence"
      ${ffmpeg} ${ligne(plan.silence('$duration', '$tmp/$f.wav'))}
    else
      echo "  Préparation du son"
      ${ffmpeg} ${ligne(plan.son('$f', `\${gain}`, dansSh, '$duration', '$tmp/$f.wav'))}
    fi
    signature
    touch "$tmp/$f.neuf"
  fi
  count="$(${frames} "$tmp/$f.mp4")"
  test "$count" -gt 0
  expected=$((expected + count))
  cat "$tmp/$f.txt" >> "$tmp/mix.txt"
  echo "file '$f.mp4'" >> "$tmp/liste.txt"
  echo "file '$f.wav'" >> "$tmp/son.txt"
done
echo "${join}"
signer_film() {
  cat "$tmp/mix.txt" > "$tmp/assemblage.txt" &&
  ${hash('$tmp/' + raw)} >> "$tmp/assemblage.txt"
}
if test -s "$cache/assemblage.txt" && cp "${raw}" "$tmp/${raw}" &&
   signer_film && cmp -s "$tmp/assemblage.txt" "$cache/assemblage.txt"; then
  echo "  Assemblage repris"
else
  ${concat('$tmp')}
  signer_film
fi
output=film.mp4
${
  !subtitles
    ? `echo "${copy}"
cp "$tmp/${raw}" "$tmp/$output"`
    : `if ! echo "$filters" | grep -q " subtitles "; then
  echo "${separate}"
  output=${separateFile}
  ${mux('$tmp')}
  test "$(${subtitleTrack} "$tmp/$output")" = mov_text
else
  echo "${embed}"
  ${burn('$tmp')}
fi`
}
echo "${verifying}"
${decode('$tmp/$output')}
test "$(${frames} "$tmp/$output")" = "$expected"
test ! -d "$output"
test ! -d "${raw}"
mv -f "$tmp/${raw}" "${raw}"
mv -f "$tmp/$output" "$output"
if [ ! -L "$cache" ] && mkdir -p "$cache"; then
  for f in ${files.join(' ')}; do
    if [ -f "$tmp/$f.neuf" ]; then
      mv -f "$tmp/$f.mp4" "$tmp/$f.wav" "$tmp/$f.txt" "$cache/" || echo "Plan non mis en cache · $f"
    fi
  done
  mv -f "$tmp/assemblage.txt" "$cache/" || echo "Assemblage non mis en cache"
fi
if [ "$output" = "${separateFile}" ]; then
  echo "${fallback}"
  exit 2
fi
echo "Terminé : film.mp4"
`;
  const BAT = `@echo off
setlocal DisableDelayedExpansion
set "created="
chcp 65001 >nul
cd /d "%~dp0" || goto erreur
echo ${check}
where ffmpeg >nul 2>nul || goto installer
where ffprobe >nul 2>nul || goto installer
ffmpeg -version >nul || goto installer
ffprobe -version >nul || goto installer
${
  subtitles
    ? `if not exist sous-titres.srt goto erreur${enAss(mix) ? '\nif not exist sous-titres.ass goto erreur' : ''}
ffmpeg -hide_banner -filters 2>nul | findstr /c:" subtitles " >nul
if errorlevel 1 echo Sans libass, les sous-titres seront separes.`
    : ''
}
${files.map((f) => `if not exist "${f}" goto erreur`).join('\n')}
set "work=studio-%RANDOM%-%RANDOM%"
mkdir "%work%" || goto erreur
set "created=1"
set "cache=.studio-cache"
ffmpeg -version > "%work%\\outils.txt" || goto erreur
ffprobe -version >> "%work%\\outils.txt" || goto erreur
>>"%work%\\outils.txt" echo ${recipe}
>"%work%\\mix.txt" echo ${audioRecipe}
set /a expected=0
${files
  .map((f, i) => {
    const { image, avant } = filtres[i];
    return `set "image=${image}"\nset "avant=${avant}"\ncall :scene ${f} ${i + 1} ${gains[i]} ${bornes[i]} || goto erreur`;
  })
  .join('\n')}
echo ${join}
call :assemblage
if errorlevel 1 (
  ${concat('%work%')} || goto erreur
  call :signerfilm || goto erreur
) else (
  echo   Assemblage repris
)
set "output=film.mp4"
${
  !subtitles
    ? `echo ${copy}
copy /y "%work%\\${raw}" "%work%\\film.mp4" >nul || goto erreur`
    : `ffmpeg -hide_banner -filters 2>nul | findstr /c:" subtitles " >nul
if errorlevel 1 (
  echo ${separate}
  set "output=${separateFile}"
  ${mux('%work%')} || goto erreur
  ${subtitleTrack} "%work%\\${separateFile}" > "%work%\\piste.txt" || goto erreur
  findstr /x "mov_text" < "%work%\\piste.txt" >nul || goto erreur
) else (
  echo ${embed}
  ${burn('%work%')} || goto erreur
)`
}
echo ${verifying}
${decode('%work%\\%output%')} || goto erreur
call :compter "%work%\\%output%" || goto erreur
if not "%count%"=="%expected%" goto erreur
if exist "%output%\\" goto erreur
if exist "${raw}\\" goto erreur
move /y "%work%\\${raw}" "${raw}" >nul || goto erreur
move /y "%work%\\%output%" "%output%" >nul || goto erreur
if not exist "%cache%\\" mkdir "%cache%"
if exist "%cache%\\" (
  ${files.map((f) => `if exist "%work%\\${f}.neuf" call :publier ${f}`).join('\n  ')}
  move /y "%work%\\assemblage.txt" "%cache%\\" >nul || echo Assemblage non mis en cache
)
call :nettoyer
if "%output%"=="${separateFile}" (
  echo ${fallback}
  pause
  exit /b 2
)
echo Termine : film.mp4
pause
exit /b 0

:publier
move /y "%work%\\%1.mp4" "%cache%\\" >nul || exit /b 1
move /y "%work%\\%1.wav" "%cache%\\" >nul || exit /b 1
move /y "%work%\\%1.txt" "%cache%\\" >nul || exit /b 1
exit /b 0

:signerfilm
type "%work%\\mix.txt" > "%work%\\assemblage.txt" || exit /b 1
${hash('%work%/' + raw)} >> "%work%\\assemblage.txt" || exit /b 1
exit /b 0

:assemblage
if not exist "%cache%\\assemblage.txt" exit /b 1
copy /b /y "${raw}" "%work%\\${raw}" >nul || exit /b 1
call :signerfilm || exit /b 1
fc /b "%work%\\assemblage.txt" "%cache%\\assemblage.txt" >nul || exit /b 1
exit /b 0

:signature
type "%work%\\source.txt" > "%work%\\%1.txt" || exit /b 1
${hash('%work%/%1.mp4')} >> "%work%\\%1.txt" || exit /b 1
${hash('%work%/%1.wav')} >> "%work%\\%1.txt" || exit /b 1
exit /b 0

:reprendre
if not exist "%cache%\\%1.txt" exit /b 1
copy /b /y "%cache%\\%1.mp4" "%work%\\%1.mp4" >nul || exit /b 1
copy /b /y "%cache%\\%1.wav" "%work%\\%1.wav" >nul || exit /b 1
call :signature %1 || exit /b 1
fc /b "%work%\\%1.txt" "%cache%\\%1.txt" >nul || exit /b 1
exit /b 0

:nettoyer
if not defined created exit /b 0
${files.map((f) => `for %%e in (mp4 wav txt neuf) do if exist "%work%\\${f}.%%e" del "%work%\\${f}.%%e"`).join('\n')}
for %%f in (source.txt outils.txt mix.txt assemblage.txt liste.txt son.txt audio.txt duree.txt images.txt piste.txt ${raw} ${separateFile} film.mp4) do if exist "%work%\\%%f" del "%work%\\%%f"
rmdir "%work%"
exit /b 0

:compter
${frames} %1 > "%work%\\images.txt" || exit /b 1
findstr /r /x "[1-9][0-9]*" < "%work%\\images.txt" >nul || exit /b 1
set /p "count="<"%work%\\images.txt" || exit /b 1
exit /b 0

:scene
echo ${scene('%2', '%1')}
type "%work%\\outils.txt" > "%work%\\source.txt" || exit /b 1
>>"%work%\\source.txt" echo gain %3 images %4
${hash('%1')} >> "%work%\\source.txt" || exit /b 1
call :reprendre %1
if not errorlevel 1 (
  echo   Plan repris - %1
  goto ajouter
)
${ffmpeg} ${ligne(plan.image('%1', dansBat, '%work%/%1.mp4'))} || exit /b 1
${measure} "%work%/%1.mp4" > "%work%/duree.txt" || exit /b 1
set /p "duration="<"%work%/duree.txt" || exit /b 1
${probe('%1')} > "%work%\\audio.txt" || exit /b 1
set "audio="
set /p "audio="<"%work%\\audio.txt"
if not defined audio (
  echo   Scène muette - Ajout de silence
  ${ffmpeg} ${ligne(plan.silence('%duration%', '%work%/%1.wav'))} || exit /b 1
) else (
  echo   Préparation du son
  ${ffmpeg} ${ligne(plan.son('%1', '%3', dansBat, '%duration%', '%work%/%1.wav'))} || exit /b 1
)
call :signature %1 || exit /b 1
type nul > "%work%\\%1.neuf" || exit /b 1
:ajouter
type "%work%\\%1.txt" >> "%work%\\mix.txt" || exit /b 1
call :compter "%work%\\%1.mp4" || exit /b 1
set /a expected+=count
echo file '%1.mp4'>>"%work%/liste.txt" || exit /b 1
echo file '%1.wav'>>"%work%/son.txt" || exit /b 1
exit /b 0

:installer
echo Installe FFmpeg et ffprobe : winget install Gyan.FFmpeg
:erreur
call :nettoyer
echo Montage interrompu. Verifie les fichiers et relance le montage.
pause
exit /b 1
`.replace(/\n/g, '\r\n');
  return { SH, BAT };
}
