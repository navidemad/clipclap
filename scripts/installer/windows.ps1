# Installe ou met à jour ClipClap sous Windows 64 bits, sans l'avertissement SmartScreen, dans PowerShell :
#   irm https://raw.githubusercontent.com/navidemad/clipclap/main/scripts/installer/windows.ps1 | iex
# PowerShell ne marque pas le fichier comme venu d'Internet : Windows lance l'installateur sans avertissement.
# Le script lit le canal de mise à jour de l'app, vérifie la taille et l'empreinte SHA-256 de l'installateur,
# puis l'exécute en silence pour ton seul compte (sans droits administrateur). Tes projets et réglages restent en place.
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$depot = if ($env:CLIPCLAP_DEPOT) { $env:CLIPCLAP_DEPOT } else { 'https://github.com/navidemad/clipclap' }

function Echec($message) { Write-Host "✕ $message" -ForegroundColor Red; throw $message }

if (-not [Environment]::Is64BitOperatingSystem) { Echec 'ClipClap demande Windows 64 bits.' }

Write-Host 'Recherche de la dernière version…'
# GitHub sert l'index en octet-stream : le lire depuis un fichier, en UTF-8, quelle que soit la version de PowerShell.
$chemin = Join-Path ([IO.Path]::GetTempPath()) 'clipclap-coquille.json'
try { Invoke-WebRequest "$depot/releases/download/canal-coquille/coquille.json" -OutFile $chemin -UseBasicParsing }
catch { Echec 'Canal de mise à jour introuvable. Vérifie ta connexion internet.' }
$index = Get-Content $chemin -Raw -Encoding UTF8 | ConvertFrom-Json
Remove-Item $chemin -ErrorAction SilentlyContinue
# L'index enveloppe son corps signé dans une chaîne JSON.
$corps = $index.corps | ConvertFrom-Json
$fichier = $corps.fichiers.'win32-x64'
$version = $corps.version
if ($fichier.nom -notmatch '^ClipClap-[0-9.]+-windows-x64\.exe$') { Echec "Paquet inattendu dans le canal : $($fichier.nom)" }

$installateur = Join-Path ([IO.Path]::GetTempPath()) $fichier.nom
Write-Host "Téléchargement de ClipClap $version…"
try { Invoke-WebRequest "$depot/releases/download/coquille-v$version/$($fichier.nom)" -OutFile $installateur -UseBasicParsing }
catch { Echec 'Téléchargement interrompu. Relance la commande.' }
try {
  if ((Get-Item $installateur).Length -ne [int64]$fichier.taille) { Echec 'Fichier incomplet. Relance la commande.' }
  if ((Get-FileHash $installateur -Algorithm SHA256).Hash.ToLower() -ne $fichier.sha256) {
    Echec "Empreinte différente de celle du canal : rien n'a été installé."
  }
  Write-Host 'Installation… ClipClap se ferme s’il est ouvert, puis se rouvre.'
  # Installateur par utilisateur : /S en silence, --force-run rouvre l'app une fois installée.
  $processus = Start-Process $installateur -ArgumentList '/S', '--force-run' -Wait -PassThru
  if ($processus.ExitCode -ne 0) { Echec "L'installateur s'est arrêté (code $($processus.ExitCode)). Ferme ClipClap, puis relance la commande." }
  Write-Host "✓ ClipClap $version est installé." -ForegroundColor Green
}
finally { Remove-Item $installateur -ErrorAction SilentlyContinue }
