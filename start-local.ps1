<#
.SYNOPSIS
    One-click silent background startup script for RoyTable (Local Docker or Cloud DB like Neon + Cloudflare R2).
.DESCRIPTION
    - Checks Node.js 20+, pnpm 9+, and Docker Desktop prerequisites.
    - Detects port conflicts cleanly (returns ALREADY_RUNNING if RoyTable is already up).
    - Starts Docker Desktop minimized & hides its dashboard window so it stays strictly in the System Tray.
    - Launches API and Web silently with CreateNoWindow (zero black Node.js console windows) and logs to data/logs/.
.EXAMPLE
    .\start-local.ps1
    .\start-local.ps1 -Prod
    .\start-local.ps1 -CloudData -Prod
    .\start-local.ps1 -LocalDocker -WebPort 3001 -ApiPort 8081
#>

param(
    [switch]$Prod,
    [switch]$LocalDocker,
    [switch]$CloudData,
    [switch]$SkipDocker,
    [switch]$SkipInstall,
    [switch]$MigrateOnly,
    [string]$AuthMode = "",
    [int]$WebPort = 0,
    [int]$ApiPort = 0
)

$ErrorActionPreference = "Stop"
$ProjectRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $ProjectRoot

Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host "  RoyTable - Self-Hosted Workspace & ERP Launcher (v1.0)  " -ForegroundColor Cyan
Write-Host "==========================================================" -ForegroundColor Cyan

# Helper: Generate URL-safe random hex secret
function New-RandomHex([int]$Bytes = 32) {
    $buf = New-Object byte[] $Bytes
    $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
    $rng.GetBytes($buf)
    return ($buf | ForEach-Object { $_.ToString("x2") }) -join ""
}

# Helper: Hide visible Docker Desktop dashboard window while keeping Docker daemon & tray icon alive
function Hide-DockerDesktopWindow {
    try {
        if (-not ("RoyTableWin32" -as [type])) {
            Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public static class RoyTableWin32 {
    [DllImport("user32.dll")]
    public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);
    [DllImport("user32.dll")]
    public static extern bool PostMessage(IntPtr hWnd, uint Msg, IntPtr wParam, IntPtr lParam);
}
"@ -ErrorAction SilentlyContinue
        }
        $procs = Get-Process -Name "Docker Desktop" -ErrorAction SilentlyContinue
        foreach ($p in $procs) {
            if ($p.MainWindowHandle -ne [IntPtr]::Zero) {
                # WM_CLOSE (0x0010) closes the dashboard window to System Tray without stopping the engine
                [RoyTableWin32]::PostMessage($p.MainWindowHandle, 0x0010, [IntPtr]::Zero, [IntPtr]::Zero) | Out-Null
                [RoyTableWin32]::ShowWindow($p.MainWindowHandle, 0) | Out-Null
            }
        }
    } catch {
        # Best-effort only
    }
}

# Helper: Test if a local TCP port is listening
function Test-PortListening([int]$Port) {
    $conns = @(Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue)
    return ($conns.Count -gt 0)
}

# Helper: Start a hidden background process with stdout/stderr redirected to a log file
function Start-HiddenProcess {
    param(
        [string]$FilePath,
        [string]$Arguments,
        [string]$WorkingDirectory,
        [string]$LogPath
    )
    $psi = New-Object System.Diagnostics.ProcessStartInfo
    $psi.FileName = $FilePath
    $psi.Arguments = $Arguments
    $psi.WorkingDirectory = $WorkingDirectory
    $psi.UseShellExecute = $false
    $psi.CreateNoWindow = $true
    $psi.WindowStyle = [System.Diagnostics.ProcessWindowStyle]::Hidden
    $psi.RedirectStandardOutput = $true
    $psi.RedirectStandardError = $true

    $proc = New-Object System.Diagnostics.Process
    $proc.StartInfo = $psi

    $logDir = Split-Path -Parent $LogPath
    if (-not (Test-Path $logDir)) { New-Item -ItemType Directory -Path $logDir -Force | Out-Null }
    Set-Content -Path $LogPath -Value ("--- Started at " + (Get-Date -Format "yyyy-MM-dd HH:mm:ss") + " ---") -Encoding UTF8

    $outAction = {
        param($sender, $e)
        if ($e.Data) {
            try { [System.IO.File]::AppendAllText($Event.MessageData, $e.Data + [Environment]::NewLine) } catch {}
        }
    }
    Register-ObjectEvent -InputObject $proc -EventName OutputDataReceived -Action $outAction -MessageData $LogPath | Out-Null
    Register-ObjectEvent -InputObject $proc -EventName ErrorDataReceived -Action $outAction -MessageData $LogPath | Out-Null

    $proc.Start() | Out-Null
    $proc.BeginOutputReadLine()
    $proc.BeginErrorReadLine()
    return $proc
}

