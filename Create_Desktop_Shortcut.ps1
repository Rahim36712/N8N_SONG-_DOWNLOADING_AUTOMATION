# PowerShell script to create a Desktop shortcut for Auto Song Downloader
$WshShell = New-Object -ComObject WScript.Shell
$DesktopPath = [System.Environment]::GetFolderPath([System.Environment+SpecialFolder]::Desktop)
$ShortcutPath = Join-Path -Path $DesktopPath -ChildPath "Auto Song Downloader.lnk"

$TargetScript = Join-Path -Path $PSScriptRoot -ChildPath "launch_app.py"

$Shortcut = $WshShell.CreateShortcut($ShortcutPath)
$Shortcut.TargetPath = Join-Path $PSScriptRoot '.venv\Scripts\pythonw.exe'
$Shortcut.Arguments = "`"$TargetScript`""
$Shortcut.WorkingDirectory = $PSScriptRoot
$Shortcut.Description = "Open the AuraDisc desktop player"
# Use shell32.dll music icon (icon index 137 or 268)
$Shortcut.IconLocation = "shell32.dll, 137"
$Shortcut.Save()

Write-Host "Desktop shortcut created successfully at: $ShortcutPath" -ForegroundColor Green
