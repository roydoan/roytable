<#
.SYNOPSIS
    Idempotent 1-click first-time Zero-Docker setup script for RoyTable (Vietnamese UI).
.EXAMPLE
    .\scripts\setup-first-time.ps1
    .\scripts\setup-first-time.ps1 -CheckOnly
    .\scripts\setup-first-time.ps1 -DryRun
#>
param(
    [switch]$CheckOnly,
    [switch]$DryRun,
    [switch]$NoPrompt
)

[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$ErrorActionPreference = "Stop"
$ProjectRoot = Split-Path -Parent $PSScriptRoot
Set-Location $ProjectRoot
$IsSim = $CheckOnly -or $DryRun

Write-Host "================================================================" -ForegroundColor Cyan
Write-Host "   RoyTable - Trinh cai dat lan dau (100% Khong can Docker)     " -ForegroundColor Cyan
Write-Host "================================================================" -ForegroundColor Cyan
if ($IsSim) {
    Write-Host "[CHE DO KIEM TRA] Chi kiem tra he thong, KHONG thay doi du lieu." -ForegroundColor Yellow
}
Write-Host ""

function New-RandomHex([int]$Bytes = 32) {
    $buf = New-Object byte[] $Bytes
    $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
    $rng.GetBytes($buf)
    return ($buf | ForEach-Object { $_.ToString("x2") }) -join ""
}

# ------------------------------------------------------------------
# [1/6] Kiem tra Node.js 20+ & pnpm
# ------------------------------------------------------------------
Write-Host "[1/6] Kiem tra Node.js 20+ va pnpm..." -ForegroundColor White
$nodeCmd = Get-Command node -ErrorAction SilentlyContinue
$nodeOk = $false
if ($nodeCmd) {
    $nodeVerRaw = (& node -v).Trim()
    $nodeMajor = [int]($nodeVerRaw.TrimStart('v').Split('.')[0])
    if ($nodeMajor -ge 20) {
        $nodeOk = $true
        Write-Host "      OK: Node.js $nodeVerRaw" -ForegroundColor Green
    } else {
        Write-Host "      CANH BAO: Node.js $nodeVerRaw qua cu (can >= 20)." -ForegroundColor Yellow
    }
} else {
    Write-Host "      CHUA CAI: Node.js 20+" -ForegroundColor Yellow
}

if (-not $nodeOk -and -not $IsSim) {
    if (Get-Command winget -ErrorAction SilentlyContinue) {
        Write-Host "      Dang cai Node.js LTS qua winget..." -ForegroundColor Cyan
        winget install --id OpenJS.NodeJS.LTS -e --silent --accept-package-agreements --accept-source-agreements
    } else {
        Write-Host "      Vui long tai Node.js 20 LTS tai: https://nodejs.org/" -ForegroundColor Red
        exit 1
    }
}

$pnpmCmd = Get-Command pnpm -ErrorAction SilentlyContinue
if ($pnpmCmd) {
    $pnpmVer = (& pnpm -v).Trim()
    Write-Host "      OK: pnpm $pnpmVer" -ForegroundColor Green
} else {
    Write-Host "      CHUA CAI: pnpm" -ForegroundColor Yellow
    if (-not $IsSim) {
        Write-Host "      Dang kich hoat pnpm qua corepack..." -ForegroundColor Cyan
        corepack enable
        corepack prepare pnpm@latest --activate
    }
}

# ------------------------------------------------------------------
# [2/6] Kiem tra PostgreSQL 16 (Windows Service hoac Portable PG16)
# ------------------------------------------------------------------
Write-Host "[2/6] Kiem tra PostgreSQL 16 (Khong can Docker)..." -ForegroundColor White
$pgSvc = Get-Service -Name "postgresql*" -ErrorAction SilentlyContinue | Select-Object -First 1
$portablePgCtl = Join-Path $ProjectRoot "data\postgres16\pgsql\bin\pg_ctl.exe"
$portablePgExe = Join-Path $ProjectRoot "data\postgres16\pgsql\bin\postgres.exe"
$pgDataNative = Join-Path $ProjectRoot "data\pgdata_native"

$pgReady = $false
if ($pgSvc) {
    Write-Host "      OK: Phat hien Windows Service $($pgSvc.Name) ($($pgSvc.Status))" -ForegroundColor Green
    $pgReady = $true
    if (-not $IsSim -and $pgSvc.Status -ne "Running") {
        Start-Service -Name $pgSvc.Name
    }
} elseif (Test-Path $portablePgExe) {
    $pgVer = (& $portablePgExe --version).Trim()
    Write-Host "      OK: Phat hien Portable $pgVer (data\postgres16)" -ForegroundColor Green
    $pgReady = $true
} else {
    Write-Host "      CHUA CAI: PostgreSQL 16 native tren Windows." -ForegroundColor Yellow
    if (-not $IsSim) {
        Write-Host "      Dang tai Portable PostgreSQL 16.12 chinh thuc (khong can quyen Admin)..." -ForegroundColor Cyan
        $dlDir = Join-Path $ProjectRoot "data\downloads"
        $pgRoot = Join-Path $ProjectRoot "data\postgres16"
        $zipPath = Join-Path $dlDir "postgresql-16.12-1-windows-x64-binaries.zip"
        New-Item -ItemType Directory -Path $dlDir -Force | Out-Null
        curl.exe -L --fail --retry 3 -o $zipPath "https://get.enterprisedb.com/postgresql/postgresql-16.12-1-windows-x64-binaries.zip"
        New-Item -ItemType Directory -Path $pgRoot -Force | Out-Null
        tar -xf $zipPath -C $pgRoot
        $pgReady = $true
    }
}

$port5432 = @(Get-NetTCPConnection -LocalPort 5432 -State Listen -ErrorAction SilentlyContinue)
if ($port5432.Count -gt 0) {
    Write-Host "      OK: PostgreSQL dang lang nghe tren cong 5432" -ForegroundColor Green
} elseif ($IsSim) {
    Write-Host "      LUU Y: Cong 5432 chua lang nghe (se tu dong bat khi chay Start-RoyTable-Direct.vbs)" -ForegroundColor Yellow
}

# ------------------------------------------------------------------
# [3/6] Cau hinh .env & Co so du lieu (an toan, idempotent)
# ------------------------------------------------------------------
Write-Host "[3/6] Kiem tra tep cau hinh .env va CSDL..." -ForegroundColor White
$envPath = Join-Path $ProjectRoot ".env"
if (Test-Path $envPath) {
    Write-Host "      OK: Tep .env da ton tai — GIU NGUYEN (khong ghi de du lieu cu)." -ForegroundColor Green
} else {
    Write-Host "      CHUA CO .env — se tao cau hinh mac dinh offline (AUTH_MODE=local, STORAGE_DRIVER=local)." -ForegroundColor Yellow
    if (-not $IsSim) {
        $pgPassword = New-RandomHex 16
        $jwtSecret = New-RandomHex 32
        $encKey = New-RandomHex 32

        # Init portable PG cluster if using portable PG16 and no cluster exists yet
        if ((Test-Path $portablePgCtl) -and -not (Test-Path (Join-Path $pgDataNative "PG_VERSION"))) {
            $initDb = Join-Path $ProjectRoot "data\postgres16\pgsql\bin\initdb.exe"
            $pwFile = Join-Path $ProjectRoot "data\postgres16\.initpw.tmp"
            Set-Content -Path $pwFile -Value $pgPassword -NoNewline -Encoding ASCII
            & $initDb -D $pgDataNative -U roytable -A scram-sha-256 --pwfile="$pwFile" -E UTF8 --locale=C
            Remove-Item $pwFile -Force -ErrorAction SilentlyContinue
            $pgLog = Join-Path $ProjectRoot "data\logs\postgres-native.log"
            New-Item -ItemType Directory -Path (Split-Path -Parent $pgLog) -Force | Out-Null
            & $portablePgCtl start -D $pgDataNative -l $pgLog -w
            $createDb = Join-Path $ProjectRoot "data\postgres16\pgsql\bin\createdb.exe"
            & $createDb -h 127.0.0.1 -p 5432 -U roytable roytable_erp
        }

        $envContent = @"
NODE_ENV=production
API_PORT=8080
WEB_PORT=3000
CORS_ORIGIN=http://localhost:3000,http://localhost:8080

POSTGRES_HOST=127.0.0.1
POSTGRES_PORT=5432
POSTGRES_USER=roytable
POSTGRES_PASSWORD=$pgPassword
POSTGRES_DB=roytable_erp
DATABASE_URL=postgresql://roytable:$pgPassword@127.0.0.1:5432/roytable_erp
AUTO_MIGRATE=true

REDIS_ENABLED=false
STORAGE_DRIVER=local
LOCAL_STORAGE_DIR=
S3_BUCKET=roytable-attachments

JWT_SECRET=$jwtSecret
JWT_EXPIRES_IN=7d
NC_ENCRYPTION_KEY=$encKey

NUXT_PUBLIC_API_BASE=http://localhost:8080
NUXT_PUBLIC_APP_NAME=RoyTable
AUTH_MODE=local
"@
        Set-Content -Path $envPath -Value $envContent -Encoding UTF8
        Write-Host "      OK: Da tao tep .env offline." -ForegroundColor Green
    }
}

# ------------------------------------------------------------------
# [4/6] Cai dat thu vien & Cap nhat CSDL
# ------------------------------------------------------------------
Write-Host "[4/6] Kiem tra thu vien (pnpm install) & migration CSDL..." -ForegroundColor White
if ($IsSim) {
    $hasNodeModules = Test-Path (Join-Path $ProjectRoot "node_modules")
    Write-Host "      OK (CheckOnly): node_modules = $hasNodeModules" -ForegroundColor Green
} else {
    pnpm install --frozen-lockfile
    if ($LASTEXITCODE -ne 0) { pnpm install }
}

# ------------------------------------------------------------------
# [5/6] Kiem tra / Build goi production
# ------------------------------------------------------------------
Write-Host "[5/6] Kiem tra goi production (apps/api/dist & apps/web/.output)..." -ForegroundColor White
$apiBuilt = Test-Path (Join-Path $ProjectRoot "apps\api\dist\main.js")
$webBuilt = Test-Path (Join-Path $ProjectRoot "apps\web\.output\server\index.mjs")
if ($IsSim) {
    Write-Host "      OK (CheckOnly): API built = $apiBuilt | Web built = $webBuilt" -ForegroundColor Green
} elseif (-not $apiBuilt -or -not $webBuilt) {
    Write-Host "      Dang build production (pnpm build)..." -ForegroundColor Cyan
    pnpm build
} else {
    Write-Host "      OK: Goi production da san sang." -ForegroundColor Green
}

# ------------------------------------------------------------------
# [6/6] Tao loi tat Desktop (RoyTable -> RoyTable.exe)
# ------------------------------------------------------------------
Write-Host "[6/6] Kiem tra loi tat Desktop RoyTable..." -ForegroundColor White
$desktopPath = [Environment]::GetFolderPath("Desktop")
$shortcutPath = Join-Path $desktopPath "RoyTable.lnk"
$exePath = Join-Path $ProjectRoot "RoyTable.exe"
$vbsPath = Join-Path $ProjectRoot "Start-RoyTable-Direct.vbs"
$buildExeScript = Join-Path $ProjectRoot "launcher\build-exe.ps1"

if (-not (Test-Path $exePath) -and (Test-Path $buildExeScript) -and -not $IsSim) {
    Write-Host "      Chua co RoyTable.exe — dang tu dong bien dich tu launcher\build-exe.ps1..." -ForegroundColor Cyan
    try {
        & powershell -NoProfile -ExecutionPolicy Bypass -File $buildExeScript
    } catch {
        Write-Host "      CANH BAO: Khong the bien dich RoyTable.exe ($_). Se dung Start-RoyTable-Direct.vbs." -ForegroundColor Yellow
    }
}

$targetPath = if (Test-Path $exePath) { $exePath } else { $vbsPath }

if ($IsSim) {
    Write-Host "      OK (CheckOnly): Dich shortcut = $targetPath (Desktop: $(Test-Path $shortcutPath))" -ForegroundColor Green
} else {
    $wsh = New-Object -ComObject WScript.Shell
    $sc = $wsh.CreateShortcut($shortcutPath)
    $sc.TargetPath = $targetPath
    $sc.WorkingDirectory = $ProjectRoot
    $sc.Description = "RoyTable - Mo truc tiep khong can Docker"
    if (Test-Path $exePath) { $sc.IconLocation = "$exePath,0" }
    $sc.Save()
    Write-Host "      OK: Da tao loi tat Desktop: $shortcutPath" -ForegroundColor Green
}

Write-Host ""
Write-Host "================================================================" -ForegroundColor Green
Write-Host "   HOAN TAT! RoyTable da san sang chay 100% khong can Docker!   " -ForegroundColor Green
Write-Host "   Mo nhanh hang ngay: RoyTable.exe (hoac Start-RoyTable-Direct.vbs)" -ForegroundColor Green
Write-Host "================================================================" -ForegroundColor Green

if (-not $IsSim -and -not $NoPrompt) {
    $ans = Read-Host "Ban co muon mo RoyTable ngay bay gio khong? (Y/n)"
    if ($ans -eq "" -or $ans -match "^[Yy]") {
        Start-Process $targetPath
        # Optional non-blocking seed of Vietnamese sample base once API is up
        $seedScript = Join-Path $ProjectRoot "scripts\seed-sample-base.mjs"
        if (Test-Path $seedScript) {
            Start-Sleep -Seconds 5
            & node $seedScript 2>$null | Out-Null
        }
    }
}
