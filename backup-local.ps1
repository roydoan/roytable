<#
.SYNOPSIS
    Automated daily backup & restore utility for RoyTable (PostgreSQL 16 + MinIO).
.DESCRIPTION
    Creates a timestamped ZIP archive containing:
      - Full PostgreSQL SQL dump (pg_dump --clean --if-exists --no-owner)
      - MinIO attachment bucket files (./data/minio)
      - manifest.json with SHA-256 verification checksum
    Automatically cleans up backups older than -RetentionDays (default 14 days).
    Also supports -RestoreArchive <zip> (or -VerifyRestoreOnly for non-destructive smoke verification)
    and -RegisterDailyTask to schedule a daily 02:00 AM Windows Scheduled Task.
.EXAMPLE
    .\backup-local.ps1
    .\backup-local.ps1 -RetentionDays 30
    .\backup-local.ps1 -RestoreArchive .\data\backups\roytable-backup-20261221-020000.zip -VerifyRestoreOnly
    .\backup-local.ps1 -RegisterDailyTask
#>

param(
    [string]$BackupRoot = "",
    [int]$RetentionDays = 14,
    [string]$RestoreArchive = "",
    [switch]$VerifyRestoreOnly,
    [switch]$RegisterDailyTask
)

$ErrorActionPreference = "Stop"
$ProjectRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $ProjectRoot

if (-not $BackupRoot) {
    $BackupRoot = Join-Path $ProjectRoot "data\backups"
}

# Load .env
if (Test-Path ".env") {
    Get-Content ".env" | ForEach-Object {
        if ($_ -match '^\s*([^#][^=]+)=(.*)$') {
            [Environment]::SetEnvironmentVariable($matches[1].Trim(), $matches[2].Trim(), "Process")
        }
    }
}

$PgUser = if ($env:POSTGRES_USER) { $env:POSTGRES_USER } else { "roytable" }
$PgDb   = if ($env:POSTGRES_DB)   { $env:POSTGRES_DB }   else { "roytable" }

