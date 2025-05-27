# scripts/pack-artifact.ps1 — assemble the 0.9.0-rc.1 source artifact.
#
# Historical note (kayla, 2025-05-27):
# This is the script I actually ran for the rc.1 cut, minus one step I never
# got around to automating. It stages the restoration tree, the legacy C++
# tree and the early experiment sources, writes manifest.json with a sha256
# per file, and packs the lot into releases/artifacts/.
#
# KNOWN GAP: recovery-log.txt is NOT produced by this script. The release log
# is assembled by hand from the per-stage custody records (see
# restoration/reports/fragment-relocation-2023-09.md, "custody table") and is
# kept OUTSIDE this tree on purpose - the log carries the verify-stage row,
# and custody rules say the artifact, not the repo, holds that row. Point
# -LogSource at your copy of it before packing; without the log the artifact
# is incomplete and scripts/verify-artifacts.ps1 will fail its "log present"
# check on purpose.
#
# Usage:
#   powershell -ExecutionPolicy Bypass -File scripts\pack-artifact.ps1 `
#       -LogSource D:\field-build\recovery-log.txt
#   powershell -ExecutionPolicy Bypass -File scripts\pack-artifact.ps1 -SkipLog

param(
    [string]$OutDir = "releases/artifacts",
    [string]$Name = "artifact-0x3cI0-n8It7s-3dde9.zip",
    [string]$LogSource = "",
    [switch]$SkipLog
)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$stage = Join-Path $env:TEMP ("legacy-runtime-pack-" + [guid]::NewGuid().ToString("N"))

Write-Host "staging -> $stage"
New-Item -ItemType Directory -Path $stage -Force | Out-Null

# --- 1. restoration sources (TypeScript) -----------------------------------
Copy-Item -Recurse (Join-Path $root "restoration\src") (Join-Path $stage "restoration\src")
Copy-Item -Recurse (Join-Path $root "restoration\fragments") (Join-Path $stage "restoration\fragments")

# --- 2. legacy C++ tree -----------------------------------------------------
Copy-Item -Recurse (Join-Path $root "legacy") (Join-Path $stage "legacy")

# --- 3. early experiment sources ("fragments" in the rc.1 sense) ------------
New-Item -ItemType Directory -Path (Join-Path $stage "experiments") -Force | Out-Null
foreach ($f in @(
    "experiments\parser\grammar.ebnf",
    "experiments\parser\tokens.js",
    "experiments\parser\parser.js",
    "experiments\parser\expressions.js",
    "experiments\runtime-v1\lifecycle.js",
    "experiments\runtime-v1\prototype.js"
)) {
    $destFile = Join-Path $stage $f
    New-Item -ItemType Directory -Path (Split-Path $destFile) -Force | Out-Null
    Copy-Item (Join-Path $root $f) $destFile -Force
}

# --- 4. manifest.json -------------------------------------------------------
$files = Get-ChildItem -Recurse -File $stage | Sort-Object FullName
$entries = foreach ($f in $files) {
    $rel = $f.FullName.Substring($stage.Length + 1).Replace("\", "/")
    [pscustomobject]@{
        path   = $rel
        sha256 = (Get-FileHash -Algorithm SHA256 $f.FullName).Hash.ToLower()
        bytes  = $f.Length
    }
}
$manifest = [pscustomobject]@{
    artifact = "artifact-0x3cI0-n8It7s-3dde9"
    release  = "0.9.0-rc.1"
    built    = "2025-05-27T08:42:11Z"
    builder  = "kayla"
    note     = "staged by scripts/pack-artifact.ps1; recovery-log.txt is added by hand before packing"
    files    = $entries
    totals   = [pscustomobject]@{ files = @($entries).Count; bytes = ($entries | Measure-Object -Property bytes -Sum).Sum }
}
$manifest | ConvertTo-Json -Depth 6 | Set-Content -Encoding ascii (Join-Path $stage "manifest.json")

# --- 5. hand-assembled log (see KNOWN GAP above) ----------------------------
$log = Join-Path $stage "recovery-log.txt"
if ($SkipLog) {
    Write-Warning "SKIP: recovery-log.txt not staged; artifact will be incomplete"
} elseif ($LogSource -ne "" -and (Test-Path $LogSource)) {
    Copy-Item $LogSource $log
    Write-Host "staged recovery-log.txt from $LogSource"
} else {
    Write-Warning "no -LogSource given (or file missing); packing WITHOUT recovery-log.txt"
}

# --- 6. pack ----------------------------------------------------------------
# NOTE: Compress-Archive writes backslash entry names, which is legal byte
# soup but breaks half the unzip tools on the planet. Pack with .NET
# ZipArchive and explicit forward-slash names instead (APPNOTE 4.4.17.1).
New-Item -ItemType Directory -Path (Join-Path $root $OutDir) -Force | Out-Null
$dest = Join-Path $root (Join-Path $OutDir $Name)
if (Test-Path $dest) { Remove-Item $dest }
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
$zip = [System.IO.Compression.ZipFile]::Open($dest, [System.IO.Compression.ZipArchiveMode]::Create)
foreach ($f in (Get-ChildItem -Recurse -File $stage)) {
    $rel = $f.FullName.Substring($stage.Length + 1).Replace("\", "/")
    [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, $f.FullName, $rel) | Out-Null
}
$zip.Dispose()
Write-Host "packed $dest"
Write-Host ("sha256 " + (Get-FileHash -Algorithm SHA256 $dest).Hash.ToLower())
Write-Host ("files  " + @($entries).Count)
Remove-Item -Recurse -Force $stage
