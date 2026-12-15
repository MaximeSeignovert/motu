# Installation Windows de Motu : commande `motu`, raccourci menu Demarrer
# (epingle-le a la barre des taches), menu contextuel de l'Explorateur.
#
#   .\scripts\install-windows.ps1
#   .\scripts\install-windows.ps1 -DesktopShortcut
#   .\scripts\install-windows.ps1 -Remove

[CmdletBinding()]
param(
    [string]$Exe,
    [switch]$Remove,
    [switch]$DesktopShortcut
)

$ErrorActionPreference = "Stop"
. "$PSScriptRoot\windows-install-lib.ps1"

if (-not $IsWindows -and $env:OS -ne "Windows_NT") {
    throw "Ce script est reserve a Windows."
}

$repoRoot = Split-Path -Parent $PSScriptRoot
$contextKey = "Motu"
# Les guillemets autour de %1 et %V sont obligatoires : Explorer substitue le
# chemin brut dans la valeur de commande sans l'entourer lui-meme. Sans eux, un
# dossier comme "C:\Autres projets\mon appli" est decoupe en plusieurs
# arguments : Motu s'ouvre alors sans projet (il recoit seulement "C:\Autres").
$shellTargets = @(
    @{ Hive = "Directory\shell\$contextKey"; Arg = '"%1"' },
    @{ Hive = "Directory\background\shell\$contextKey"; Arg = '"%V"' }
)

function Remove-ExplorerIntegration {
    foreach ($target in $shellTargets) {
        $path = "HKCU:\Software\Classes\$($target.Hive)"
        if (Test-Path -LiteralPath $path) {
            Remove-Item -LiteralPath $path -Recurse -Force
        }
    }
}

function Set-ExplorerIntegration {
    param([string]$MotuExe)
    $label = "Ouvrir avec Motu"
    foreach ($target in $shellTargets) {
        $base = "HKCU:\Software\Classes\$($target.Hive)"
        New-Item -Path $base -Force | Out-Null
        Set-ItemProperty -LiteralPath $base -Name "(Default)" -Value $label
        Set-ItemProperty -LiteralPath $base -Name "Icon" -Value "`"$MotuExe`",0"
        Set-ItemProperty -LiteralPath $base -Name "Position" -Value "Top"
        $commandKey = Join-Path $base "command"
        New-Item -Path $commandKey -Force | Out-Null
        Set-ItemProperty -LiteralPath $commandKey -Name "(Default)" -Value "`"$MotuExe`" $($target.Arg)"
    }
}

function New-MotuShortcut {
    param(
        [string]$LinkPath,
        [string]$MotuExe,
        [string]$Description = "Motu - editeur de code"
    )
    $parent = Split-Path -Parent $LinkPath
    if (-not (Test-Path -LiteralPath $parent)) {
        New-Item -ItemType Directory -Path $parent -Force | Out-Null
    }
    if (Test-Path -LiteralPath $LinkPath) {
        Remove-Item -LiteralPath $LinkPath -Force
    }
    $shell = New-Object -ComObject WScript.Shell
    $shortcut = $shell.CreateShortcut($LinkPath)
    $shortcut.TargetPath = $MotuExe
    $shortcut.WorkingDirectory = Split-Path -Parent $MotuExe
    $shortcut.IconLocation = "$MotuExe,0"
    $shortcut.Description = $Description
    $shortcut.Save()
}

function Remove-MotuShortcuts {
    $paths = @(
        (Join-Path $env:APPDATA "Microsoft\Windows\Start Menu\Programs\Motu.lnk"),
        (Join-Path $env:USERPROFILE "Desktop\Motu.lnk")
    )
    foreach ($path in $paths) {
        if (Test-Path -LiteralPath $path) {
            Remove-Item -LiteralPath $path -Force
        }
    }
}

if ($Remove) {
    & "$PSScriptRoot\install-command.ps1" -Remove
    Remove-ExplorerIntegration
    Remove-MotuShortcuts
    Write-Host "Integration Windows Motu retiree." -ForegroundColor Yellow
    return
}

$resolved = Resolve-MotuExePath -Exe $Exe -RepoRoot $repoRoot
$stableExe = Install-MotuStableCopy -SourceExe $resolved

& "$PSScriptRoot\install-command.ps1" -Exe $stableExe
Set-ExplorerIntegration -MotuExe $stableExe

$startMenu = Join-Path $env:APPDATA "Microsoft\Windows\Start Menu\Programs\Motu.lnk"
New-MotuShortcut -LinkPath $startMenu -MotuExe $stableExe
Write-Host "Raccourci menu Demarrer : $startMenu" -ForegroundColor Green
Write-Host "  (clic droit sur Motu -> epingler a la barre des taches)" -ForegroundColor Cyan

if ($DesktopShortcut) {
    $desktop = [Environment]::GetFolderPath("Desktop")
    $desktopLink = Join-Path $desktop "Motu.lnk"
    New-MotuShortcut -LinkPath $desktopLink -MotuExe $stableExe
    Write-Host "Raccourci bureau : $desktopLink" -ForegroundColor Green
}

Write-Host ""
Write-Host "Menu contextuel Explorateur : Ouvrir avec Motu sur les dossiers." -ForegroundColor Green
Write-Host "Binaire installe : $stableExe" -ForegroundColor DarkGray