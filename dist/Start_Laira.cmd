@echo off
start "" msedge --app="file:///%~dp0Laira.html" --start-maximized --user-data-dir="%LOCALAPPDATA%\LAIRA-Profile"

REM Wait for the window to appear
timeout /t 3 >nul

powershell -NoProfile -Command "$sig='[DllImport(\"user32.dll\")] public static extern bool ShowWindow(IntPtr h,int n);'; $w=Add-Type -MemberDefinition $sig -Name W -Namespace N -PassThru; $p=Get-Process msedge -ErrorAction SilentlyContinue | Where-Object {$_.MainWindowTitle -like '*LAIRA*'} | Select-Object -First 1; if($p){[void]$w::ShowWindow($p.MainWindowHandle,3)}"

exit
