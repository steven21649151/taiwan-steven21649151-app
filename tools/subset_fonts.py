#!/usr/bin/env python3
"""重新產生這個 App 用的字型子集（全部 SIL OFL 1.1，來源是 npm 的 @fontsource 套件）。

資料或畫面文字有新字時跑一次：
    pip install fonttools brotli
    mkdir -p /tmp/fontsrc && cd /tmp/fontsrc
    npm pack @fontsource/noto-sans-tc @fontsource/noto-sans-jp @fontsource/lxgw-wenkai-tc @fontsource/outfit @fontsource/noto-serif-tc
    for p in noto-sans-tc noto-sans-jp lxgw-wenkai-tc outfit noto-serif-tc; do mkdir -p $p && tar xzf fontsource-$p-*.tgz -C $p; done
    python tools/subset_fonts.py

輸出：
    fonts/noto-sans-tc-400.woff2、noto-sans-tc-700.woff2  內文（只含 App 用到的字，使用者自己打的字回落到系統黑體）
    fonts/noto-sans-jp-400.woff2、noto-sans-jp-700.woff2  TC 版沒有的字從 JP 版補
    fonts/wenkai-tc-*-core.woff2                          標題、分頁、對話框真的會顯示的字（開 App 就載，每個約 0.2 MB）
    fonts/wenkai-tc-*-ext.woff2                           其餘 Big5 常用字（手帳疊字用；畫面上出現 core 沒有的字才會載，每個約 1.5 MB）
    css/fonts.css                                         文楷四個檔和 noto-sans-jp 的 @font-face（unicode-range 由這支程式產生，不要手改）
    fonts/outfit-500.woff2、outfit-600.woff2、outfit-700.woff2  數字、時間、金額（拉丁子集）
    fonts/noto-serif-tc-600.woff2、noto-serif-tc-700.woff2  明朝體：只給每日大卡片標題、頂部「台灣三日」、時段短冊（只含這幾處的字）
"""
import glob, json, os, re, sys
from concurrent.futures import ProcessPoolExecutor
from fontTools.ttLib import TTFont
from fontTools import subset
from fontTools.merge import Merger

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = '/tmp/fontsrc'


def app_chars():
    chars = set()
    for f in glob.glob(REPO + '/data/*.json') + glob.glob(REPO + '/js/**/*.js', recursive=True) + [REPO + '/index.html']:
        chars |= set(open(f, encoding='utf-8').read())
    chars |= set('０１２３４５６７８９（）【】「」『』、。，．・…—–～！？：；／＋－×·%°$')
    chars |= set(chr(c) for c in range(0x20, 0x7f))
    return {c for c in chars if ord(c) >= 0x20}


def serif_chars():
    """明朝體只用在三個地方：每日標題（一般版＋雨天版）、頂部「台灣三日」、時段短冊（早・午・下午・晚）。"""
    chars = set('台灣三日早午下晚')
    for name in ('days.json', 'days_rain.json'):
        data = json.load(open(f'{REPO}/data/{name}', encoding='utf-8'))
        days = data['days'] if isinstance(data, dict) else data
        for d in days:
            chars |= set(d.get('title') or '')
    chars |= set(chr(c) for c in range(0x20, 0x7f))
    chars |= set('·・×＋、，（）「」…—–')
    return {ord(c) for c in chars if ord(c) >= 0x20}


def strip_comments(js):
    js = re.sub(r'/\*.*?\*/', '', js, flags=re.S)
    return re.sub(r'(^|\s)//.*$', '', js, flags=re.M)


