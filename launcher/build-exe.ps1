$ErrorActionPreference = "Stop"
$LauncherDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$ProjectRoot = Split-Path -Parent $LauncherDir
$Src = Join-Path $LauncherDir "RoyTableLauncher.cs"
$Ico = Join-Path $LauncherDir "roytable.ico"
$Out = Join-Path $ProjectRoot "RoyTable.exe"

$csc = Get-ChildItem "C:\Windows\Microsoft.NET\Framework64\v4.0*\csc.exe" -ErrorAction SilentlyContinue | Select-Object -First 1
if (-not $csc) {
    $csc = Get-ChildItem "C:\Windows\Microsoft.NET\Framework\v4.0*\csc.exe" -ErrorAction SilentlyContinue | Select-Object -First 1
}
if (-not $csc) {
    throw "Windows .NET Framework csc.exe compiler not found."
}

$iconArg = @()
if (Test-Path $Ico) {
    $iconArg = @("/win32icon:$Ico")
}

& $csc.FullName /nologo /codepage:65001 /target:winexe @iconArg /out:$Out /reference:System.dll /reference:System.Windows.Forms.dll /reference:System.Drawing.dll $Src
if ($LASTEXITCODE -ne 0) {
    throw "Failed to compile RoyTable.exe (exit code $LASTEXITCODE)"
}

Write-Host "[OK] Built $Out" -ForegroundColor Green