# 0. Prerequisite pre-check (Node.js 20+, pnpm 9+, Docker)
$missingTools = New-Object System.Collections.Generic.List[string]

$nodeCmd = Get-Command node -ErrorAction SilentlyContinue
if (-not $nodeCmd) {
    $missingTools.Add("Node.js 20+ LTS (https://nodejs.org/)")
} else {
    $nodeVerRaw = (& node -v 2>$null)
    if ($nodeVerRaw -match '^v(\d+)\.') {
        if ([int]$matches[1] -lt 20) {
            $missingTools.Add("Node.js 20+ LTS (found $nodeVerRaw - https://nodejs.org/)")
        }
    }
}

$pnpmCmd = Get-Command pnpm -ErrorAction SilentlyContinue
if (-not $pnpmCmd) {
    $missingTools.Add("pnpm 9+ (https://pnpm.io/installation)")
} else {
    $pnpmVerRaw = (& pnpm -v 2>$null)
    if ($pnpmVerRaw -match '^(\d+)\.') {
        if ([int]$matches[1] -lt 9) {
            $missingTools.Add("pnpm 9+ (found $pnpmVerRaw - https://pnpm.io/installation)")
        }
    }
}

if (-not $SkipDocker) {
    $dockerCmd = Get-Command docker -ErrorAction SilentlyContinue
    if (-not $dockerCmd) {
        $missingTools.Add("Docker Desktop (https://www.docker.com/products/docker-desktop/)")
    }
}

if ($missingTools.Count -gt 0) {
    Write-Host "[ERROR] Missing required prerequisites:" -ForegroundColor Red
    foreach ($m in $missingTools) {
        Write-Host "  - $m" -ForegroundColor Yellow
    }
    Write-Host "Tip: Run '.\launcher\first-time-setup.ps1' or click 'Cai dat lan dau' in RoyTable.exe." -ForegroundColor Cyan
    exit 1
}

# 1. Ensure .env exists, load values, and auto-generate missing secrets
if (-not (Test-Path ".env")) {
    if (Test-Path ".env.example") {
        Write-Host "[1/5] Creating .env from .env.example..." -ForegroundColor Yellow
        Copy-Item ".env.example" ".env"
    } else {
        Write-Host "[1/5] Creating fresh .env..." -ForegroundColor Yellow
        New-Item -ItemType File -Path ".env" -Force | Out-Null
    }
} else {
    Write-Host "[1/5] Loading .env configuration..." -ForegroundColor Green
}

$envLines = [System.Collections.Generic.List[string]](Get-Content ".env")
$envMap = @{}
foreach ($line in $envLines) {
    if ($line -match '^\s*([^#][^=]+)=(.*)$') {
        $k = $matches[1].Trim()
        $v = $matches[2].Trim()
        $envMap[$k] = $v
        [Environment]::SetEnvironmentVariable($k, $v, "Process")
    }
}

$updatedEnv = $false
if (-not $envMap.ContainsKey("AUTH_MODE") -or -not $envMap["AUTH_MODE"]) {
    $envLines.Add("AUTH_MODE=local")
    [Environment]::SetEnvironmentVariable("AUTH_MODE", "local", "Process")
    $envMap["AUTH_MODE"] = "local"
    $updatedEnv = $true
}
if (-not $envMap["JWT_SECRET"] -or $envMap["JWT_SECRET"] -eq "") {
    $jwt = New-RandomHex 32
    $envLines.Add("JWT_SECRET=$jwt")
    [Environment]::SetEnvironmentVariable("JWT_SECRET", $jwt, "Process")
    $envMap["JWT_SECRET"] = $jwt
    $updatedEnv = $true
    Write-Host "      [AUTO] Generated secure JWT_SECRET" -ForegroundColor Gray
}
if (-not $envMap["NC_ENCRYPTION_KEY"] -or $envMap["NC_ENCRYPTION_KEY"] -eq "") {
    $enc = New-RandomHex 32
    $envLines.Add("NC_ENCRYPTION_KEY=$enc")
    [Environment]::SetEnvironmentVariable("NC_ENCRYPTION_KEY", $enc, "Process")
    $envMap["NC_ENCRYPTION_KEY"] = $enc
    $updatedEnv = $true
    Write-Host "      [AUTO] Generated secure NC_ENCRYPTION_KEY" -ForegroundColor Gray
}
if ($updatedEnv) {
    Set-Content -Path ".env" -Value $envLines -Encoding UTF8
}

