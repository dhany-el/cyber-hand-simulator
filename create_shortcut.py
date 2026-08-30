import os
import sys

def create_desktop_shortcut():
    import win32com.client # if available or use powershell script
    pass

if __name__ == '__main__':
    desktop = os.path.join(os.path.expanduser("~"), "Desktop")
    bat_path = os.path.abspath("start.bat")
    ps_cmd = f"""
$WshShell = New-Object -ComObject WScript.Shell
$Shortcut = $WshShell.CreateShortcut('{desktop}\\Cyber Blade & Badminton 3D.lnk')
$Shortcut.TargetPath = '{bat_path}'
$Shortcut.WorkingDirectory = '{os.path.dirname(bat_path)}'
$Shortcut.WindowStyle = 1
$Shortcut.IconLocation = 'shell32.dll,23'
$Shortcut.Description = 'Main Game Cyber Blade & Badminton 3D'
$Shortcut.Save()
"""
    ps_file = os.path.abspath("create_shortcut.ps1")
    with open(ps_file, "w", encoding="utf-8") as f:
        f.write(ps_cmd)
    
    os.system(f"powershell -ExecutionPolicy Bypass -File \"{ps_file}\"")
    print(f"Shortcut created at: {desktop}\\Cyber Blade & Badminton 3D.lnk")
