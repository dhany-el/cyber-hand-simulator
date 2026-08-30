
$WshShell = New-Object -ComObject WScript.Shell
$Shortcut = $WshShell.CreateShortcut('C:\Users\DANI\Desktop\Cyber Blade & Badminton 3D.lnk')
$Shortcut.TargetPath = 'C:\Users\DANI\.gemini\antigravity\scratch\cyber-blade-simulator\start.bat'
$Shortcut.WorkingDirectory = 'C:\Users\DANI\.gemini\antigravity\scratch\cyber-blade-simulator'
$Shortcut.WindowStyle = 1
$Shortcut.IconLocation = 'shell32.dll,23'
$Shortcut.Description = 'Main Game Cyber Blade & Badminton 3D'
$Shortcut.Save()
