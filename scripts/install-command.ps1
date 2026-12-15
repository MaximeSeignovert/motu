# Rend la commande `motu` disponible dans le terminal, exactement comme `code`
# pour VS Code : un shim `motu.cmd` dans un dossier dedie
# (%LOCALAPPDATA%\Motu\bin), ce dossier ajoute au PATH de l'utilisateur, et le
# shim qui transmet ses arguments au vrai binaire.
#
# Le PATH n'est modifie qu'une fois : relancer le script ne cree pas de doublon,
# il met simplement le shim a jour (utile apres un nouveau build).
#
#   .\scripts\install-command.ps1            # install/refresh
#   .\scripts\install-command.ps1 -Remove    # retire la commande

[CmdletBinding()]
param(
    # Binaire a utiliser. Par defaut : build release, sinon debug, sinon une
    # installation NSIS de Motu.
    [string]$Exe,
    # Retire la commande du PATH et supprime le shim.
    [switch]$Remove
)

$ErrorActionPreference = "Stop"

if (-not $IsWindows -and $env:OS -ne "Windows_NT") {
    throw "Ce script installe la commande sous Windows. Sur macOS/Linux : ln -sf <binaire> /usr/local/bin/motu"
}

. "$PSScriptRoot\windows-install-lib.ps1"

$binDir = Join-Path $env:LOCALAPPDATA "Motu\bin"
$shim = Join-Path $binDir "motu.cmd"

if ($Remove) {
    $remaining = Get-UserPath | Where-Object { -not (Test-SamePath $_ $binDir) }
    Save-UserPath @($remaining)
    if (Test-Path -LiteralPath $shim) { Remove-Item -LiteralPath $shim -Force }
    Write-Host "Commande 'motu' retiree. Rouvre ton terminal pour que le changement prenne effet." -ForegroundColor Yellow
    return
}

$repoRoot = Split-Path -Parent $PSScriptRoot
$Exe = Resolve-MotuExePath -Exe $Exe -RepoRoot $repoRoot

New-Item -ItemType Directory -Path $binDir -Force | Out-Null

# Le shim est en ASCII et sans accent : un .cmd contenant un BOM UTF-8 fait
# afficher un caractere parasite a cmd.exe avant la premiere ligne.
$lines = @(
    '@echo off',
    'rem Shim cree par Motu : transmet la ligne de commande au binaire de l''application.',
    'rem Les arguments sont repris tels quels (%*), par exemple : motu . ou motu C:\un dossier',
    ('"' + $Exe + '" %*')
)
Set-Content -LiteralPath $shim -Value $lines -Encoding ASCII

$entries = Get-UserPath
if (-not ($entries | Where-Object { Test-SamePath $_ $binDir })) {
    Save-UserPath @($entries + $binDir)
    Write-Host "Dossier ajoute au PATH utilisateur : $binDir" -ForegroundColor Green
} else {
    Write-Host "Dossier deja dans le PATH : $binDir" -ForegroundColor DarkGray
}

Write-Host ""
Write-Host "Commande 'motu' installee -> $Exe" -ForegroundColor Green
Write-Host "Rouvre ton terminal, puis essaye :" -ForegroundColor Cyan
Write-Host "  motu ." -ForegroundColor White
Write-Host "  motu C:\chemin\vers\un\projet" -ForegroundColor White
