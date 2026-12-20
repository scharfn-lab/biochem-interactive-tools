<#
  Creates a "Kitchen Dashboard" shortcut that opens the dashboard in Microsoft Edge as its own
  full-screen window (no tabs or address bar). Run it once on the kitchen laptop:

    powershell -ExecutionPolicy Bypass -File install-shortcut.ps1            # desktop + start at sign-in
    powershell -ExecutionPolicy Bypass -File install-shortcut.ps1 -NoStartup # desktop only
    powershell -ExecutionPolicy Bypass -File install-shortcut.ps1 -Remove    # take both away

  It uses --start-fullscreen, not --kiosk, so the dashboard's own button (or F11) can switch to
  a normal window and you can still reach Windows. It changes nothing else on the laptop.
#>
param(
  [string]$Url = 'https://scharfn-lab.github.io/biochem-interactive-tools/home/',
  [switch]$NoStartup,
  [switch]$Remove
)

$name = 'Kitchen Dashboard.lnk'
$desktop = Join-Path ([Environment]::GetFolderPath('Desktop')) $name
$startup = Join-Path ([Environment]::GetFolderPath('Startup')) $name

if ($Remove) {
  foreach ($p in $desktop, $startup) { if (Test-Path $p) { Remove-Item $p -Confirm:$false; "Removed $p" } }
  return
}

$edge = @(
  "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe",
  "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe"
) | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $edge) { throw 'Microsoft Edge was not found. Install it, or edit this script to point at another Chromium browser.' }

$shell = New-Object -ComObject WScript.Shell
$targets = @($desktop)
if (-not $NoStartup) { $targets += $startup }
foreach ($path in $targets) {
  $lnk = $shell.CreateShortcut($path)
  $lnk.TargetPath = $edge
  # --app gives the dashboard its own window; --start-fullscreen fills the screen.
  $lnk.Arguments = "--app=$Url --start-fullscreen"
  $lnk.WorkingDirectory = Split-Path $edge
  $lnk.IconLocation = "$edge,0"
  $lnk.Description = 'Household dashboard (full screen)'
  $lnk.Save()
  "Created $path"
}
