<#
.SYNOPSIS
  Skrip backup otomatis database MySQL SIDOKPP (XAMPP / server Windows).
.DESCRIPTION
  Membaca DATABASE_URL dari file .env di root repo, menjalankan mysqldump ke folder backups/,
  serta menghapus file backup yang lebih tua dari 30 hari.
  Cocok dijadwalkan harian lewat Windows Task Scheduler.
#>

param(
  [int]$RetentionDays = 30
)

$ErrorActionPreference = "Stop"

$RepoRoot = Split-Path -Parent $PSScriptRoot
$EnvFile = Join-Path $RepoRoot ".env"
$BackupsDir = Join-Path $RepoRoot "backups"

if (-not (Test-Path $EnvFile)) {
  throw "File .env tidak ditemukan di $EnvFile"
}

$DbUrlLine = Get-Content $EnvFile | Where-Object { $_ -match '^\s*DATABASE_URL\s*=' } | Select-Object -First 1
if (-not $DbUrlLine) {
  throw "DATABASE_URL tidak ditemukan di $EnvFile"
}

$DbUrl = ($DbUrlLine -replace '^\s*DATABASE_URL\s*=\s*', '').Trim().Trim('"').Trim("'")
if ($DbUrl -notmatch '^mysql://([^:@]+)(?::([^@]*))?@([^:/]+):(\d+)/([^?]+)') {
  throw "Format DATABASE_URL tidak dikenali: harus mysql://user[:pass]@host:port/dbname"
}

$DbUser = $Matches[1]
$DbPass = $Matches[2]
$DbHost = $Matches[3]
$DbPort = $Matches[4]
$DbName = $Matches[5]

if (-not (Test-Path $BackupsDir)) {
  New-Item -ItemType Directory -Path $BackupsDir | Out-Null
}

$MysqldumpCmd = Get-Command mysqldump -ErrorAction SilentlyContinue
$MysqldumpPath = if ($MysqldumpCmd) {
  $MysqldumpCmd.Source
} elseif (Test-Path "C:\xampp\mysql\bin\mysqldump.exe") {
  "C:\xampp\mysql\bin\mysqldump.exe"
} else {
  $null
}

$Stamp = Get-Date -Format "yyyyMMdd_HHmmss"

if ($MysqldumpPath) {
  $OutSql = Join-Path $BackupsDir "${DbName}_${Stamp}.sql"
  $Args = @("-h", $DbHost, "-P", $DbPort, "-u", $DbUser, "--single-transaction", "--routines", "--triggers", $DbName)
  if ($DbPass) {
    $env:MYSQL_PWD = $DbPass
  }
  try {
    & $MysqldumpPath @Args | Out-File -FilePath $OutSql -Encoding utf8
    if ($LASTEXITCODE -ne 0) {
      throw "mysqldump gagal dengan kode keluar $LASTEXITCODE"
    }
    Write-Host "Backup SQL berhasil dibuat: $OutSql"
  } finally {
    Remove-Item Env:MYSQL_PWD -ErrorAction SilentlyContinue
  }
} else {
  Write-Warning "mysqldump tidak ditemukan; beralih ke backup JSON Prisma (npm run db:backup)."
  Push-Location $RepoRoot
  try {
    & npm run db:backup
    if ($LASTEXITCODE -ne 0) {
      throw "npm run db:backup gagal dengan kode keluar $LASTEXITCODE"
    }
  } finally {
    Pop-Location
  }
}

# Bersihkan arsip backup lama
$Cutoff = (Get-Date).AddDays(-$RetentionDays)
Get-ChildItem -Path $BackupsDir -File | Where-Object {
  ($_.Extension -in ".sql", ".json") -and ($_.LastWriteTime -lt $Cutoff)
} | ForEach-Object {
  Remove-Item $_.FullName -Force
  Write-Host "Menghapus backup lama: $($_.Name)"
}
