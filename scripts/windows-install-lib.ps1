# Fonctions partagées par install-command.ps1 et install-windows.ps1

function Get-MotuInstallRoot {
    return Join-Path $env:LOCALAPPDATA "Motu"
}

function Get-MotuStableExe {
    return Join-Path (Get-MotuInstallRoot) "Motu.exe"
}

function Get-UserPath {
    $value = [Environment]::GetEnvironmentVariable("Path", "User")
    if ([string]::IsNullOrWhiteSpace($value)) { return @() }
    return @($value -split ";" | Where-Object { -not [string]::IsNullOrWhiteSpace($_) })
}

function Save-UserPath([string[]]$entries) {
    [Environment]::SetEnvironmentVariable("Path", ($entries -join ";"), "User")
}

function Test-SamePath([string]$left, [string]$right) {
    return $left.TrimEnd("\") -ieq $right.TrimEnd("\")
}

function Find-MotuExe {
    param([string]$RepoRoot)
    $candidates = @(
        (Join-Path $RepoRoot "src-tauri\target\release\motu.exe"),
        (Join-Path $RepoRoot "src-tauri\target\debug\motu.exe"),
        (Get-MotuStableExe),
        (Join-Path $env:LOCALAPPDATA "Programs\Motu\Motu.exe"),
        (Join-Path $env:ProgramFiles "Motu\Motu.exe")
    )
    foreach ($candidate in $candidates) {
        if (Test-Path -LiteralPath $candidate) { return $candidate }
    }
    return $null
}

function Resolve-MotuExePath {
    param(
        [string]$Exe,
        [string]$RepoRoot
    )
    if (-not $Exe) {
        $Exe = Find-MotuExe -RepoRoot $RepoRoot
        if (-not $Exe) {
            throw "Aucun binaire Motu trouve. Compile-le d'abord : npm run build:app (ou cargo build --release dans src-tauri)."
        }
    }
    if (-not (Test-Path -LiteralPath $Exe)) {
        throw "Binaire introuvable : $Exe"
    }
    return (Resolve-Path -LiteralPath $Exe).Path
}

function Install-MotuStableCopy {
    param([string]$SourceExe)
    $dest = Get-MotuStableExe
    $dir = Split-Path -Parent $dest
    New-Item -ItemType Directory -Path $dir -Force | Out-Null
    if ((Test-Path -LiteralPath $dest) -and ((Get-Item -LiteralPath $dest).LastWriteTime -ge (Get-Item -LiteralPath $SourceExe).LastWriteTime)) {
        return $dest
    }
    Copy-Item -LiteralPath $SourceExe -Destination $dest -Force
    return $dest
}