# Resolve effective AuthMode and ports (CLI override -> .env -> defaults)
$EffectiveAuthMode = if ($AuthMode -and ($AuthMode.ToLower() -in @("local", "team"))) {
    $AuthMode.ToLower()
} elseif ($env:AUTH_MODE -and ($env:AUTH_MODE.ToLower() -in @("local", "team"))) {
    $env:AUTH_MODE.ToLower()
} else {
    "local"
}
[Environment]::SetEnvironmentVariable("AUTH_MODE", $EffectiveAuthMode, "Process")

$EffectiveApiPort = if ($ApiPort -gt 0) { $ApiPort } elseif ($env:API_PORT) { [int]$env:API_PORT } else { 8080 }
$EffectiveWebPort = if ($WebPort -gt 0) { $WebPort } elseif ($env:WEB_PORT) { [int]$env:WEB_PORT } else { 3000 }
[Environment]::SetEnvironmentVariable("API_PORT", "$EffectiveApiPort", "Process")
[Environment]::SetEnvironmentVariable("WEB_PORT", "$EffectiveWebPort", "Process")
[Environment]::SetEnvironmentVariable("PORT", "$EffectiveWebPort", "Process")
[Environment]::SetEnvironmentVariable("NITRO_PORT", "$EffectiveWebPort", "Process")
[Environment]::SetEnvironmentVariable("NUXT_PUBLIC_API_BASE", "http://localhost:$EffectiveApiPort", "Process")
if (-not $env:CORS_ORIGIN) {
    [Environment]::SetEnvironmentVariable("CORS_ORIGIN", "http://localhost:$EffectiveWebPort,http://localhost:$EffectiveApiPort", "Process")
}

# Port conflict check BEFORE launching API/Web (avoids EADDRINUSE crashes)
if (-not $MigrateOnly) {
    $apiBusy = Test-PortListening $EffectiveApiPort
    $webBusy = Test-PortListening $EffectiveWebPort
    if ($apiBusy -or $webBusy) {
        $isRoyTableApi = $false
        $isRoyTableWeb = $false
        if ($apiBusy) {
            try {
                $health = Invoke-RestMethod -Uri "http://localhost:$EffectiveApiPort/api/v1/health" -TimeoutSec 3
                if ($health -and $health.service -eq "roytable-api") {
                    $isRoyTableApi = $true
                }
            } catch {}
        }
        if ($webBusy) {
            try {
                $webResp = Invoke-WebRequest -Uri "http://localhost:$EffectiveWebPort" -UseBasicParsing -TimeoutSec 3
                if ($webResp.StatusCode -eq 200) {
                    $isRoyTableWeb = $true
                }
            } catch {}
        }

        if ($isRoyTableApi -and $isRoyTableWeb) {
            Write-Host "ALREADY_RUNNING: RoyTable is already running at http://localhost:$EffectiveWebPort (API :$EffectiveApiPort)" -ForegroundColor Green
            exit 0
        }

        if ($apiBusy -and -not $isRoyTableApi) {
            Write-Host "[ERROR] Port $EffectiveApiPort is already used by another application. Open Advanced Settings in RoyTable.exe to pick a different API Port." -ForegroundColor Red
            exit 1
        }
        if ($webBusy -and -not $isRoyTableWeb) {
            Write-Host "[ERROR] Port $EffectiveWebPort is already used by another application. Open Advanced Settings in RoyTable.exe to pick a different Web Port." -ForegroundColor Red
            exit 1
        }
        if ($apiBusy -or $webBusy) {
            Write-Host "[ERROR] One of RoyTable's ports ($EffectiveWebPort / $EffectiveApiPort) is already occupied. Stop the existing process or change the port in Advanced Settings." -ForegroundColor Red
            exit 1
        }
    }
}

