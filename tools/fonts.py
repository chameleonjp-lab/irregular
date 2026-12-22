"""機械の表示に使うドットの字を、作品で使う字だけに絞る。src/i18n/ の言葉を変えたら作り直す。
python fonts.py <書体を置いた場所>  （@fontsource/fusion-pixel-12px-proportional-{sc,tc,kr} の latin-400-normal.woff2 を sc.woff2 などの名前で置く。vt.ttf は VT323）"""
import sys, os, re
from fontTools import subset
from fontTools.ttLib import TTFont
SRC = sys.argv[1]; ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); OUT = f'{ROOT}/assets/fonts'; os.makedirs(OUT, exist_ok=True)
bad = re.search(r"WIDE = '([^']*)',\s*THIN = '([^']*)'", open(f'{ROOT}/src/ui/glitch.js').read()); common = ''.join(map(chr, range(32, 127))) + bad[1] + bad[2] + '█░　…'
for lang, src in (('zh-Hans', 'sc'), ('zh-Hant', 'tc'), ('ko', 'kr'), ('ru', 'sc')):
    text = set(open(f'{ROOT}/src/i18n/{lang}.js').read() + common) - set('\n'); f = TTFont(f'{SRC}/{src}.woff2'); have = f.getBestCmap(); print(lang, 'この書体にない字:', ''.join(sorted(c for c in text if ord(c) not in have)))
    o = subset.Options(); o.flavor = 'woff2'; o.layout_features = ['*']; o.name_IDs = ['*']; s = subset.Subsetter(o); s.populate(text=''.join(text)); s.subset(f)
    for n in f['name'].names:    # 元の書体の名前は予約されているので、絞ったものは別の名前にする
        if n.nameID in (1, 3, 4, 6, 16): n.string = f'IrregularDot-{lang}'
    f.flavor = 'woff2'; f.save(f'{OUT}/dot-{lang}.woff2'); print(lang, len(text), '字', os.path.getsize(f'{OUT}/dot-{lang}.woff2') // 1024, 'KB')