# Optional: Register daily Windows Scheduled Task at 02:00 AM
if ($RegisterDailyTask) {
    $taskName = "RoyTable-Daily-Backup"
    $scriptPath = Join-Path $ProjectRoot "backup-local.ps1"
    $action = New-ScheduledTaskAction -Execute "powershell.exe" -Argument "-NoProfile -ExecutionPolicy Bypass -File `"$scriptPath`""
    $trigger = New-ScheduledTaskTrigger -Daily -At 2:00AM
    Register-ScheduledTask -TaskName $taskName -Action $action -Trigger $trigger -Description "Daily PostgreSQL + S3/MinIO backup for RoyTable" -Force | Out-Null
    Write-Host "[OK] Registered daily backup task '$taskName' at 02:00 AM." -ForegroundColor Green
    exit 0
}

# RESTORE / VERIFY-RESTORE MODE
if ($RestoreArchive) {
    if (-not (Test-Path $RestoreArchive)) {
        throw "Backup archive not found: $RestoreArchive"
    }
    $tmpDir = Join-Path $env:TEMP ("roytable-restore-" + (Get-Date -Format "yyyyMMddHHmmss"))
    New-Item -ItemType Directory -Path $tmpDir -Force | Out-Null
    try {
        Write-Host "[Restore] Extracting $RestoreArchive..." -ForegroundColor Cyan
        Expand-Archive -Path $RestoreArchive -DestinationPath $tmpDir -Force

        $manifestPath = Join-Path $tmpDir "manifest.json"
        $sqlPath = Join-Path $tmpDir "roytable.sql"
        if (-not (Test-Path $manifestPath) -or -not (Test-Path $sqlPath)) {
            throw "Invalid backup archive: missing manifest.json or roytable.sql"
        }

        $manifest = Get-Content $manifestPath -Raw | ConvertFrom-Json
        $actualHash = (Get-FileHash -Path $sqlPath -Algorithm SHA256).Hash
        if ($actualHash -ne $manifest.sqlSha256) {
            throw "SHA-256 mismatch! Expected $($manifest.sqlSha256), got $actualHash"
        }
        Write-Host "[OK] Archive checksum verified (SHA-256: $actualHash)" -ForegroundColor Green

        if ($VerifyRestoreOnly) {
            # Non-destructive restore smoke test into a temporary scratch PostgreSQL database!
            $scratchDb = "roytable_restore_verify"
            Write-Host "[Verify] Restoring SQL dump into scratch DB '$scratchDb'..." -ForegroundColor Yellow
            $prevPref = $ErrorActionPreference
            $ErrorActionPreference = "Continue"
            docker exec roytable-postgres psql -U $PgUser -d postgres -v ON_ERROR_STOP=1 -c "DROP DATABASE IF EXISTS $scratchDb;" 2>$null | Out-Null
            docker exec roytable-postgres psql -U $PgUser -d postgres -v ON_ERROR_STOP=1 -c "CREATE DATABASE $scratchDb;" 2>$null | Out-Null
            if ($LASTEXITCODE -ne 0) { throw "Failed to create scratch DB $scratchDb" }
            Get-Content $sqlPath -Raw | docker exec -i roytable-postgres psql -U $PgUser -d $scratchDb -q 2>$null | Out-Null
            $tableCnt = (docker exec roytable-postgres psql -U $PgUser -d $scratchDb -t -A -c "SELECT count(*) FROM information_schema.tables WHERE table_schema = '_nc_meta';" 2>$null).Trim()
            docker exec roytable-postgres psql -U $PgUser -d postgres -c "DROP DATABASE IF EXISTS $scratchDb;" 2>$null | Out-Null
            $ErrorActionPreference = $prevPref
            if ([int]$tableCnt -lt 30) { throw "Expected >=30 _nc_meta tables in restored scratch DB, got $tableCnt" }
            Write-Host "[OK] Restore smoke test PASSED! Restored $tableCnt _nc_meta tables into scratch DB and cleaned up." -ForegroundColor Green
            exit 0
        }

        Write-Host "[Restore] Restoring PostgreSQL database '$PgDb'..." -ForegroundColor Yellow
        Get-Content $sqlPath -Raw | docker exec -i roytable-postgres psql -U $PgUser -d $PgDb | Out-Null

        $minioBackupDir = Join-Path $tmpDir "minio"
        if (Test-Path $minioBackupDir) {
            Write-Host "[Restore] Restoring MinIO attachments into ./data/minio..." -ForegroundColor Yellow
            $targetMinio = Join-Path $ProjectRoot "data\minio"
            New-Item -ItemType Directory -Path $targetMinio -Force | Out-Null
            Copy-Item -Path (Join-Path $minioBackupDir "*") -Destination $targetMinio -Recurse -Force -ErrorAction SilentlyContinue
        }
        Write-Host "[OK] Full restore completed from $RestoreArchive." -ForegroundColor Green
        exit 0
    } finally {
        Remove-Item -Path $tmpDir -Recurse -Force -ErrorAction SilentlyContinue
    }
}

# BACKUP MODE
New-Item -ItemType Directory -Path $BackupRoot -Force | Out-Null
$stamp = Get-Date -Format "yyyyMMdd-HHmmss"
$stageDir = Join-Path $env:TEMP "roytable-backup-$stamp"
$archivePath = Join-Path $BackupRoot "roytable-backup-$stamp.zip"

New-Item -ItemType Directory -Path $stageDir -Force | Out-Null
try {
    Write-Host "=== RoyTable Backup ($stamp) ===" -ForegroundColor Cyan

    # 1. PostgreSQL pg_dump
    $sqlFile = Join-Path $stageDir "roytable.sql"
    Write-Host "[1/4] Dumping PostgreSQL database '$PgDb'..." -ForegroundColor Yellow
    docker exec roytable-postgres pg_dump -U $PgUser -d $PgDb --clean --if-exists --no-owner > $sqlFile
    if ($LASTEXITCODE -ne 0 -or -not (Test-Path $sqlFile) -or (Get-Item $sqlFile).Length -lt 100) {
        throw "pg_dump failed or produced an empty SQL file."
    }
    $sqlBytes = (Get-Item $sqlFile).Length
    $sqlSha256 = (Get-FileHash -Path $sqlFile -Algorithm SHA256).Hash
    Write-Host "      [OK] SQL dump: $sqlBytes bytes (SHA-256: $($sqlSha256.Substring(0,16))...)" -ForegroundColor Green

    # 2. MinIO object storage copy
    Write-Host "[2/4] Backing up MinIO attachments (./data/minio)..." -ForegroundColor Yellow
    $minioStage = Join-Path $stageDir "minio"
    New-Item -ItemType Directory -Path $minioStage -Force | Out-Null
    $minioSrc = Join-Path $ProjectRoot "data\minio"
    $minioFileCount = 0
    if (Test-Path $minioSrc) {
        Get-ChildItem -Path $minioSrc -Force -ErrorAction SilentlyContinue | ForEach-Object {
            if ($_.Name -ne ".minio.sys") {
                Copy-Item -Path $_.FullName -Destination $minioStage -Recurse -Force -ErrorAction SilentlyContinue
            }
        }
        $minioFileCount = (Get-ChildItem -Path $minioStage -Recurse -File -ErrorAction SilentlyContinue | Measure-Object).Count
    }
    Write-Host "      [OK] Backed up $minioFileCount MinIO attachment file(s)" -ForegroundColor Green

    # 3. Write manifest.json & compress archive
    Write-Host "[3/4] Writing manifest & creating $archivePath..." -ForegroundColor Yellow
    $manifest = [ordered]@{
        createdAt      = (Get-Date).ToUniversalTime().ToString("o")
        database       = $PgDb
        sqlBytes       = $sqlBytes
        sqlSha256      = $sqlSha256
        minioFileCount = $minioFileCount
    }
    $manifest | ConvertTo-Json -Depth 4 | Set-Content -Path (Join-Path $stageDir "manifest.json") -Encoding UTF8

    Compress-Archive -Path (Join-Path $stageDir "*") -DestinationPath $archivePath -Force
    $zipSize = (Get-Item $archivePath).Length
    Write-Host "      [OK] Archive created: $archivePath ($zipSize bytes)" -ForegroundColor Green

    # 4. Retention cleanup
    Write-Host "[4/4] Cleaning up backups older than $RetentionDays day(s)..." -ForegroundColor Yellow
    $cutoff = (Get-Date).AddDays(-$RetentionDays)
    $pruned = 0
    Get-ChildItem -Path $BackupRoot -Filter "roytable-backup-*.zip" | Where-Object { $_.LastWriteTime -lt $cutoff } | ForEach-Object {
        Remove-Item $_.FullName -Force
        $pruned++
    }
    Write-Host "      [OK] Retention cleanup complete ($pruned expired archive(s) removed)" -ForegroundColor Green
    Write-Host "BACKUP_ARCHIVE=$archivePath"
} finally {
    Remove-Item -Path $stageDir -Recurse -Force -ErrorAction SilentlyContinue
}