# Determine storage mode: Auto / CloudData / LocalDocker
$HasExternalDb = [bool]($env:DATABASE_URL -and $env:DATABASE_URL.Trim() -ne "" -and $env:DATABASE_URL -notmatch '@(localhost|127\.0\.0\.1)(:|/)')
$UseCloudData = if ($CloudData) { $true } elseif ($LocalDocker) { $false } else { $HasExternalDb }

Write-Host "      Auth Mode: $EffectiveAuthMode" -ForegroundColor Cyan
if ($UseCloudData) {
    Write-Host "      Storage:   CLOUD DATA (external DATABASE_URL + optional S3/R2; local Redis only)" -ForegroundColor Cyan
} else {
    Write-Host "      Storage:   LOCAL DOCKER (PostgreSQL 16 + Redis 7 + MinIO)" -ForegroundColor Cyan
}

# 2. Ensure local persistent directories exist
foreach ($dir in @("data\pgdata", "data\redis", "data\minio", "data\snapshots", "data\backups", "data\logs")) {
    if (-not (Test-Path $dir)) {
        New-Item -ItemType Directory -Path $dir -Force | Out-Null
    }
}

# 3. Start Docker Compose infra silently (System Tray only) & wait for healthchecks
if (-not $SkipDocker) {
    $prevEap = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    docker info 2>&1 | Out-Null
    if ($LASTEXITCODE -ne 0) {
        Write-Host "[2/5] Starting Docker Desktop silently in System Tray..." -ForegroundColor Gray
        $dockerExe = @(
            "$env:ProgramFiles\Docker\Docker\Docker Desktop.exe",
            "$env:LOCALAPPDATA\Docker\Docker Desktop.exe"
        ) | Where-Object { Test-Path $_ } | Select-Object -First 1

        if ($dockerExe) {
            Start-Process -FilePath $dockerExe -WindowStyle Minimized -ErrorAction SilentlyContinue | Out-Null
        } else {
            docker desktop start 2>&1 | Out-Null
        }

        for ($w = 1; $w -le 45; $w++) {
            Hide-DockerDesktopWindow
            docker info 2>&1 | Out-Null
            if ($LASTEXITCODE -eq 0) { break }
            Start-Sleep -Seconds 2
        }
        Hide-DockerDesktopWindow
    }
    $ErrorActionPreference = $prevEap

    $prevEapCompose = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    if ($UseCloudData) {
        Write-Host "[2/5] Starting local Redis container only..." -ForegroundColor Yellow
        docker compose up -d redis
        $containers = @("roytable-redis")
    } else {
        Write-Host "[2/5] Starting Docker infrastructure (PostgreSQL 16, Redis 7, MinIO)..." -ForegroundColor Yellow
        docker compose up -d
        $containers = @("roytable-postgres", "roytable-redis", "roytable-minio")
    }
    $composeExit = $LASTEXITCODE
    $ErrorActionPreference = $prevEapCompose

    if ($composeExit -ne 0) {
        Write-Warning "docker compose up failed. Ensure Docker Desktop is running or pass -SkipDocker."
        exit 1
    }

    foreach ($c in $containers) {
        $ready = $false
        for ($i = 1; $i -le 30; $i++) {
            $status = docker inspect --format "{{.State.Health.Status}}" $c 2>$null
            if ($status -eq "healthy") {
                $ready = $true
                break
            }
            Start-Sleep -Seconds 1
        }
        if ($ready) {
            Write-Host "      [OK] $c is healthy" -ForegroundColor Green
        } else {
            Write-Warning "      [WARN] $c did not report healthy within 30s"
        }
    }
    Hide-DockerDesktopWindow
} else {
    Write-Host "[2/5] Skipping Docker Compose (-SkipDocker)" -ForegroundColor Gray
}

# 4. Install dependencies if missing
if (-not $SkipInstall -and -not (Test-Path "node_modules")) {
    Write-Host "[3/5] Installing workspace dependencies (pnpm install)..." -ForegroundColor Yellow
    pnpm install
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
} else {
    Write-Host "[3/5] Workspace dependencies ready" -ForegroundColor Green
}

# 5. Build packages & run database migrations
Write-Host "[4/5] Building workspace packages & applying _nc_meta migrations..." -ForegroundColor Yellow
if ($Prod) {
    if (-not (Test-Path "apps\api\dist\main.js") -or -not (Test-Path "apps\web\.output\server\index.mjs")) {
        pnpm build
        if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    } else {
        Write-Host "      Using existing production build (apps/api/dist & apps/web/.output)" -ForegroundColor Gray
    }
} else {
    pnpm --filter "@nc/shared" --filter "@nc/formula-engine" --filter "@nc/script-runtime" --filter "@nc/sdk" build
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}

