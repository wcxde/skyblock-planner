"""Minify src/bookmarklet.js into a javascript: bookmark and write content/bookmark.json for the app's Sync page.
Needs terser: npm install terser@5 in /home/claude/tools. Usage: build_sync.py"""
import json, subprocess, urllib.parse, os
A = '/home/claude/app/'
T = '/home/claude/tools/node_modules/.bin/terser'
code = subprocess.run([T, A + 'src/bookmarklet.js', '-c', 'passes=2', '-m', '--ecma', '2020', '-f', 'ascii_only=true'],
                      capture_output=True, text=True, check=True).stdout.strip()
assert '\n' not in code
# javascript: URL. Escape only what breaks a bookmark URL: % (percent-decoding), # (fragment), spaces and quotes stay readable-safe as %20/%22
url = 'javascript:' + urllib.parse.quote(code, safe="!$&'()*+,-./:;=?@_~[]{}<>|^`\\")
for bad in ('—', '–'):
    assert bad not in code, 'dash in bookmark'
json.dump({'v': 1, 'bytes': len(url), 'url': url}, open(A + 'content/bookmark.json', 'w'))
open(A + 'build/bookmark.min.js', 'w').write(code)
print('minified', len(code), 'url', len(url))
