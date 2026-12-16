import { audioMap, checkedMix, defaultMix, type Mix } from './mix';
/** Zones de l'écran que l'application recouvre sur le téléphone (en % du cadre 9:16, approximatives) :
    bandeau du haut, légende et barre du bas, colonne d'icônes à droite entre deux hauteurs. */
export const PHONE_ZONES = { top: 9, bottom: 20, right: 15, rightFrom: 30, rightTo: 80 };
/** Style des sous-titres incrustés. Pour un SRT, libass dessine sur 384 × 288 : taille, contour et marge basse
    en 288es de la hauteur, marges de côté en 384es de la largeur. Marges de côté égales pour rester centré,
    assez larges pour passer à gauche de la colonne d'icônes ; marge basse au-dessus de la légende.
    L'aperçu TikTok s'en sert pour placer les sous-titres comme dans le film. */
export const SUB_STYLE = { ...defaultMix, marginL: 60, marginR: 60, refWidth: 384, refHeight: 288 };
/** Les noms viennent des tâches du film. Aucune recherche par motif dans le dossier. */
export function montage(files: string[], subtitles = true, options: Mix = defaultMix, seconds = 0) {
  const mix = checkedMix(options);
  const mapping = audioMap(mix, seconds);
  const SUBS = `subtitles=sous-titres.srt:force_style='FontName=Arial,FontSize=${mix.font},Bold=1,PrimaryColour=${mix.yellow ? '&H0000FFFF' : '&H00FFFFFF'},Outline=${mix.outline},Shadow=0,Alignment=2,MarginL=${SUB_STYLE.marginL},MarginR=${SUB_STYLE.marginR},MarginV=${mix.marginV}'`;

  if (!files.length || files.some((f) => !/^\d{2,}-scene\.(mp4|webm)$/.test(f)) || new Set(files).size !== files.length)
    throw new Error('Liste de scènes incorrecte. Vérifie les vidéos.');
  // Avec apad et -shortest, le son peut dépasser la dernière image. Deux segments AAC
  // peuvent alors avoir le même horodatage au raccord. Borner le PCM avant un seul encodage AAC.
  // Garder les erreurs et le temps encodé, sans noyer les étapes sous les détails des codecs.
  const ffmpeg = 'ffmpeg -hide_banner -loglevel error -stats -y';
  const check = '[1/4] Vérification de FFmpeg et des fichiers';
  const scene = (index: string, file: string) => `[2/4] Scène ${index} sur ${files.length} - Préparation de la vidéo ${file}`;
  const join = '[3/4] Assemblage des images et du son';
  const copy = '[4/4] Copie du film sans sous-titres';
  const separate = '[4/4] Ajout des sous-titres sur une piste séparée';
  const embed = '[4/4] Incrustation des sous-titres dans la vidéo';
  const fallback = 'Sous-titres séparés dans film-sous-titres-separes.mp4. TikTok ne les affichera pas. Installe FFmpeg avec libass.';
  const normalise =
    '-map 0:V:0 -an -vf "scale=720:1280:force_original_aspect_ratio=decrease,pad=720:1280:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=30,format=yuv420p" -c:v libx264 -crf 18 -preset medium';
  const measure = 'ffprobe -v error -select_streams v:0 -show_entries stream=duration -of csv=p=0';
  const probe = 'ffprobe -v error -select_streams a:0 -show_entries stream=codec_type -of csv=p=0';
  const silent = '-f lavfi -i anullsrc=r=48000:cl=stereo';
  // Réduire les écarts entre prises avant le remplissage. Le silence synthétique
  // est infini, il ne doit jamais passer par le filtre de normalisation.
  const level = 'loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000,asetpts=N/SR/TB,apad';
  const sound = (duration: string, filter = 'apad') => `-map 0:a:0 -af ${filter} -t "${duration}" -ar 48000 -ac 2 -c:a pcm_s16le`;
  // Toutes les sorties restent dans le dossier temporaire du film jusqu'au contrôle final.
  const raw = 'film-sans-sous-titres.mp4';
  const separateFile = 'film-sous-titres-separes.mp4';
  const frames = 'ffprobe -v error -select_streams v:0 -show_entries stream=nb_frames -of csv=p=0';
  const subtitleTrack = 'ffprobe -v error -select_streams s:0 -show_entries stream=codec_name -of csv=p=0';
  const verifying = 'Vérification des images et du son du film…';
  const concat = (dir: string) =>
    `${ffmpeg} -xerror -f concat -i "${dir}/liste.txt" -f concat -i "${dir}/son.txt" ${mapping} -c:v copy -c:a aac -b:a 192k "${dir}/${raw}"`;
  const mux = (dir: string) =>
    `${ffmpeg} -xerror -i "${dir}/${raw}" -i sous-titres.srt -map 0 -map 1 -c copy -c:s mov_text "${dir}/${separateFile}"`;
  const burn = (dir: string) =>
    `${ffmpeg} -xerror -i "${dir}/${raw}" -vf "${SUBS}" -c:v libx264 -crf 18 -preset medium -c:a copy "${dir}/film.mp4"`;
  const decode = (path: string) => `ffmpeg -v error -xerror -abort_on empty_output_stream -i "${path}" -map 0:v:0 -map 0:a:0 -f null -`;
  // SHA-256 des octets, sans démultiplexage. Aucun chemin ni commande lus dans le cache.
  const hash = (file: string) => `ffmpeg -v error -nostdin -xerror -f data -i "${file}" -map 0 -c copy -f hash -hash sha256 -`;
  // Changer le numéro avec la recette de normalisation. Le style et le SRT
  // interviennent uniquement après l’assemblage. Le son dépend du mixage.
  const recipe = 'video-720x1280-30-pcm48-v1';
  const audioRecipe =
    mix.music && mix.volume
      ? `mix-v1-${mix.music}-${mix.volume}-${Number(mix.fade)}-${Number(mix.duck)}-${mix.fade ? seconds : 0}`
      : 'aac-v1';
  const song = mix.music && mix.volume ? `musique.${mix.music}` : '';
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
level=apad
if echo "$filters" | grep -q " loudnorm "; then level="${level}"; fi
${
  subtitles
    ? `test -s sous-titres.srt || { echo "Sous-titres manquants. Prépare le montage à nouveau."; exit 1; }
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
echo "${recipe} $level" >> "$tmp/outils.txt"
echo "${audioRecipe}" > "$tmp/mix.txt"
${song ? `${hash(song)} >> "$tmp/mix.txt"` : ''}
expected=0
i=0
for f in ${files.join(' ')}; do
  i=$((i + 1))
  echo "${scene('$i', '$f')}"
  cat "$tmp/outils.txt" > "$tmp/source.txt"
  ${hash('$f')} >> "$tmp/source.txt"
  if reprendre; then
    echo "  Plan repris · $f"
  else
    ${ffmpeg} -xerror -i "$f" ${normalise} "$tmp/$f.mp4"
    duration="$(${measure} "$tmp/$f.mp4")"
    audio="$(${probe} "$f")"
    if [ -z "$audio" ]; then
      echo "  Scène muette - Ajout de silence"
      ${ffmpeg} -xerror ${silent} ${sound('$duration')} "$tmp/$f.wav"
    else
      echo "  Préparation du son"
      ${ffmpeg} -xerror -i "$f" ${sound('$duration', '$level')} "$tmp/$f.wav"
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
set "level=apad"
ffmpeg -hide_banner -filters 2>nul | findstr /c:" loudnorm " >nul
if not errorlevel 1 set "level=${level}"
${
  subtitles
    ? `if not exist sous-titres.srt goto erreur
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
>>"%work%\\outils.txt" echo ${recipe} %level%
>"%work%\\mix.txt" echo ${audioRecipe}
${song ? `${hash(song)} >> "%work%\\mix.txt" || goto erreur` : ''}
set /a expected=0
${files.map((f, i) => `call :scene ${f} ${i + 1} || goto erreur`).join('\n')}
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
${hash('%1')} >> "%work%\\source.txt" || exit /b 1
call :reprendre %1
if not errorlevel 1 (
  echo   Plan repris - %1
  goto ajouter
)
${ffmpeg} -xerror -i "%1" ${normalise} "%work%/%1.mp4" || exit /b 1
call :signature %1 || exit /b 1
type nul > "%work%\\%1.neuf" || exit /b 1
:ajouter
type "%work%\\%1.txt" >> "%work%\\mix.txt" || exit /b 1
call :compter "%work%\\%1.mp4" || exit /b 1
set /a expected+=count
call :compter "%work%\\%1.mp4" || exit /b 1
set /a expected+=count
${measure} "%work%/%1.mp4" > "%work%/duree.txt" || exit /b 1
set /p "duration="<"%work%/duree.txt" || exit /b 1
${probe} "%1" > "%work%\\audio.txt" || exit /b 1
set "audio="
set /p "audio="<"%work%\\audio.txt"
if not defined audio (
  echo   Scène muette - Ajout de silence
  ${ffmpeg} -xerror ${silent} ${sound('%duration%')} "%work%/%1.wav" || exit /b 1
) else (
  echo   Préparation du son
  ${ffmpeg} -xerror -i "%1" ${sound('%duration%', '%level%')} "%work%/%1.wav" || exit /b 1
)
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
