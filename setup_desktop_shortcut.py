import os
import sys

def setup_shortcuts():
    possible_desktops = [
        os.path.join(os.path.expanduser("~"), "Desktop"),
        os.path.join(os.path.expanduser("~"), "OneDrive", "Desktop"),
        os.path.join(os.environ.get("USERPROFILE", "C:\\Users\\DANI"), "Desktop"),
        os.path.join(os.environ.get("USERPROFILE", "C:\\Users\\DANI"), "OneDrive", "Desktop"),
        os.path.join(os.environ.get("PUBLIC", "C:\\Users\\Public"), "Desktop")
    ]
    
    valid_desktops = []
    for d in possible_desktops:
        if os.path.exists(d) and d not in valid_desktops:
            valid_desktops.append(d)
            
    print("Detected valid Desktop directories:", valid_desktops)
    
    bat_path = os.path.abspath("start.bat")
    
    for desktop in valid_desktops:
        # 1. Create standard .lnk shortcut
        lnk_path = os.path.join(desktop, "Cyber Blade & Badminton 3D.lnk")
        ps_script = f"""
$WshShell = New-Object -ComObject WScript.Shell
$Shortcut = $WshShell.CreateShortcut('{lnk_path}')
$Shortcut.TargetPath = '{bat_path}'
$Shortcut.WorkingDirectory = '{os.path.dirname(bat_path)}'
$Shortcut.WindowStyle = 1
$Shortcut.IconLocation = 'shell32.dll,23'
$Shortcut.Description = 'Main Game Cyber Blade & Badminton 3D'
$Shortcut.Save()
"""
        ps_file = os.path.abspath("temp_create_lnk.ps1")
        with open(ps_file, "w", encoding="utf-8") as f:
            f.write(ps_script)
            
        os.system(f"powershell -ExecutionPolicy Bypass -File \"{ps_file}\"")
        print(f"Created shortcut at: {lnk_path}")
        
        # 2. Also create direct .bat on Desktop for 100% foolproof launching
        desktop_bat = os.path.join(desktop, "Main Game Cyber Blade.bat")
        bat_content = f"""@echo off
title Cyber Blade 3D Simulator
cd /d "{os.path.dirname(bat_path)}"
call start.bat
"""
        with open(desktop_bat, "w", encoding="utf-8") as f:
            f.write(bat_content)
        print(f"Created direct bat at: {desktop_bat}")

if __name__ == "__main__":
    setup_shortcuts()
