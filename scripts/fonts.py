#!/usr/bin/env python3
"""Build the game's web fonts from the full font files, cut down to the characters the game can show.

The game used to load its fonts from Google's servers. They are now part of the build: subsets of
Noto Sans SC and Noto Sans JP (variable, weights 400-900), Barlow Condensed (500, 600, 700) and DotGothic16,
holding every character that appears anywhere in the game's source (all its text and all the parts its names
are made from) and nothing else. Run it again after adding text with new characters; `--check` only reports
characters the fonts do not have yet. It also writes public/fonts/chars.txt, which npm run check compares
with the source (no Python needed there).

    pip install fonttools brotli
    python3 scripts/fonts.py --src <dir with the full .ttf files>      # writes public/fonts/*.woff2
    python3 scripts/fonts.py --check

The full files are the ones published at github.com/google/fonts (ofl/notosanssc, ofl/notosansjp,
ofl/barlowcondensed, ofl/dotgothic16), under the SIL Open Font License 1.1 (public/fonts/OFL-*.txt).
"""
import glob, os, sys, io
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'public', 'fonts')

def used_chars():
    files = glob.glob(os.path.join(ROOT, 'src', 'game', '**', '*.js'), recursive=True) + [os.path.join(ROOT, 'index.html'), os.path.join(ROOT, 'src', 'main.js')]
    s = set()
    for f in files:
        s |= set(open(f, encoding='utf-8').read())
    s |= set(chr(c) for c in range(0x20, 0x7f))           # all of printable ASCII
    s |= set('·×−–—…“”‘’、。，：；！？（）「」【】〜～　')  # punctuation that text may be built with
    return {c for c in s if c >= ' ' and c != '\x7f'}

# what each font is for: the LED face shows numbers, the clock and short Latin; Barlow shows numbers and Latin
LED_EXTRA = set('第年月日目时分秒万亿℃%:+-−.,/×')
def wanted(name, chars):
    if name.startswith('Barlow'): return {c for c in chars if ord(c) < 0x2200}
    if name.startswith('DotGothic'): return {c for c in chars if ord(c) < 0x2200} | LED_EXTRA
    return chars

FONTS = [  # (output name, source file, variable weight range or None)
    ('NotoSansSC', 'NotoSansSC[wght].ttf', (400, 900)),
    ('NotoSansJP', 'NotoSansJP[wght].ttf', (400, 900)),
    ('BarlowCondensed-500', 'BarlowCondensed-Medium.ttf', None),
    ('BarlowCondensed-600', 'BarlowCondensed-SemiBold.ttf', None),
    ('BarlowCondensed-700', 'BarlowCondensed-Bold.ttf', None),
    ('DotGothic16', 'DotGothic16-Regular.ttf', None),
]

def build(src):
    from fontTools.ttLib import TTFont
    from fontTools.subset import Subsetter, Options
    from fontTools.varLib import instancer
    chars = used_chars(); os.makedirs(OUT, exist_ok=True)
    open(os.path.join(OUT, 'chars.txt'), 'w', encoding='utf-8').write(''.join(sorted(c for c in chars if ord(c) >= 0x80)) + '\n')
    for name, fn, wr in FONTS:
        f = TTFont(os.path.join(src, fn), lazy=False)
        if wr and 'fvar' in f:
            f = instancer.instantiateVariableFont(f, {'wght': wr}); b = io.BytesIO(); f.save(b); b.seek(0); f = TTFont(b, lazy=False)      # read back whole before subsetting
        o = Options(); o.flavor = 'woff2'; o.layout_features = ['*']; o.name_IDs = ['*']; o.notdef_outline = True; o.hinting = False
        sub = Subsetter(o); sub.populate(unicodes=[ord(c) for c in wanted(name, chars)]); sub.subset(f)
        f.flavor = 'woff2'; p = os.path.join(OUT, name + '.woff2'); f.save(p)
        print(f'{name:22s} {os.path.getsize(p)/1024:8.0f} KB  {len(wanted(name, chars))} characters')

def check():
    from fontTools.ttLib import TTFont
    chars = used_chars(); missing = {}
    for name, fn, wr in FONTS:
        if name != 'NotoSansSC': continue      # the Japanese font has no simplified Chinese characters, which only Chinese text uses: that is expected
        p = os.path.join(OUT, name + '.woff2')
        if not os.path.exists(p): print('missing font file', p); return 1
        cmap = TTFont(p).getBestCmap()
        m = sorted(c for c in wanted(name, chars) if ord(c) not in cmap and not c.isspace() and ord(c) >= 0x80)
        if m: missing[name] = m
    for n, m in missing.items(): print(f'{n}: {len(m)} characters not in the font yet: {"".join(m[:60])}  (run python3 scripts/fonts.py --src …)')
    return 0      # a warning, not a failure: the browser falls back to the system's font for these

if __name__ == '__main__':
    if '--check' in sys.argv: sys.exit(check())
    src = sys.argv[sys.argv.index('--src') + 1] if '--src' in sys.argv else '.'
    build(src)
