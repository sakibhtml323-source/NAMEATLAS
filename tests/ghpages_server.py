#!/usr/bin/env python3
"""Serves the project exactly like GitHub Pages serves a project site: under /NAMEATLAS/ (case-sensitive), real 404 status with 404.html,
Cache-Control: max-age=600, directory -> index.html.   Usage: python3 tests/ghpages_server.py [port]   (run from anywhere)"""
import http.server, functools, os, sys, tempfile
port = int(sys.argv[1]) if len(sys.argv) > 1 else 8765
root = os.environ.get('NA_ROOT') or os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
d = tempfile.mkdtemp(); os.symlink(root, d + '/NAMEATLAS')
class H(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, '.tsv': 'text/tab-separated-values', '.webmanifest': 'application/manifest+json', '.json': 'application/json', '.js': 'text/javascript'}
    def log_message(s, *a): pass
    def end_headers(s): s.send_header('Cache-Control', 'max-age=600'); super().end_headers()
    def send_error(s, code, *a):
        if code != 404: return super().send_error(code, *a)
        b = open(root + '/404.html', 'rb').read() if s.path.startswith('/NAMEATLAS/') else b'Not found'
        s.send_response(404); s.send_header('Content-Type', 'text/html; charset=utf-8'); s.send_header('Content-Length', str(len(b))); s.end_headers()
        if s.command != 'HEAD': s.wfile.write(b)
http.server.ThreadingHTTPServer(('127.0.0.1', port), functools.partial(H, directory=d)).serve_forever()
