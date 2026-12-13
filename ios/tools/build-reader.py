#!/usr/bin/env python3
"""Build Resources/Reader.html from the web release, without a network or packages."""
import base64
import hashlib
from pathlib import Path
import re
import sys

IOS = Path(__file__).resolve().parents[1]
PROJECT = IOS.parent
# The public Pages repository serves index.html from its root.
PUBLIC = (PROJECT / 'public') if (PROJECT / 'public' / 'index.html').is_file() else PROJECT
NATIVE = IOS / 'Web'
OUTPUT = IOS / 'Resources' / 'Reader.html'
MODULES = ['model', 'icons', 'books', 'diary', 'app']

IMPORT = re.compile(r'''^import\s*\{([\w, ]+)\}\s*from\s*['"]\./(\w+)\.js['"];\s*$''', re.MULTILINE)
EXPORT = re.compile(r'^export (?:function|const) (\w+)', re.MULTILINE)
ASSET = re.compile(r'\./assets/([\w.-]+\.(?:woff2|webp|svg))')
MIME = {'.woff2':'font/woff2', '.webp':'image/webp', '.svg':'image/svg+xml'}


def inline_asset(match):
    path = PUBLIC / 'assets' / match[1]
    encoded = base64.b64encode(path.read_bytes()).decode('ascii')
    return 'data:' + MIME[path.suffix] + ';base64,' + encoded


def compile_modules():
    """The shelf uses only named exports and relative named imports."""
    compiled = []
    for name in MODULES:
        source = (PUBLIC / (name + '.js')).read_text(encoding='utf-8')
        if name == 'model':
            source = source.replace('function validate(state) {', 'export function validate(state) {', 1)
        if name == 'app':
            # Match the entire, final registration. If its shape changes, review
            # the adaptation instead of silently omitting subsequent web code.
            registration = re.compile(
                r"^if \(window\.isSecureContext && 'serviceWorker' in navigator\) \{\n"
                r"  navigator\.serviceWorker\.register\('\./sw\.js'\)\.catch\(\(\) => \{\n"
                r"    notify\([^\n]+\);\n  \}\);\n\}\n?\Z", re.MULTILINE)
            source, removed = registration.subn('', source)
            if removed != 1:
                raise ValueError('Check the app.js service worker block before packaging')
            source += '\nconst {validate} = model;\n' + (NATIVE / 'native.js').read_text(encoding='utf-8')
        names = EXPORT.findall(source)
        source = IMPORT.sub(lambda m: 'const {' + m[1].strip() + '} = ' + m[2] + ';', source)
        source = re.sub(r'^export (?=(?:function|const) \w+)', '', source, flags=re.MULTILINE)
        if re.search(r'^(?:export|import)\b', source, re.MULTILINE):
            raise ValueError('Unsupported module declaration in ' + name)
        source = ASSET.sub(inline_asset, source)
        compiled.append('const ' + name + ' = (() => {\n' + source +
                        '\nreturn {' + ', '.join(names) + '};\n})();')
    return "(() => {\n'use strict';\n" + '\n'.join(compiled) + '\n})();'


def build():
    html = (PUBLIC / 'index.html').read_text(encoding='utf-8')
    script = compile_modules()
    # Content must match these exact bytes for WebKit to allow the inline script.
    digest = base64.b64encode(hashlib.sha256(script.encode('utf-8')).digest()).decode('ascii')
    policy = "default-src 'none'; script-src 'sha256-" + digest + "'; style-src 'unsafe-inline'; " + \
             "font-src data:; img-src data:; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'"
    style_files = re.findall(r'<link rel="stylesheet" href="\./([\w.-]+)">', html)
    styles = [ASSET.sub(inline_asset, (PUBLIC / file).read_text(encoding='utf-8')) for file in style_files]
    styles.append((NATIVE / 'native.css').read_text(encoding='utf-8'))
    html, removed = re.subn(r'^  <link [^>]+>\n', '', html, flags=re.MULTILINE)
    if not style_files or removed != len(style_files) + 3:
        raise ValueError('Check linked resources in index.html before packaging')
    module_script = '  <script type="module" src="./app.js"></script>'
    if html.count(module_script) != 1 or html.count('</body>') != 1:
        raise ValueError('Check the application entry point')
    html = html.replace(module_script, '  <style>\n' + '\n'.join(styles) + '\n</style>')
    html = html.replace('<meta charset="utf-8">', '<meta charset="utf-8">\n  <meta http-equiv="Content-Security-Policy" content="' + policy + '">')
    html = ASSET.sub(inline_asset, html)
    # Distribute the licenses of the embedded font subsets inside the resource.
    licenses = '\n\n'.join((PUBLIC / 'assets' / ('LICENSE-' + font + '.txt')).read_text(encoding='utf-8')
                             for font in ['inter', 'ptserif'])
    return html.replace('</body>', '<template id="font-licenses"><pre>' +
                        escape_text(licenses) + '</pre></template>\n<script>' + script + '</script>\n</body>')


def escape_text(text):
    return text.replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;')


if __name__ == '__main__':
    data = build().encode('utf-8')
    if sys.argv[1:] == ['--check']:
        if not OUTPUT.is_file() or OUTPUT.read_bytes() != data:
            sys.exit('Reader.html needs rebuilding')
    elif not sys.argv[1:]:
        OUTPUT.parent.mkdir(parents=True, exist_ok=True)
        OUTPUT.write_bytes(data)
    else:
        sys.exit('Usage: build-reader.py [--check]')
    print(f'{OUTPUT.name}: {len(data)} bytes')
