<#
.SYNOPSIS
    Adds or removes RoyTable silent direct launch from Windows Startup.
.EXAMPLE
    .\scripts\toggle-windows-startup.ps1 -Enable
    .\scripts\toggle-windows-startup.ps1 -Disable
#>
param(
    [switch]$Enable,
    [switch]$Disable
)

$ProjectRoot = Split-Path -Parent $PSScriptRoot
$ExePath = Join-Path $ProjectRoot "RoyTable.exe"
$VbsPath = Join-Path $ProjectRoot "Start-RoyTable-Direct.vbs"
$TargetPath = if (Test-Path $ExePath) { $ExePath } else { $VbsPath }
$StartupDir = [Environment]::GetFolderPath("Startup")
$ShortcutPath = Join-Path $StartupDir "RoyTable.lnk"

if ($Disable -or (-not $Enable -and (Test-Path $ShortcutPath))) {
    if (Test-Path $ShortcutPath) {
        Remove-Item $ShortcutPath -Force
        Write-Host "Removed RoyTable from Windows Startup." -ForegroundColor Yellow
    } else {
        Write-Host "RoyTable is not currently in Windows Startup." -ForegroundColor Gray
    }
    exit 0
}

$wsh = New-Object -ComObject WScript.Shell
$sc = $wsh.CreateShortcut($ShortcutPath)
$sc.TargetPath = $TargetPath
$sc.WorkingDirectory = $ProjectRoot
$sc.Description = "RoyTable Silent Direct Startup (Zero-Docker)"
if (Test-Path $ExePath) { $sc.IconLocation = "$ExePath,0" }
$sc.Save()
Write-Host "Added RoyTable to Windows Startup: $ShortcutPath" -ForegroundColor Green
