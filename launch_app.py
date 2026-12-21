"""Start the local server and show AuraDisc in a Windows desktop window."""
import json
import os
from pathlib import Path
import subprocess
import sys
import time
import urllib.request

ROOT = Path(__file__).resolve().parent
URL = 'http://127.0.0.1:5000'
DATA_DIR = Path(os.environ.get('LOCALAPPDATA', str(ROOT))) / 'AuraDisc'

def ready():
    try:
        with urllib.request.urlopen(URL + '/api/health', timeout=1) as response:
            return json.load(response).get('app') == 'auradisc-pro'
    except Exception:
        return False

def ensure_server():
    if ready():
        return
    env = os.environ.copy()
    packages = Path(os.environ.get('LOCALAPPDATA', '')) / 'Microsoft/WinGet/Packages'
    ffmpeg_dirs = [str(p.parent) for p in packages.glob('Gyan.FFmpeg*/**/ffmpeg.exe')]
    env['PATH'] = os.pathsep.join([str(ROOT / '.venv/Scripts')] + ffmpeg_dirs + [env.get('PATH', '')])
    python = ROOT / '.venv/Scripts/pythonw.exe'
    if not python.exists():
        python = Path(sys.executable)
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    log_path = DATA_DIR / 'server.log'
    with log_path.open('a', encoding='utf-8') as log:
        process = subprocess.Popen([str(python), str(ROOT / 'app.py')], cwd=ROOT,
            stdout=log, stderr=log, env=env,
            creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0))
    for _ in range(60):
        if ready():
            return
        if process.poll() is not None:
            break
        time.sleep(0.5)
    raise RuntimeError(f'AuraDisc could not start. Check {log_path}. Port 5000 may be occupied.')


def open_desktop_window(url=URL):
    import webview

    profile = DATA_DIR / 'WebView'
    profile.mkdir(parents=True, exist_ok=True)
    webview.settings['ALLOW_DOWNLOADS'] = True
    webview.create_window('AuraDisc', url, width=1360, height=900,
                          min_size=(360, 550), background_color='#f8fafe')
    webview.start(gui='edgechromium', private_mode=False, storage_path=str(profile))


def main():
    ensure_server()
    open_desktop_window()

if __name__ == '__main__':
    try:
        main()
    except Exception as error:
        if os.name == 'nt':
            import ctypes
            ctypes.windll.user32.MessageBoxW(0, str(error), 'AuraDisc startup', 16)
        else:
            raise
