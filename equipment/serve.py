#!/usr/bin/env python3
"""設備仕様くらべ を手元で開くためのサーバー。

    python3 equipment/serve.py              # → http://localhost:8000/equipment/ をブラウザで開く
    python3 equipment/serve.py 8001 --no-open

リポジトリのルートを配信し、画面での編集を equipment/ の JSON（data.json・deductions.json）にそのまま書き込む。
ブラウザの「ファイルを開く」許可は要らない。127.0.0.1 だけで待ち受ける。
"""
import json
import os
import sys
import tempfile
import threading
import webbrowser
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import unquote, urlparse

HERE = os.path.dirname(os.path.abspath(__file__))   # equipment/
ROOT = os.path.dirname(HERE)                         # リポジトリのルート
PROBE = '__save'


class Handler(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

    def _json(self, code, obj):
        body = json.dumps(obj, ensure_ascii=False).encode('utf-8')
        self.send_response(code)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _target(self):
        """書き込んでよいのは equipment/ 直下の .json だけ"""
        rel = unquote(urlparse(self.path).path).lstrip('/')
        p = os.path.realpath(os.path.join(ROOT, rel))
        if os.path.dirname(p) != HERE or not p.endswith('.json'):
            return None
        return p

    def do_GET(self):
        if urlparse(self.path).path.endswith('/' + PROBE):
            return self._json(200, {'writable': True})
        return super().do_GET()

    def do_PUT(self):
        p = self._target()
        if not p:
            return self._json(403, {'error': 'equipment/ の .json 以外には書き込めません'})
        try:
            n = int(self.headers.get('Content-Length') or 0)
            text = self.rfile.read(n).decode('utf-8')
            o = json.loads(text)
            # data.json は rooms、deductions.json は versions を持つ
            if not isinstance(o, dict) or not (isinstance(o.get('rooms'), list) or isinstance(o.get('versions'), list)):
                raise ValueError('rooms も versions もありません')
        except Exception as e:
            return self._json(400, {'error': str(e)})
        # 途中で落ちても data.json が壊れないように、一時ファイルに書いてから置き換える
        fd, tmp = tempfile.mkstemp(dir=HERE, suffix='.tmp')
        with os.fdopen(fd, 'w', encoding='utf-8', newline='\n') as f:
            f.write(text if text.endswith('\n') else text + '\n')
        os.chmod(tmp, 0o644)     # mkstemp は 600 で作るので、普通のファイルと同じにする
        os.replace(tmp, p)
        self._json(200, {'ok': True, 'savedAt': o.get('savedAt', '')})

    def log_message(self, fmt, *args):
        code = str(args[1]) if len(args) > 1 else ''
        if self.command == 'PUT' and code == '200':
            sys.stderr.write('保存 %s\n' % unquote(urlparse(self.path).path))
        elif code[:1] in ('4', '5'):
            super().log_message(fmt, *args)


def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    port = int(args[0]) if args else 8000
    srv = ThreadingHTTPServer(('127.0.0.1', port), partial(Handler, directory=ROOT))
    url = f'http://localhost:{port}/equipment/'
    print(f'{url}  （編集は equipment/data.json と deductions.json に直接書き込まれます。Ctrl+C で終了）')
    if '--no-open' not in sys.argv:
        threading.Timer(0.4, webbrowser.open, [url]).start()
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == '__main__':
    main()
