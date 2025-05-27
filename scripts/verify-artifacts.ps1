# scripts/verify-artifacts.ps1 — sanity-check everything under releases/.
#
# What it checks:
#   1. every .zip under releases/artifacts opens as a real zip (System.IO.Compression)
#   2. the primary artifact contains manifest.json + recovery-log.txt
#   3. every file listed in the artifact manifest exists inside the zip and
#      matches its recorded sha256
#   4. the expected-assembly-sha256 recorded in recovery-log.txt matches the
#      value in legacy/include/recovery.hpp (kExpectedDigest)
#
# Usage:
#   powershell -ExecutionPolicy Bypass -File scripts\verify-artifacts.ps1

$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.IO.Compression.FileSystem
$root = Split-Path -Parent $PSScriptRoot
$art  = Join-Path $root "releases\artifacts"
$fail = 0

function Fail($msg) { Write-Host "FAIL  $msg" -ForegroundColor Red; $script:fail++ }
function Ok($msg)   { Write-Host "ok    $msg" }

# --- 1. zips open -----------------------------------------------------------
$zips = Get-ChildItem -Filter *.zip $art
if ($zips.Count -lt 3) { Fail "expected >=3 zips, found $($zips.Count)" }
$artifacts = Get-ChildItem -File $art
if ($artifacts.Count -lt 5) { Fail "expected >=5 artifacts under releases/artifacts, found $($artifacts.Count)" }
foreach ($z in $zips) {
    try {
        $archive = [System.IO.Compression.ZipFile]::OpenRead($z.FullName)
        Ok ("{0,-46} {1,4} entries" -f $z.Name, $archive.Entries.Count)
        $archive.Dispose()
    } catch {
        Fail "$($z.Name) does not open as a zip: $($_.Exception.Message)"
    }
}

# --- 2/3. primary artifact manifest ---------------------------------------
$primary = Join-Path $art "artifact-0x3cI0-n8It7s-3dde9.zip"
$archive = [System.IO.Compression.ZipFile]::OpenRead($primary)
$byName = @{}
foreach ($e in $archive.Entries) { $byName[$e.FullName.Replace("\", "/")] = $e }

foreach ($required in @("manifest.json", "recovery-log.txt")) {
    if ($byName.ContainsKey($required)) { Ok "primary contains $required" }
    else { Fail "primary is missing $required" }
}

if ($byName.ContainsKey("manifest.json")) {
    $reader = New-Object System.IO.StreamReader($byName["manifest.json"].Open())
    $manifest = $reader.ReadToEnd() | ConvertFrom-Json
    $reader.Dispose()
    $checked = 0
    foreach ($entry in $manifest.files) {
        if (-not $byName.ContainsKey($entry.path)) { Fail "manifest lists missing file $($entry.path)"; continue }
        $s = $byName[$entry.path].Open()
        $sha = [System.Security.Cryptography.SHA256]::Create()
        $hash = ($sha.ComputeHash($s) | ForEach-Object { $_.ToString("x2") }) -join ""
        $s.Dispose()
        if ($hash -ne $entry.sha256) { Fail "checksum mismatch $($entry.path)" }
        $checked++
    }
    Ok "manifest checksums verified ($checked files)"
}

# --- 4. digest agrees with the C++ header ----------------------------------
if ($byName.ContainsKey("recovery-log.txt")) {
    $reader = New-Object System.IO.StreamReader($byName["recovery-log.txt"].Open())
    $logText = $reader.ReadToEnd()
    $reader.Dispose()
    $hpp = Get-Content -Raw (Join-Path $root "legacy\include\recovery.hpp")
    $m1 = [regex]::Match($logText, "expected-assembly-sha256:\s*([0-9a-f]{64})")
    $m2 = [regex]::Match($hpp, 'kExpectedDigest\s*=\s*"([0-9a-f]{64})"')
    if ($m1.Success -and $m2.Success -and $m1.Groups[1].Value -eq $m2.Groups[1].Value) {
        Ok "recovery-log expected digest matches kExpectedDigest"
    } else {
        Fail "recovery-log / recovery.hpp digest mismatch (log='$($m1.Groups[1].Value)' hpp='$($m2.Groups[1].Value)')"
    }
}
$archive.Dispose()

if ($fail -gt 0) { Write-Host "`n$fail check(s) failed" -ForegroundColor Red; exit 1 }
Write-Host "`nall artifact checks passed"
