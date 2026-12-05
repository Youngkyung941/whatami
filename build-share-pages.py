# -*- coding: utf-8 -*-
"""Build static share pages for whatami.kr test results.

Reads RESULTS / ELEMENTS from the 12 test pages and generates
hosting/share/<slug>-<key>.html (+ '-d' variant with the default OG image).

- mascot variant  : OG image = images/mascot-og.jpg (1200x630)
- -d variant       : OG image = images/og-default.jpg (1200x630)
- tarot            : one page (share/tarot.html), result via ?cards=&rev= (85,184 combos)
- saju             : 5 pages (saju-mok/hwa/to/geum/su), birth date via ?bd=YYYYMMDD
- share pages are noindex redirect pages (JS redirect + fallback button).
  No meta-refresh: KakaoTalk must read THIS page's OG tags, not the target's.

Usage: python3 build-share-pages.py   (run from hosting/ or anywhere; paths absolute)
No deploy. Re-run after test content changes.
"""
import re, os, json, html
from datetime import datetime

HOST = os.environ.get('WHATAMI_HOST') or (os.path.dirname(os.path.abspath(__file__)) + '/')
SHARE_DIR = HOST + 'share/'
SITE = 'https://whatami.kr'
MASCOT_OG = SITE + '/images/mascot-og.jpg'
DEFAULT_OG = SITE + '/images/og-default.jpg'

# file -> (slug, test display name, test page path for redirect)
TESTS = [
    ('index',      'mbti',        'MBTI 연애 테스트', '/'),
    ('crush',      'crush',       '짝사랑 테스트', '/crush.html'),
    ('university', 'university',  '내가 갈 수 있는 대학 테스트', '/university.html'),
    ('dream',      'dream',       '꿈을 이룰 수 있을까 테스트', '/dream.html'),
    ('salary',     'salary',      '성인되면 얼마 벌까 테스트', '/salary.html'),
    ('blood-type', 'blood-type',  '혈액형 성격 테스트', '/blood-type.html'),
    ('dating',     'dating',      '이 남자, 연애할 생각 있을까 테스트', '/dating.html'),
    ('reunion',    'reunion',     '재회 가능성 테스트', '/reunion.html'),
    ('gaslighting','gaslighting', '가스라이팅 구별 테스트', '/gaslighting.html'),
    ('marriage',   'marriage',    '이 남자, 결혼 생각 있을까 테스트', '/marriage.html'),
    ('attachment', 'attachment',  '애착유형 테스트', '/attachment.html'),
    ('kkondae',    'kkondae',     '꼰대테스트', '/kkondae.html'),
]

SAJU_ROMAN = {'목': 'mok', '화': 'hwa', '토': 'to', '금': 'geum', '수': 'su'}

PAGE_TEMPLATE = """<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="color-scheme" content="dark">
<meta name="supported-color-schemes" content="light">
<meta name="robots" content="noindex">
<title>{title} | whatami.kr</title>
<meta property="og:type" content="website">
<meta property="og:site_name" content="whatami.kr">
<meta property="og:locale" content="ko_KR">
<meta property="og:url" content="{share_url}">
<meta property="og:title" content="{title}">
<meta property="og:description" content="{desc}">
<meta property="og:image" content="{og_image}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="{title}">
<meta name="twitter:description" content="{desc}">
<meta name="twitter:image" content="{og_image}">
<style>
  :root,html{{color-scheme:dark}}
  *,*::before,*::after{{box-sizing:border-box}}
  html,body{{max-width:100%;overflow-x:clip}}
  body{{margin:0;background-color:#12141f;font-family:Pretendard,-apple-system,'Segoe UI',sans-serif;color:#efe4cb;display:grid;place-items:center;min-height:100vh;padding:20px;box-sizing:border-box}}
  .card{{max-width:520px;width:100%;background-color:#1a1d2b;border:1px solid rgba(201,164,92,.35);border-radius:6px;padding:24px;text-align:center;box-shadow:0 12px 26px rgba(0,0,0,.45)}}
  .card img{{width:100%;max-width:100%;border-radius:4px;display:block}}
  h1{{font-size:20px;line-height:1.5;margin:18px 0 8px;overflow-wrap:anywhere;color:#f4e8cc}}
  p{{font-size:15px;line-height:1.7;color:#c8bda3;margin:0 0 18px}}
  .btn{{display:inline-block;max-width:100%;background-color:#e2b866;color:#1d1a14;font-weight:800;font-size:16px;padding:14px 28px;border-radius:4px;text-decoration:none}}
  .sub{{font-size:12.5px;color:#a99f88;margin:16px 0 0}}
</style>
</head>
<body>
<main class="card">
  <img src="{og_image}" alt="whatami.kr">
  <h1>{title}</h1>
  <p>{desc}</p>
  <a class="btn" id="go" href="{target_href}">결과 보러 가기 &rarr;</a>
  <p class="sub">whatami.kr — 해몽이네 심야 연애 상담소</p>
</main>
<script>
{redirect_js}
</script>
</body>
</html>
"""

def esc(s):
    return html.escape(s, quote=True)

