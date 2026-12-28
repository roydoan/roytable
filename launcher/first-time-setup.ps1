<#
.SYNOPSIS
    One-click First-Time Setup script for RoyTable on Windows.
.DESCRIPTION
    Checks and installs Node.js 20+ LTS, pnpm 9+, and Docker Desktop via winget/corepack,
    runs pnpm install if needed, and creates .env with auto-generated secrets.
#>

$ErrorActionPreference = "Continue"
$LauncherDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$ProjectRoot = Split-Path -Parent $LauncherDir
Set-Location $ProjectRoot

Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host "  RoyTable - First-Time Windows Setup                     " -ForegroundColor Cyan
Write-Host "==========================================================" -ForegroundColor Cyan

function Refresh-ProcessPath {
    $machinePath = [Environment]::GetEnvironmentVariable("Path", "Machine")
    $userPath = [Environment]::GetEnvironmentVariable("Path", "User")
    $extra = @(
        "$env:ProgramFiles\nodejs",
        "$env:APPDATA\npm",
        "$env:LOCALAPPDATA\pnpm",
        "$env:ProgramFiles\Docker\Docker\resources\bin"
    ) | Where-Object { Test-Path $_ }
    $combined = @($machinePath, $userPath) + $extra
    $env:Path = ($combined | Where-Object { $_ } | ForEach-Object { $_.TrimEnd(';') }) -join ';'
}

function New-RandomHex([int]$Bytes = 32) {
    $buf = New-Object byte[] $Bytes
    $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
    $rng.GetBytes($buf)
    return ($buf | ForEach-Object { $_.ToString("x2") }) -join ""
}

function Test-NodeOk {
    $cmd = Get-Command node -ErrorAction SilentlyContinue
    if (-not $cmd) { return @{ Ok = $false; Version = "Not installed" } }
    $v = (& node -v 2>$null)
    if ($v -match '^v(\d+)\.') {
        return @{ Ok = ([int]$matches[1] -ge 20); Version = $v.Trim() }
    }
    return @{ Ok = $false; Version = "$v" }
}

function Test-PnpmOk {
    $cmd = Get-Command pnpm -ErrorAction SilentlyContinue
    if (-not $cmd) { return @{ Ok = $false; Version = "Not installed" } }
    $v = (& pnpm -v 2>$null)
    if ($v -match '^(\d+)\.') {
        return @{ Ok = ([int]$matches[1] -ge 9); Version = $v.Trim() }
    }
    return @{ Ok = $false; Version = "$v" }
}

function Test-DockerOk {
    $cmd = Get-Command docker -ErrorAction SilentlyContinue
    $exe = @(
        "$env:ProgramFiles\Docker\Docker\Docker Desktop.exe",
        "$env:LOCALAPPDATA\Docker\Docker Desktop.exe"
    ) | Where-Object { Test-Path $_ } | Select-Object -First 1

    if ($cmd) {
        $v = (& docker --version 2>$null)
        return @{ Ok = $true; Version = ($v | Select-Object -First 1) }
    }
    if ($exe) {
        return @{ Ok = $true; Version = "Installed ($exe)" }
    }
    return @{ Ok = $false; Version = "Not installed" }
}

$hasWinget = [bool](Get-Command winget -ErrorAction SilentlyContinue)

# 1. Node.js 20+ LTS
Write-Host "[1/5] Checking Node.js 20+ LTS..." -ForegroundColor Yellow
$nodeState = Test-NodeOk
if ($nodeState.Ok) {
    Write-Host "      [OK] Node.js $($nodeState.Version)" -ForegroundColor Green
} else {
    Write-Host "      Node.js 20+ missing ($($nodeState.Version)). Attempting install via winget..." -ForegroundColor Yellow
    if ($hasWinget) {
        & winget install --id OpenJS.NodeJS.LTS -e --accept-package-agreements --accept-source-agreements --silent
        Refresh-ProcessPath
        $nodeState = Test-NodeOk
    } else {
        Write-Host "      [WARN] winget is not available on this Windows machine." -ForegroundColor Yellow
    }
}

# 2. pnpm 9+
Write-Host "[2/5] Checking pnpm 9+..." -ForegroundColor Yellow
$pnpmState = Test-PnpmOk
if ($pnpmState.Ok) {
    Write-Host "      [OK] pnpm $($pnpmState.Version)" -ForegroundColor Green
} elseif ($nodeState.Ok) {
    Write-Host "      pnpm 9+ missing ($($pnpmState.Version)). Enabling via corepack..." -ForegroundColor Yellow
    $corepack = Get-Command corepack -ErrorAction SilentlyContinue
    if ($corepack) {
        & corepack enable 2>&1 | Out-Null
        & corepack prepare pnpm@9.15.4 --activate 2>&1 | Out-Null
        Refresh-ProcessPath
        $pnpmState = Test-PnpmOk
    }
    if (-not $pnpmState.Ok) {
        Write-Host "      Fallback: installing pnpm@9.15.4 globally via npm..." -ForegroundColor Yellow
        & npm install -g pnpm@9.15.4
        Refresh-ProcessPath
        $pnpmState = Test-PnpmOk
    }
}

