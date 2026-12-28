@echo off
cd /d "%~dp0"
powershell -NoProfile -Command "$d=(Get-Location).Path; $s=(New-Object -ComObject WScript.Shell).CreateShortcut([Environment]::GetFolderPath('Desktop')+'\AutoNexa.lnk'); $s.TargetPath=$d+'\Start AutoNexa.bat'; $s.WorkingDirectory=$d; $s.IconLocation=$d+'\assets\autonexa.ico'; $s.WindowStyle=7; $s.Save()"
if errorlevel 1 (echo Could not create the shortcut.) else (echo Done. Double-click the AutoNexa icon on your desktop.)
pause
