"""ファイルごとに「中身から作った印」を付ける。中身が変わったファイルだけ印が変わるので、端末に残った古いファイルと新しいファイルが混ざらない。
css/ src/ vendor/ assets/ のどれかを変えたら、最後に実行する。 python tools/stamp.py （--check を付けると、付け忘れを調べるだけ）
  assets/ の印 → src/versions.js（src/config.js の asset() が使う）と css の url()
  src/ と vendor/ の印 → index.html の importmap と modulepreload（#rest の中も）
  読み込みの%の合計 → index.html の loading.all"""
import sys, re, json, hashlib
from pathlib import Path
R = Path(__file__).resolve().parent.parent; CHECK = '--check' in sys.argv; bad = []
h = lambda b: hashlib.sha256(b).hexdigest()[:8]
def put(p, s):
    f = R / p
    if f.exists() and f.read_text() == s: return
    bad.append(p); CHECK or f.write_text(s)
A = {str(f.relative_to(R)): f for d in ('sounds', 'models', 'textures', 'video', 'images') for f in sorted((R / 'assets' / d).iterdir())}
ver = {k: h(f.read_bytes()) for k, f in A.items()}
put('src/versions.js', '// tools/stamp.py が作る。手で直さない\n// prettier-ignore\nexport const VER = ' + json.dumps(ver, indent=1) + ';\n')
css = re.sub(r'url\((\.\./assets/[^)?]+)(\?v=\w+)?\)', lambda m: f"url({m[1]}?v={h((R / 'css' / m[1]).resolve().read_bytes())})", (R / 'css/style.css').read_text()); put('css/style.css', css)
JS = [f for d in ('src', 'vendor') for f in sorted((R / d).rglob('*.js'))]; name = lambda f: str(f.relative_to(R))
js = {name(f): h(f.read_bytes()) for f in JS}
# 最初に要るプログラム。ほかの言語と、その改行の決まりは、選ばれた時に読む
need = [n for n in js if not re.match(r'src/i18n/(?!(ja|text|phrase)\.js)|vendor/budoux/(?!parser)', n)]
first = {'title'} | {n for n in re.search(r"NAMES =\s*'([^']+)'", (R / 'src/core/audio.js').read_text())[1].split()} | {'hall', 'hall2'}
late = re.compile(re.search(r'LATE = /(.+?)/,', (R / 'src/core/audio.js').read_text())[1])
total = sum((R / n).stat().st_size for n in need) + sum(f.stat().st_size for k, f in A.items() if '/models/' in k or '/textures/' in k or ('/sounds/' in k and f.stem in first and not late.search(f.stem)))
t = (R / 'index.html').read_text()
m = {'three': f"./vendor/three.module.js?v={js['vendor/three.module.js']}"} | {f'./{n}': f'./{n}?v={v}' for n, v in js.items()}
t = re.sub(r'<script type="importmap">.*?</script>', lambda _: '<script type="importmap">' + json.dumps({'imports': m}, separators=(',', ':')) + '</script>', t, flags=re.S)
t = re.sub(r'(<link rel="modulepreload"[^>]*>\n?)+', '', t)
# 曲を鳴らすのに要る物だけを head に、残りは #rest に入れる。#rest は、題名の曲が届いた後に src/boot.js が読む
FAST = ['src/boot.js', 'src/core/sound.js', 'src/core/audio.js', 'src/core/net.js', 'src/config.js', 'src/versions.js']; TEXT = ['src/i18n/text.js', 'src/i18n/ja.js', 'src/i18n/phrase.js', 'vendor/budoux/parser.js']
link = lambda l, a='': ''.join(f'<link rel="modulepreload" href="{n}?v={js[n]}"{a}>\n' for n in l)
t = t.replace('</script>\n</head>', '</script>\n' + link(FAST) + link(TEXT, ' fetchpriority="low"') + '</head>', 1)
t = t.replace('<template id="rest">\n', '<template id="rest">\n' + link(n for n in need if n not in FAST + TEXT), 1)
t = re.sub(r'(<script type="module" src=")(src/\w+\.js)(\?v=\w+)?"', lambda q: f'{q[1]}{q[2]}?v={js[q[2]]}"', t)
t = re.sub(r'(href="css/style\.css)(\?v=\w+)?"', f'\\1?v={h(css.encode())}"', t)
t = re.sub(r"(fetch\('assets/sounds/title\.mp3)(\?v=\w+)?'", f"\\1?v={ver['assets/sounds/title.mp3']}'", t)
t = re.sub(r'all: \d+', f'all: {total}', t); put('index.html', t)
assert t.count('modulepreload') == len(need), 'modulepreload を入れる所（</script> の次の </head> と、#rest）が見つからない'
print(('付け直しが要る: ' if CHECK else '付け直した: ') + (', '.join(bad) or 'なし'), '/ 最初に読む量', round(total / 1e6, 1), 'MB'); sys.exit(bool(CHECK and bad))