# 3. Docker Desktop
Write-Host "[3/5] Checking Docker Desktop..." -ForegroundColor Yellow
$dockerState = Test-DockerOk
if ($dockerState.Ok) {
    Write-Host "      [OK] Docker ($($dockerState.Version))" -ForegroundColor Green
} else {
    Write-Host "      Docker Desktop missing. Attempting install via winget..." -ForegroundColor Yellow
    if ($hasWinget) {
        & winget install --id Docker.DockerDesktop -e --accept-package-agreements --accept-source-agreements --silent
        Refresh-ProcessPath
        $dockerState = Test-DockerOk
    } else {
        Write-Host "      [WARN] winget is not available on this Windows machine." -ForegroundColor Yellow
    }
}

# 4. Install workspace dependencies if node_modules missing
Write-Host "[4/5] Checking workspace dependencies (node_modules)..." -ForegroundColor Yellow
$depsOk = Test-Path "node_modules"
if ($depsOk) {
    Write-Host "      [OK] node_modules already installed" -ForegroundColor Green
} elseif ($nodeState.Ok -and $pnpmState.Ok) {
    Write-Host "      Running pnpm install..." -ForegroundColor Yellow
    & pnpm install
    $depsOk = ($LASTEXITCODE -eq 0 -and (Test-Path "node_modules"))
} else {
    Write-Host "      [SKIP] Install Node.js 20+ and pnpm 9+ first to run pnpm install." -ForegroundColor Yellow
}

# 5. Ensure .env exists with auto-generated secrets
Write-Host "[5/5] Checking .env configuration..." -ForegroundColor Yellow
if (-not (Test-Path ".env")) {
    if (Test-Path ".env.example") {
        Copy-Item ".env.example" ".env"
    } else {
        New-Item -ItemType File -Path ".env" -Force | Out-Null
    }
}
$envLines = [System.Collections.Generic.List[string]](Get-Content ".env")
$envMap = @{}
foreach ($line in $envLines) {
    if ($line -match '^\s*([^#][^=]+)=(.*)$') {
        $envMap[$matches[1].Trim()] = $matches[2].Trim()
    }
}
$changed = $false
if (-not $envMap.ContainsKey("AUTH_MODE") -or -not $envMap["AUTH_MODE"]) {
    $envLines.Add("AUTH_MODE=local")
    $changed = $true
}
if (-not $envMap.ContainsKey("JWT_SECRET") -or -not $envMap["JWT_SECRET"] -or $envMap["JWT_SECRET"] -match 'change_me') {
    $newJwt = New-RandomHex 32
    $replaced = $false
    for ($i = 0; $i -lt $envLines.Count; $i++) {
        if ($envLines[$i] -match '^\s*JWT_SECRET=') {
            $envLines[$i] = "JWT_SECRET=$newJwt"
            $replaced = $true
            break
        }
    }
    if (-not $replaced) { $envLines.Add("JWT_SECRET=$newJwt") }
    $changed = $true
}
if (-not $envMap.ContainsKey("NC_ENCRYPTION_KEY") -or -not $envMap["NC_ENCRYPTION_KEY"] -or $envMap["NC_ENCRYPTION_KEY"] -eq '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef') {
    $newKey = New-RandomHex 32
    $replaced = $false
    for ($i = 0; $i -lt $envLines.Count; $i++) {
        if ($envLines[$i] -match '^\s*NC_ENCRYPTION_KEY=') {
            $envLines[$i] = "NC_ENCRYPTION_KEY=$newKey"
            $replaced = $true
            break
        }
    }
    if (-not $replaced) { $envLines.Add("NC_ENCRYPTION_KEY=$newKey") }
    $changed = $true
}
if ($changed) {
    Set-Content -Path ".env" -Value $envLines -Encoding UTF8
}
Write-Host "      [OK] .env ready" -ForegroundColor Green

# Structured Summary
Write-Host ""
Write-Host "================ SETUP SUMMARY ================" -ForegroundColor Cyan
$nodeStatus = if ($nodeState.Ok) { "OK ($($nodeState.Version))" } else { "MISSING/FAILED" }
$pnpmStatus = if ($pnpmState.Ok) { "OK ($($pnpmState.Version))" } else { "MISSING/FAILED" }
$dockerStatus = if ($dockerState.Ok) { "OK ($($dockerState.Version))" } else { "MISSING/FAILED" }
$depsStatus = if ($depsOk) { "OK" } else { "MISSING/FAILED" }

Write-Host "PREREQ_NODE=$nodeStatus"
Write-Host "PREREQ_PNPM=$pnpmStatus"
Write-Host "PREREQ_DOCKER=$dockerStatus"
Write-Host "PREREQ_DEPS=$depsStatus"

$anyFailed = (-not $nodeState.Ok) -or (-not $pnpmState.Ok) -or (-not $dockerState.Ok) -or (-not $depsOk)
if ($anyFailed) {
    Write-Host ""
    Write-Host "Some prerequisites need manual installation:" -ForegroundColor Red
    if (-not $nodeState.Ok) {
        Write-Host "MISSING_LINK|Node.js 20 LTS|https://nodejs.org/" -ForegroundColor Yellow
    }
    if (-not $pnpmState.Ok) {
        Write-Host "MISSING_LINK|pnpm|https://pnpm.io/installation" -ForegroundColor Yellow
    }
    if (-not $dockerState.Ok) {
        Write-Host "MISSING_LINK|Docker Desktop|https://www.docker.com/products/docker-desktop/" -ForegroundColor Yellow
    }
    Write-Host "===============================================" -ForegroundColor Cyan
    exit 1
}

Write-Host "SETUP_ALL_OK" -ForegroundColor Green
Write-Host "===============================================" -ForegroundColor Cyan
exit 0
