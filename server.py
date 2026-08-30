#!/usr/bin/env python3
"""
Local HTTP Server for Cyber Blade Simulator
Allows secure webcam access (getUserMedia) on localhost.
"""

import http.server
import socketserver
import webbrowser
import os
import sys

PORT = 8080
DIRECTORY = os.path.dirname(os.path.abspath(__file__))

class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=DIRECTORY, **kwargs)

    def end_headers(self):
        # Add headers for caching & security
        self.send_header('Cache-Control', 'no-cache, no-store, must-revalidate')
        self.send_header('Pragma', 'no-cache')
        self.send_header('Expires', '0')
        self.send_header('Access-Control-Allow-Origin', '*')
        super().end_headers()

def main():
    os.chdir(DIRECTORY)
    port = PORT

    socketserver.TCPServer.allow_reuse_address = True

    # Find available port if 8080 is occupied
    for p in range(PORT, PORT + 20):
        try:
            with socketserver.TCPServer(("", p), Handler) as httpd:
                url = f"http://localhost:{p}"
                print("=" * 60, flush=True)
                print(f"🗡️  CYBER BLADE 3D SIMULATOR BERJALAN DI:", flush=True)
                print(f"👉  {url}", flush=True)
                print("=" * 60, flush=True)
                print("Tekan Ctrl+C untuk menghentikan server.\n", flush=True)

                try:
                    webbrowser.open(url)
                except Exception:
                    pass

                httpd.serve_forever()
                break
        except OSError:
            continue

if __name__ == '__main__':
    try:
        main()
    except KeyboardInterrupt:
        print("\nServer dihentikan.")
        sys.exit(0)