def parse_results(fname):
    """Return list of (key, nick, one) from a question-test file."""
    src = open(HOST + fname + '.html', encoding='utf-8').read()
    m = re.search(r'var RESULTS\s*=\s*\{', src)
    assert m, fname + ': RESULTS not found'
    seg = src[m.start():m.start() + 90000]
    # attachment / kkondae keep RESULTS as one-line JSON: var RESULTS = {"secure": {...}, ...};
    line0 = seg.split('\n', 1)[0]
    jm = re.match(r'var RESULTS\s*=\s*(\{.*\});?\s*$', line0)
    if jm:
        data = json.loads(jm.group(1))
        return [(k, v['nick'], v['one']) for k, v in data.items()]
    out = []
    for line in seg.split('\n'):
        mm = re.match(r'\s{2}([A-Za-z0-9_\-]+):\{', line)
        if not mm:
            continue
        key = mm.group(1)
        if key == 'ENTP2':
            continue  # deleted at runtime: `delete RESULTS.ENTP2;`
        nick = re.search(r'nick:"((?:[^"\\]|\\.)*)"', line)
        one = re.search(r'(?<![\w])one:"((?:[^"\\]|\\.)*)"', line)
        assert nick and one, f'{fname}:{key} nick/one not found'
        out.append((key, nick.group(1), one.group(1)))
    assert out, fname + ': no results parsed'
    return out

def parse_saju():
    src = open(HOST + 'saju.html', encoding='utf-8').read()
    out = []
    for el in ['목', '화', '토', '금', '수']:
        m = re.search(r'"' + el + r'":\{nick:"((?:[^"\\]|\\.)*)",desc:"((?:[^"\\]|\\.)*)"', src)
        assert m, 'saju:' + el + ' not found'
        out.append((el, m.group(1), m.group(2)))
    return out

def write_page(path, title, desc, share_url, og_image, target_href, redirect_js):
    content = PAGE_TEMPLATE.format(
        title=esc(title), desc=esc(desc), share_url=esc(share_url),
        og_image=esc(og_image), target_href=esc(target_href), redirect_js=redirect_js)
    with open(path, 'w', encoding='utf-8') as f:
        f.write(content)

def main():
    os.makedirs(SHARE_DIR, exist_ok=True)
    log = []
    count = 0
    manifest = {'generated_at': datetime.now().isoformat(timespec='seconds'),
                'thumb_mascot': MASCOT_OG, 'thumb_default': DEFAULT_OG, 'pages': []}

    def emit(slug_file, title, desc, target_href, redirect_js):
        nonlocal count
        for suffix, og in [('', MASCOT_OG), ('-d', DEFAULT_OG)]:
            # share filenames are always lowercase (Netlify 301s uppercase
            # pretty URLs to lowercase); the ?r= key in target_href stays
            # uppercase — only the file name is lowercased.
            fname = (slug_file + suffix + '.html').lower()
            share_url = SITE + '/share/' + fname
            write_page(SHARE_DIR + fname, title, desc, share_url, og, target_href, redirect_js)
            manifest['pages'].append({'file': 'share/' + fname, 'og_image': og, 'target': target_href})
            count += 1
        log.append(f'{slug_file}: {title} | {desc}')

    # --- 10 question tests ---
    for fname, slug, test_name, page in TESTS:
        for key, nick, one in parse_results(fname):
            title = f'내 {test_name} 결과는 "{nick}"'
            desc = one + ' 너도 테스트해봐!'
            target = f'{SITE}{page}?r={key}'
            emit(f'{slug}-{key}', title, desc, target,
                 f'location.replace({json.dumps(target, ensure_ascii=False)});')

    # --- saju: 5 elements (birth date forwarded via ?bd=) ---
    for el, nick, sdesc in parse_saju():
        roman = SAJU_ROMAN[el]
        title = f'내 사주 한 줄 풀이 — {el}의 기운 "{nick}"'
        desc = sdesc + ' 너도 테스트해봐!'
        target_base = SITE + '/saju.html'
        emit(f'saju-{roman}', title, desc, target_base,
             f'location.replace({json.dumps(target_base, ensure_ascii=False)} + location.search);')

    # --- tarot: single page, combos via ?cards=&rev= ---
    emit('tarot', '오늘의 타로 3장 🃏 | 타로 오늘의 운세',
         '오늘 뽑은 타로 3장의 운세를 확인해보세요. 연애운·금전운·행운을 한 번에!',
         SITE + '/tarot.html',
         f'location.replace({json.dumps(SITE + "/tarot.html", ensure_ascii=False)} + location.search);')

    with open(HOST + 'share-config.json', 'w', encoding='utf-8') as f:
        json.dump(manifest, f, ensure_ascii=False, indent=2)

    with open(os.path.join(os.environ.get('TEMP', '/tmp'), 'share-pages-log.txt'), 'w', encoding='utf-8') as f:
        f.write('\n'.join(log))
    print(f'generated {count} share pages in {SHARE_DIR}')
    print(f'manifest: {HOST}share-config.json ({len(manifest["pages"])} entries)')
    print('OG log written')

if __name__ == '__main__':
    main()