def wenkai_core_chars():
    """文楷真的會用到的字：介面文字（js、index.html）＋資料裡會當標題的欄位。
    漏掉的字不會壞，只是那個字第一次出現時會多載 ext 檔。"""
    chars = set()
    for f in glob.glob(REPO + '/js/**/*.js', recursive=True):
        chars |= set(strip_comments(open(f, encoding='utf-8').read()))
    chars |= set(open(REPO + '/index.html', encoding='utf-8').read())
    load = lambda name: json.load(open(f'{REPO}/data/{name}.json', encoding='utf-8'))
    for name in ('days', 'days_rain'):
        for d in load(name)['days']:
            for k in ('title', 'summary', 'kanji', 'weekday'):
                chars |= set(str(d.get(k) or ''))
    for sp in load('spots')['spots']:
        for k in ('nameZh', 'name', 'reading'):
            chars |= set(str(sp.get(k) or ''))
        story = sp.get('story') if isinstance(sp.get('story'), dict) else {}
        chars |= set(story.get('title') or '')
        for sec in story.get('sections') or []:
            chars |= set(sec.get('h') or '')
    for t in load('tips')['tips']:
        chars |= set(t.get('title') or '')
    for g in load('guides')['guides']:
        chars |= set(g.get('title') or '') | set(g.get('lead') or '')
        for st in g.get('steps') or []:
            chars |= set((st.get('h') or '') if isinstance(st, dict) else str(st))
    for g in load('packing')['groups']:
        chars |= set(g.get('label') or '')
    for leg in load('rest')['legs']:
        chars |= set(leg['title'])
    chars |= set('，。、：；！？「」『』（）·—–…～％')
    return {ord(c) for c in chars if ord(c) >= 0x20}


def unicode_range(cps):
    out, run = [], []
    for cp in sorted(cps):
        if run and cp == run[-1] + 1:
            run.append(cp)
            continue
        if run:
            out.append(run)
        run = [cp]
    out.append(run)
    return ','.join(f'U+{r[0]:X}' if len(r) == 1 else f'U+{r[0]:X}-{r[-1]:X}' for r in out)


# ext 只負責漢字、假名、全形符號：畫面上的 emoji（會換成 SVG）兩份都沒有，不要為了它去載 1.5 MB
EXT_RANGE = 'U+3000-30FF,U+3400-9FFF,U+F900-FAFF,U+FF00-FFEF'


def jp_only(app):
    """App 用到、但 Noto Sans TC 沒有的字。"""
    have = set(TTFont(f'{REPO}/fonts/noto-sans-tc-400.woff2').getBestCmap())
    return {c for c in app if 0x3400 <= c <= 0x9FFF and c not in have}


def write_fonts_css(core, jp):
    core = core & set(TTFont(f'{REPO}/fonts/wenkai-tc-400-core.woff2').getBestCmap())
    rng = unicode_range(core)
    face = lambda w, part, extra='': (
        f"@font-face {{ font-family: 'WenKaiTC'; font-weight: {w}; font-style: normal; font-display: swap; "
        f"src: url('../fonts/wenkai-tc-{w}-{part}.woff2') format('woff2');{extra} }}\n")
    css = ('/* 由 tools/subset_fonts.py 產生，不要手改。\n'
           '   霞鶩文楷拆成兩份：core＝畫面上真的會用到的字，開 App 就載；ext＝其餘常用字，出現 core 沒有的字才載（例如手帳疊字）。\n'
           '   後面宣告的優先，所以 ext 寫前面、core 寫後面。 */\n')
    for w in ('400', '700'):
        css += face(w, 'ext', f' unicode-range: {EXT_RANGE};') + face(w, 'core', f' unicode-range: {rng};')
    css += '/* 內文補字：Noto Sans TC 沒有的字從 JP 版補 */\n'
    for w in ('400', '700'):
        css += (f"@font-face {{ font-family: 'NotoSansJPLocal'; font-weight: {w}; font-style: normal; font-display: swap; "
                f"src: url('../fonts/noto-sans-jp-{w}.woff2') format('woff2'); unicode-range: {unicode_range(jp)}; }}\n")
    open(f'{REPO}/css/fonts.css', 'w', encoding='utf-8').write(css)
    print('css/fonts.css', round(len(css) / 1024, 1), 'KB', len(core), 'core chars')


