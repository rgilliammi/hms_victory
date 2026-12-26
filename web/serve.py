"""Start the viewer on an available local port. Build the viewer with npm first."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import webbrowser
import sys
import argparse
import ipaddress
import ssl
import gzip
import re
import shutil
from urllib.parse import urlsplit

class ViewerAssets(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map,
                      '.usdz': 'model/vnd.usdz+zip', '.bin': 'application/octet-stream',
                      '.ktx2': 'image/ktx2', '.wasm': 'application/wasm'}

    def list_directory(self, path):
        self.send_error(403)
        return None

    def send_head(self):
        path = urlsplit(self.path).path
        self.versioned = bool(re.fullmatch(r'/assets/[\w.-]+-[\w-]{8}\.\w+', path))
        # The image codecs and fitted WebGL meshes are already compressed.
        # Stream only text and raw, compressible binary fields to the browser.
        self.compressible = (path.endswith(('.js', '.css', '.json', '/ropes.bin'))
                             or path.startswith(('/assets/probes-', '/assets/chisel-')))
        self.use_gzip = False
        return super().send_head()

    def send_response(self, code, message=None):
        super().send_response(code, message)
        if code not in (200, 304):
            return
        cache = 'private, max-age=31536000, immutable' if getattr(self, 'versioned', False) else 'no-cache'
        self.send_header('Cache-Control', cache)
        if getattr(self, 'compressible', False):
            self.send_header('Vary', 'Accept-Encoding')
            if code == 200 and self.accepts_gzip():
                self.use_gzip = True
                self.send_header('Content-Encoding', 'gzip')
                # HTTP/1.0 ends this streamed response at connection close.
                self.send_header('Connection', 'close')

    def accepts_gzip(self):
        for item in self.headers.get('Accept-Encoding', '').lower().split(','):
            encoding, _, params = item.partition(';')
            if encoding.strip() == 'gzip':
                try:
                    return not params or float(params.split('=', 1)[1]) > 0
                except (ValueError, IndexError):
                    return False
        return False

    def send_header(self, key, value):
        if key.lower() == 'content-length' and getattr(self, 'use_gzip', False):
            return
        super().send_header(key, value)

    def copyfile(self, source, outputfile):
        if not self.use_gzip:
            return super().copyfile(source, outputfile)
        with gzip.GzipFile(fileobj=outputfile, mode='wb', compresslevel=3, mtime=0) as stream:
            shutil.copyfileobj(source, stream, 128 * 1024)

if __name__ == '__main__':
    root = Path(__file__).resolve().parent / 'dist'
    if not (root / 'index.html').is_file():
        raise SystemExit('Missing web/dist/index.html. Run npm ci and npm run build in the web directory first.')
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true')
    parser.add_argument('--lan', type=ipaddress.IPv4Address, help='Specific private LAN address for HTTPS')
    parser.add_argument('--cert', type=Path)
    parser.add_argument('--key', type=Path)
    parser.add_argument('--port', type=int, default=0)
    options = parser.parse_args()
    host = '127.0.0.1'
    if options.lan:
        if not any(options.lan in ipaddress.ip_network(net) for net in ('192.168.0.0/16','172.16.0.0/12','10.0.0.0/8')):
            parser.error('Please specify a private address of this computer')
        if not options.cert or not options.key or options.check:
            parser.error('LAN mode needs --cert and --key, without --check')
        if any(p.resolve().is_relative_to(root.resolve()) for p in (options.cert,options.key)):
            parser.error('Keep keys and certificates outside web/dist')
        if any(f.is_symlink() or f.absolute()!=f.resolve() for f in root.rglob('*')):
            parser.error('Cannot serve linked files on LAN')
        tls = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
        tls.minimum_version = ssl.TLSVersion.TLSv1_2
        tls.load_cert_chain(options.cert, options.key)
        host = str(options.lan)
    elif options.cert or options.key:
        parser.error('Certificate options require --lan')
    handler = partial(ViewerAssets, directory=str(root))
    with ThreadingHTTPServer((host, options.port), handler) as server:
        if options.lan:
            server.socket = tls.wrap_socket(server.socket, server_side=True)
        scheme = 'https' if options.lan else 'http'
        url = f'{scheme}://{host}:{server.server_port}/'
        print(f'HMS Victory   {url}\nKeep this window open while sailing. Press Ctrl+C to stop.', flush=True)
        if '--check' in sys.argv:
            from threading import Thread
            from urllib.request import urlopen
            Thread(target=server.serve_forever, daemon=True).start()
            for asset in ['index.html', 'ship/ship.glb', 'ship/solid.vox','ship/passages.vox', 'ship/ship.json', 'noise.webp']:
                with urlopen(url + asset, timeout=10) as f:
                    assert f.read() == (root / asset).read_bytes()
            server.shutdown()
        else:
            if not options.lan:
                webbrowser.open(url)
            try:
                server.serve_forever()
            except KeyboardInterrupt:
                pass
