# Comparaison ponctuelle sur un profil de CI. Aucun outil de mesure dans le paquet.
$ErrorActionPreference = 'Stop'
$dossier = New-Item -ItemType Directory -Path (Join-Path $env:RUNNER_TEMP 'whisper-mesures')
function Recevoir-Fichier([string]$url, [string]$nom, [string]$empreinte) {
  $chemin = Join-Path $dossier.FullName $nom
  Invoke-WebRequest -Uri $url -OutFile $chemin -MaximumRetryCount 2
  if ((Get-FileHash -Algorithm SHA256 $chemin).Hash -ne $empreinte) { throw "Empreinte invalide pour $nom" }
}
Recevoir-Fichier 'https://github.com/ggml-org/whisper.cpp/releases/download/b5907/whisper-bin-x64.zip' 'cli.zip' 'ecca07b277d943e9b9f4712856a144b857271a6b333104e511e1988e80db582b'
Recevoir-Fichier 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base-q8_0.bin' 'base.bin' 'c577b9a86e7e048a0b7eada054f4dd79a56bbfa911fbdacf900ac5b567cbb7d9'
Expand-Archive (Join-Path $dossier.FullName 'cli.zip') $dossier.FullName
$recette = Get-Content -Raw (Join-Path $env:STUDIO_OUTILS_REELS 'outils.json') | ConvertFrom-Json
$ffmpeg = Join-Path $env:STUDIO_OUTILS_REELS $recette.chemins.ffmpeg
& $ffmpeg -v error -i test/fixtures/voix-fr.mp3 -ac 1 -ar 16000 (Join-Path $dossier.FullName 'source.wav')
if ($LASTEXITCODE -ne 0) { throw 'Échec de la conversion' }
$programme = New-Object System.Diagnostics.Process
$programme.StartInfo.FileName = Join-Path $dossier.FullName 'Release/whisper-cli.exe'
$programme.StartInfo.WorkingDirectory = $dossier.FullName
$programme.StartInfo.Arguments = '-ng -t 1 -m base.bin -l fr -f source.wav -oj -of mesure'
$programme.StartInfo.UseShellExecute = $false
$chrono = [System.Diagnostics.Stopwatch]::StartNew()
$null = $programme.Start()
$pic = 0
while (!$programme.WaitForExit(100)) {
  $programme.Refresh()
  if (!$programme.HasExited) { $pic = [Math]::Max([long]$pic,$programme.PeakWorkingSet64) }
  if ($chrono.Elapsed.TotalMinutes -gt 3) { $programme.Kill(); throw 'Temps dépassé' }
}
if ($programme.ExitCode -ne 0) { throw 'Échec de Whisper' }
$sortie = Get-Content -Raw (Join-Path $dossier.FullName 'mesure.json') | ConvertFrom-Json
@{ ms=$chrono.ElapsedMilliseconds; picOctets=$pic; phrases=$sortie.transcription } | ConvertTo-Json -Depth 6 -Compress