def big5_common():
    chars = set()
    for lead in range(0xA4, 0xC7):
        for trail in list(range(0x40, 0x7F)) + list(range(0xA1, 0xFF)):
            code = (lead << 8) | trail
            if 0xA440 <= code <= 0xC67E:
                try:
                    chars.add(bytes([lead, trail]).decode('big5'))
                except UnicodeDecodeError:
                    pass
    chars |= set(chr(c) for c in range(0x3000, 0x30FF + 1))
    chars |= set(chr(c) for c in range(0xFF00, 0xFFEF + 1))
    return chars


def css_chunks(css_path):
    css = open(css_path, encoding='utf-8').read()
    out = []
    for block in re.findall(r'@font-face\s*{(.*?)}', css, re.S):
        m = re.search(r'files/([^)"\']+\.woff2)', block)
        r = re.search(r'unicode-range:\s*([^;]+);', block)
        if not m or not r:
            continue
        rs = []
        for part in r.group(1).split(','):
            part = part.strip().replace('U+', '')
            if '-' in part:
                a, b = part.split('-')
                rs.append((int(a, 16), int(b, 16)))
            else:
                rs.append((int(part, 16), int(part, 16)))
        out.append((m.group(1), rs))
    return out


def build(pkg, weight, cps, dest):
    base = f'{SRC}/{pkg}/package'
    files = [fn for fn, rs in css_chunks(f'{base}/{weight}.css')
             if any(a <= cp <= b for cp in cps for a, b in rs)]
    tmp = []
    for i, fn in enumerate(files):
        f = TTFont(f'{base}/files/{fn}')
        opts = subset.Options()
        opts.layout_features = ['kern', 'liga', 'ccmp', 'locl', 'mark', 'mkmk', 'palt', 'tnum']
        opts.notdef_outline = True
        opts.name_IDs = ['*']
        opts.hinting = False
        s = subset.Subsetter(opts)
        s.populate(unicodes=cps)
        s.subset(f)
        f.flavor = None
        p = f'{SRC}/tmp_{os.path.basename(dest)}_{i}.ttf'
        f.save(p)
        tmp.append(p)
    if len(tmp) == 1:
        font = TTFont(tmp[0])
    else:
        font = Merger().merge(tmp)
    font.flavor = 'woff2'
    font.save(dest)
    for p in tmp:
        os.remove(p)
    print(dest, len(files), 'chunks', round(os.path.getsize(dest) / 1024), 'KB')


def main():
    """全部重做：python tools/subset_fonts.py；只重做一種：後面加檔名開頭，例如 wenkai、yuji、noto-sans"""
    only = tuple(sys.argv[1:])
    app = {ord(c) for c in app_chars()}
    wk = app | {ord(c) for c in big5_common()}
    core = wenkai_core_chars() & wk
    latin = {c for c in range(0x20, 0x7f)} | {ord(c) for c in '·–—…°×'}
    serif = serif_chars()
    jobs = []
    for w in ('400', '700'):
        jobs += [('noto-sans-tc', w, app, f'noto-sans-tc-{w}'),
                 ('lxgw-wenkai-tc', w, core, f'wenkai-tc-{w}-core'),
                 ('lxgw-wenkai-tc', w, wk - core, f'wenkai-tc-{w}-ext')]
    jobs += [('outfit', w, latin, f'outfit-{w}') for w in ('500', '600', '700')]
    jobs += [('noto-serif-tc', w, serif, f'noto-serif-tc-{w}') for w in ('600', '700')]
    jobs = [j for j in jobs if not only or j[3].startswith(only)]
    with ProcessPoolExecutor(max_workers=min(4, os.cpu_count() or 1)) as pool:
        for r in [pool.submit(build, pkg, w, cps, f'{REPO}/fonts/{name}.woff2') for pkg, w, cps, name in jobs]:
            r.result()
    jp = jp_only(app)
    if not only or any('noto-sans-tc'.startswith(o) for o in only):
        for w in ('400', '700'):
            build('noto-sans-jp', w, jp, f'{REPO}/fonts/noto-sans-jp-{w}.woff2')
    write_fonts_css(core, jp)


if __name__ == '__main__':
    main()
