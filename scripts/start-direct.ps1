<#
.SYNOPSIS
    Silent Zero-Docker direct startup for RoyTable (no Docker, no Launcher GUI, no black console window).
    Automatically starts Native Windows PostgreSQL 16 (service or portable data\postgres16) if not running.
.EXAMPLE
    .\scripts\start-direct.ps1
    .\scripts\start-direct.ps1 -NoBrowser
    .\scripts\start-direct.ps1 -Restart
#>
param(
    [switch]$NoBrowser,
    [switch]$Restart
)

$ErrorActionPreference = "SilentlyContinue"
$ProjectRoot = Split-Path -Parent $PSScriptRoot
Set-Location $ProjectRoot

# Load .env variables into current process environment
$envFile = Join-Path $ProjectRoot ".env"
if (Test-Path $envFile) {
    Get-Content $envFile | ForEach-Object {
        $line = $_.Trim()
        if ($line -and -not $line.StartsWith("#") -and $line.Contains("=")) {
            $idx = $line.IndexOf("=")
            $k = $line.Substring(0, $idx).Trim()
            $v = $line.Substring($idx + 1).Trim()
            if ($k) { [System.Environment]::SetEnvironmentVariable($k, $v, "Process") }
        }
    }
}

$ApiPort = if ($env:API_PORT) { [int]$env:API_PORT } else { 8080 }
$WebPort = if ($env:WEB_PORT) { [int]$env:WEB_PORT } else { 3000 }
$PgPort = if ($env:POSTGRES_PORT) { [int]$env:POSTGRES_PORT } else { 5432 }
$LogDir = Join-Path $ProjectRoot "data\logs"
if (-not (Test-Path $LogDir)) { New-Item -ItemType Directory -Path $LogDir -Force | Out-Null }

# Automatic Log Rotation on Startup:
# - Delete stale/rotated .log files older than 14 days
# - Truncate any .log file larger than 10 MB down to its last 1,500 lines
$logCutoff = (Get-Date).AddDays(-14)
$maxLogBytes = 10MB
Get-ChildItem -Path $LogDir -Filter "*.log" -File -ErrorAction SilentlyContinue | ForEach-Object {
    try {
        if ($_.LastWriteTime -lt $logCutoff) {
            Remove-Item -LiteralPath $_.FullName -Force -ErrorAction Stop
        } elseif ($_.Length -gt $maxLogBytes) {
            $tailLines = Get-Content -LiteralPath $_.FullName -Tail 1500 -ErrorAction Stop
            Set-Content -LiteralPath $_.FullName -Value $tailLines -Encoding UTF8 -ErrorAction Stop
        }
    } catch {
        # Gracefully ignore locked log handles on Windows
    }
}

function Test-PortListening([int]$Port) {
    $c = @(Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue)
    return ($c.Count -gt 0)
}

function Stop-PortListener([int]$Port) {
    Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue | ForEach-Object {
        Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue
    }
}

# 1. Ensure Native Windows PostgreSQL 16 is running (ZERO Docker!)
$isLocalDb = $true
if ($env:DATABASE_URL -and ($env:DATABASE_URL -notmatch "127\.0\.0\.1|localhost")) {
    $isLocalDb = $false
}

if ($isLocalDb -and -not (Test-PortListening $PgPort)) {
    # Option A: Native Windows PostgreSQL Service
    $pgSvc = Get-Service -Name "postgresql*" -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($pgSvc -and $pgSvc.Status -ne "Running") {
        Start-Service -Name $pgSvc.Name -ErrorAction SilentlyContinue
    }

    # Option B: Portable Native Windows PostgreSQL 16 (data\postgres16 + data\pgdata_native)
    if (-not (Test-PortListening $PgPort)) {
        $pgCtl = Join-Path $ProjectRoot "data\postgres16\pgsql\bin\pg_ctl.exe"
        $pgDataNative = Join-Path $ProjectRoot "data\pgdata_native"
        $pgLog = Join-Path $LogDir "postgres-native.log"
        if ((Test-Path $pgCtl) -and (Test-Path (Join-Path $pgDataNative "PG_VERSION"))) {
            Start-Process -FilePath $pgCtl `
                -ArgumentList "start -D `"$pgDataNative`" -l `"$pgLog`" -w" `
                -WindowStyle Hidden | Out-Null
        }
    }

    # Wait up to 20s for local PG port
    for ($i = 0; $i -lt 20; $i++) {
        if (Test-PortListening $PgPort) { break }
        Start-Sleep -Seconds 1
    }
}

if ($Restart) {
    Stop-PortListener $ApiPort
    Stop-PortListener $WebPort
    Start-Sleep -Milliseconds 700
}

$nodeExe = (Get-Command node -ErrorAction SilentlyContinue).Source
if (-not $nodeExe) { $nodeExe = "node" }

# 2. Start API silently (Zero-Docker: Redis optional, Local Disk storage default)
if (-not (Test-PortListening $ApiPort)) {
    $apiEntry = Join-Path $ProjectRoot "apps\api\dist\main.js"
    $apiLog = Join-Path $LogDir "api-direct.log"
    $apiErrLog = Join-Path $LogDir "api-direct.err.log"
    Start-Process -FilePath $nodeExe `
        -ArgumentList "`"$apiEntry`"" `
        -WorkingDirectory (Join-Path $ProjectRoot "apps\api") `
        -WindowStyle Hidden `
        -RedirectStandardOutput $apiLog `
        -RedirectStandardError $apiErrLog | Out-Null
}

# 3. Start Web (Nuxt production server) silently
if (-not (Test-PortListening $WebPort)) {
    $webEntry = Join-Path $ProjectRoot "apps\web\.output\server\index.mjs"
    $webLog = Join-Path $LogDir "web-direct.log"
    $webErrLog = Join-Path $LogDir "web-direct.err.log"
    $env:PORT = "$WebPort"
    $env:NITRO_PORT = "$WebPort"
    Start-Process -FilePath $nodeExe `
        -ArgumentList "`"$webEntry`"" `
        -WorkingDirectory (Join-Path $ProjectRoot "apps\web") `
        -WindowStyle Hidden `
        -RedirectStandardOutput $webLog `
        -RedirectStandardError $webErrLog | Out-Null
}

# 4. Wait until BOTH API (/api/v1/health with DB connected) AND Web respond HTTP 200 (max 45s)
$healthUrl = "http://127.0.0.1:$ApiPort/api/v1/health"
$webUrl = "http://localhost:$WebPort"
$apiReady = $false
$webReady = $false
for ($i = 0; $i -lt 45; $i++) {
    if (-not $apiReady) {
        try {
            $hResp = Invoke-RestMethod -Uri $healthUrl -TimeoutSec 2 -ErrorAction Stop
            if ($hResp -and ($hResp.status -eq "ok" -or $hResp.database -eq "connected")) {
                $apiReady = $true
            }
        } catch {}
    }
    if (-not $webReady) {
        try {
            $wResp = Invoke-WebRequest -Uri $webUrl -UseBasicParsing -TimeoutSec 2 -ErrorAction Stop
            if ($wResp.StatusCode -eq 200) {
                $webReady = $true
            }
        } catch {}
    }
    if ($apiReady -and $webReady) { break }
    Start-Sleep -Seconds 1
}

if (-not $NoBrowser) {
    Start-Process $webUrl
}