pnpm --filter "@nc/api" migrate:latest
if ($LASTEXITCODE -ne 0) {
    Write-Warning "Migration step exited with code $LASTEXITCODE."
    exit $LASTEXITCODE
}

if ($MigrateOnly) {
    Write-Host "Migrations complete (-MigrateOnly)." -ForegroundColor Green
    exit 0
}

# 6. Start NestJS API & Nuxt 3 Web silently (CreateNoWindow, zero black console windows)
$apiLog = Join-Path $ProjectRoot "data\logs\api.log"
$webLog = Join-Path $ProjectRoot "data\logs\web.log"

Write-Host "[5/5] Launching RoyTable silently in background..." -ForegroundColor Cyan
Write-Host "      Web UI:        http://localhost:$EffectiveWebPort" -ForegroundColor White
Write-Host "      API Server:    http://localhost:$EffectiveApiPort/api/v1/health" -ForegroundColor White
Write-Host "      Swagger Docs:  http://localhost:$EffectiveApiPort/swagger" -ForegroundColor Gray
Write-Host "      MCP Endpoint:  http://localhost:$EffectiveApiPort/mcp" -ForegroundColor Gray
Write-Host "      Logs:          data\logs\api.log & data\logs\web.log" -ForegroundColor Gray

$nodePath = (Get-Command node).Source
$pnpmPath = (Get-Command pnpm).Source

$apiProc = $null
$webProc = $null

try {
    if ($Prod) {
        Write-Host "      Run Mode: PRODUCTION (silent background)" -ForegroundColor Green
        $apiProc = Start-HiddenProcess -FilePath $nodePath -Arguments "apps/api/dist/main.js" -WorkingDirectory $ProjectRoot -LogPath $apiLog
        $webProc = Start-HiddenProcess -FilePath $nodePath -Arguments "apps/web/.output/server/index.mjs" -WorkingDirectory $ProjectRoot -LogPath $webLog
    } else {
        Write-Host "      Run Mode: DEVELOPMENT (silent background)" -ForegroundColor Green
        $apiProc = Start-HiddenProcess -FilePath $pnpmPath -Arguments "--filter @nc/api dev" -WorkingDirectory $ProjectRoot -LogPath $apiLog
        $webProc = Start-HiddenProcess -FilePath $pnpmPath -Arguments "--filter @nc/web dev" -WorkingDirectory $ProjectRoot -LogPath $webLog
    }

    # Wait for healthcheck readiness so callers know when RoyTable is live
    $up = $false
    for ($i = 1; $i -le 60; $i++) {
        if (($apiProc -and $apiProc.HasExited) -or ($webProc -and $webProc.HasExited)) {
            break
        }
        try {
            $h = Invoke-RestMethod -Uri "http://localhost:$EffectiveApiPort/api/v1/health" -TimeoutSec 2
            $w = Invoke-WebRequest -Uri "http://localhost:$EffectiveWebPort" -UseBasicParsing -TimeoutSec 2
            if ($h -and $w.StatusCode -eq 200) {
                $up = $true
                break
            }
        } catch {}
        Start-Sleep -Seconds 1
    }

    if ($up) {
        Write-Host "[READY] RoyTable is running at http://localhost:$EffectiveWebPort" -ForegroundColor Green
    } else {
        Write-Warning "RoyTable did not pass readiness check within 60s. Check data\logs\api.log and data\logs\web.log."
    }

    # Keep launcher parent alive while child processes run so Stop/Ctrl+C tears both down cleanly
    while ($true) {
        if ($apiProc -and $apiProc.HasExited) {
            Write-Warning "API process exited with code $($apiProc.ExitCode). See data\logs\api.log."
            break
        }
        if ($webProc -and $webProc.HasExited) {
            Write-Warning "Web process exited with code $($webProc.ExitCode). See data\logs\web.log."
            break
        }
        Start-Sleep -Seconds 2
    }
} finally {
    foreach ($p in @($webProc, $apiProc)) {
        if ($p -and -not $p.HasExited) {
            try {
                Start-Process -FilePath "taskkill.exe" -ArgumentList "/PID $($p.Id) /T /F" -WindowStyle Hidden -Wait -ErrorAction SilentlyContinue
            } catch {}
        }
    }
}
