# -*- coding: utf-8 -*-
"""페이지별 공유 썸네일(og:image, 1200x630) — 디자인 A「해몽이네 심야 연애 상담소」.

밤 바탕 + 금색 두 줄 테두리 + 크림색 달 + 캐릭터 스티커 + 명조 제목(금색 강조, 빨간 펜 밑줄).

  python tools/make_og.py                        # 썸네일 전부 다시 만들기
  python tools/make_og.py --only profile,reply   # 몇 장만
  python tools/make_og.py --out D:/미리보기       # 다른 폴더에 만들어 보기 (사이트 그림은 그대로)
  python tools/make_og.py --meta                 # 각 페이지 <head>에 og:image 메타 태그만 반영 (그림은 그대로)

그림: images/og/<페이지>.jpg, images/og-default.jpg(안내 페이지·공유 '기본 카드'), images/mascot-og.jpg(공유 '마스코트').
파일 이름이 그대로라 HTML은 안 바꿔도 된다. 다만 카카오톡·페이스북은 썸네일을 캐시하니,
배포 뒤 카카오 공유 디버거(developers.kakao.com/tool/debugger/sharing)에서 주소별로 캐시를 지워야 새 그림이 보인다.
Edge headless로 HTML을 찍어서 만든다. 글꼴(Noto Serif KR·Pretendard)은 인터넷에서 받아 온다.
"""
import argparse, html, pathlib, re, shutil, subprocess, tempfile
import numpy as np
from PIL import Image
from scipy import ndimage

ROOT = pathlib.Path(__file__).resolve().parent.parent
OG_DIR = ROOT / "images" / "og"
EDGE = r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
SITE = "https://whatami.kr"

# 캐릭터 그림 (tools/og_src = 고해상도, images = 사이트용 작은 그림)
C = {
    "haemong": "tools/og_src/haemong.png",        # 해몽이 기본
    "heart": "tools/og_src/haemong_heart.png",    # 해몽이 하트
    "wave": "tools/og_src/haemong_wave.png",      # 해몽이 손인사
    "dosa": "tools/og_src/dosa.png",              # 해몽이 도사(갓)
    "homong": "tools/og_src/homong.png",          # 호몽이
    "tiger": "tools/og_src/tiger.png",            # 줄몽이
    "phone": "images/char-haemongi-hi.webp",      # 해몽이 카드 든 모습 (홈 그림)
    "mongsil": "images/char-mongsil.png",
    "secret": "images/char-secret-mongsil.png",
    "check": "images/char-pudingi.png",           # 체크몽이
    "vitamin": "images/char-haemongi-vitamin-face.png",
    "shh": "images/char-haemongi-shh.png",
}

# 페이지: (제목, 한 줄, 캐릭터[, 제목 글씨 크기])
# 제목의 <em>은 금색 + 빨간 펜 밑줄. 의약 표현(처방·진단·약·치료)은 쓰지 않는다.
PAGES = {
    # AI 도구
    "index":            ("읽씹·밀당·권태기,<br><em>사주로</em> 풀어 줄게", "보낼 카톡까지 10초면 끝", "dosa"),
    "reply":            ("곤란한 카톡,<br><em>답장</em> 써줄게", "상황만 고르면 세 가지 톤으로", "phone"),
    "noreply":          ("답장이 없을 때<br><em>보낼 한 마디</em>", "읽씹·안읽씹, 며칠째 조용할 때", "shh"),
    # 돋보기·땀 해몽이 그림은 흰 가운이라 의사처럼 보여서 썸네일에는 안 쓴다
    "xray":             ("그 사람<br>속마음 <em>X-RAY</em>", "생년월일로 보는 그 사람 머릿속", "homong"),
    "birthday":         ("생일 축하 메시지,<br><em>대신</em> 써줄게", "친구·연인·가족, 사이에 맞게", "heart"),
    "comfort":          ("위로가 필요한<br><em>그 사람</em>에게", "뭐라고 할지 모를 때 건네는 한 마디", "mongsil"),
    "decline":          ("<em>정중하게</em><br>거절하기", "사이는 지키고 부탁은 거절하고", "check"),
    "everyday":         ("일상 카톡,<br><em>대신</em> 써줄게", "아침 인사부터 잘 자까지, 자연스럽게", "haemong"),
    "letter":           ("연인에게<br><em>편지</em> 써줄게", "말로 못 한 고백·사과·고마움", "mongsil"),
    "reunion-letter":   ("<em>재회 편지</em>,<br>대신 써줄게", "다시 전하고 싶은 마음, 담담하게", "mongsil"),
    "reconnect":        ("오랜만에<br><em>연락</em>하기", "어색하지 않은 첫 마디", "wave"),
    "profile":          ("사주로 쓰는<br><em>소개글</em>", "소개팅·데이팅 앱 프로필, 나답게", "heart"),
    "selfintro":        ("자기소개서,<br><em>기깔나게</em>", "흔한 표현 빼고 내 장면으로", "check"),
    # 테스트 · 가이드 · 운세
    "attachment":       ("<em>애착유형</em><br>테스트", "연애할 때 나는 어떤 스타일일까", "mongsil"),
    "blood-type":       ("<em>혈액형</em><br>성격 테스트", "A·B·O·AB, 내 연애 성향은?", "check"),
    "blood-type-guide": ("혈액형으로 보는<br><em>나와 연애</em>", "혈액형별 성격·연애 스타일 정리", "check"),
    "crush":            ("<em>짝사랑</em><br>테스트", "내 짝꿍도 나를 좋아할까?", "heart"),
    "dating":           ("이 남자,<br>연애할 생각<br><em>있을까?</em>", "말 말고 행동으로 보는 진심", "homong", 70),
    "marriage":         ("이 남자,<br>결혼 생각<br><em>있을까?</em>", "희망고문인지 진심인지 체크", "homong", 70),
    "reunion":          ("<em>재회</em> 가능성<br>테스트", "우리, 다시 만날 수 있을까?", "mongsil"),
    "gaslighting":      ("<em>가스라이팅</em><br>구별 테스트", "이 사람, 나를 조종하고 있을까?", "secret"),
    "gaslighting-guide":("<em>가스라이팅</em><br>구별 가이드", "신호 10가지와 대처법 한눈에", "secret"),
    "kkondae":          ("<em>꼰대</em><br>테스트", "나도 혹시 꼰대일까?", "check"),
    "dream":            ("꿈을 이룰 수<br><em>있을까?</em>", "지금 나의 꿈 실현 지수", "vitamin"),
    "salary":           ("성인 되면<br><em>얼마</em> 벌까?", "재미로 보는 미래 연봉", "vitamin"),
    "university":       ("내가 갈 수 있는<br><em>대학</em>은?", "공부 습관으로 보는 대학 스타일", "check"),
    "types":            ("MBTI 연애 유형<br><em>16가지</em>", "유형별 연애 사용설명서", "haemong"),
    "saju":             ("만세력으로 뽑은<br>내 <em>사주팔자</em>", "일간·오행·오늘의 일진까지", "dosa"),
    "today":            ("오늘의<br><em>운세</em>", "날마다 바뀌는 행운 지수와 키워드", "vitamin"),
    "tarot":            ("타로<br><em>오늘의 운세</em>", "카드 세 장으로 보는 오늘", "tiger"),
}
# 페이지 밖 공용 썸네일: 파일 이름 → (제목, 한 줄, 캐릭터)
SHARED = {
    "og-default": ("해몽이네<br><em>심야</em> 연애 상담소", "연애·사주·MBTI, 오늘 밤 같이 풀자", "wave"),
    "mascot-og": (None, None, "phone"),  # 제목 없이 달 + 해몽이만 (공유 카드에 제목·설명이 따로 붙는다)
}
# 공용 썸네일을 쓰는 페이지 (안내·정책 페이지)
DEFAULT_PAGES = ["404", "about", "contact", "privacy", "terms", "charge", "my-history"]

UNDERLINE = ("url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 96 14' preserveAspectRatio='none'%3E"
             "%3Cpath d='M3 9C22 3 44 12 62 6s26-2 31 2' fill='none' stroke='%23e8553f' stroke-width='3' stroke-linecap='round'/%3E%3C/svg%3E\")")

TEMPLATE = """<!doctype html><html><head><meta charset="utf-8">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Serif+KR:wght@700;900&display=swap">
<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css">
<style>
html,body{margin:0;width:1200px;height:630px;overflow:hidden}
body{position:relative;background:#12141f;color:#efe4cb;font-family:"Pretendard Variable",Pretendard,sans-serif}
.sky{position:absolute;inset:0;background:
  radial-gradient(620px 460px at 80% 44%,rgba(226,184,102,.09),rgba(18,20,31,0) 70%),
  radial-gradient(1000px 520px at 28% -14%,#22263a 0%,rgba(18,20,31,0) 72%)}
.st{position:absolute;border-radius:50%;background:#e2b866}
.frame{position:absolute;inset:24px;border:1px solid rgba(201,164,92,.42)}
.frame::after{content:"";position:absolute;inset:7px;border:1px solid rgba(201,164,92,.16)}
.copy{position:absolute;left:96px;top:0;bottom:70px;width:600px;display:flex;flex-direction:column;justify-content:center}
h1{margin:0;font-family:"Noto Serif KR",serif;font-weight:900;font-size:__FS__px;line-height:1.22;letter-spacing:-.035em;color:#f4e8cc;white-space:nowrap}
h1 em{font-style:normal;color:#e2b866;padding-bottom:.15em;background:__UL__ no-repeat left bottom/100% .19em}
.sub{margin:34px 0 0;font-size:31px;font-weight:500;line-height:1.4;color:#c8bda3;letter-spacing:-.01em;white-space:nowrap}
.brand{position:absolute;left:96px;bottom:64px;display:flex;align-items:center;gap:14px;font-family:"Noto Serif KR",serif;font-weight:700;font-size:27px;color:#c9a45c;letter-spacing:.04em}
.brand::before{content:"";width:34px;height:1px;background:#c9a45c}
.sticker{filter:drop-shadow(3px 0 0 #fff) drop-shadow(-3px 0 0 #fff) drop-shadow(0 3px 0 #fff) drop-shadow(0 -3px 0 #fff) drop-shadow(0 14px 18px rgba(0,0,0,.5))}
.char{position:absolute;bottom:34px;height:__H__px;transform-origin:bottom center}
/* 오른쪽: 크림색 달 */
.moon{position:absolute;left:740px;top:72px;width:400px;height:400px;border-radius:50%;
  background:radial-gradient(circle at 38% 34%,#f8f0dc 0%,#efe4cb 55%,#e2d3b0 100%);
  box-shadow:0 0 0 2px rgba(201,164,92,.75),0 0 0 13px rgba(201,164,92,.09),0 0 90px rgba(226,184,102,.22)}
.moon + .char{left:940px;transform:translateX(-50%) rotate(3deg)}
/* 가운데 (mascot-og) */
.solo .moon{left:390px;top:58px;width:420px;height:420px}
.solo .moon + .char{left:600px;transform:translateX(-50%)}
.solo .brand{left:50%;bottom:44px;transform:translateX(-50%);font-size:24px}
.solo .brand::before{display:none}
</style></head><body class="__BODY__">
<div class="sky"></div>__STARS__<div class="frame"></div>
<div class="moon"></div><img class="char sticker" src="__IMG__" alt="">
__COPY__
<div class="brand">whatami.kr</div>
<script>
// 제목·한 줄이 600px을 넘으면 글씨를 줄인다
for (const el of document.querySelectorAll('h1,.sub')) {
  let fs = parseFloat(getComputedStyle(el).fontSize);
  while (el.scrollWidth > 600 && fs > 20) { fs -= 2; el.style.fontSize = fs + 'px'; }
}
</script>
</body></html>"""

STARS = [(612, 92, 3, .55), (700, 150, 2, .4), (1150, 118, 2, .45), (680, 540, 2, .35), (1100, 520, 3, .4),
         (560, 470, 2, .3), (735, 60, 2, .35), (1160, 300, 2, .3), (60, 120, 2, .3), (520, 40, 2, .3)]
STARS_HTML = "".join(f'<i class="st" style="left:{x}px;top:{y}px;width:{s}px;height:{s}px;opacity:{o}"></i>'
                     for x, y, s, o in STARS)


def prep_sprite(key, tmp):
    """그림 둘레의 떨어진 점·조각을 지우고(스티커 흰 테두리가 그걸 키우므로) 꼭 맞게 자른다."""
    im = Image.open(ROOT / C[key]).convert("RGBA")
    a = np.array(im)[:, :, 3]
    lab, n = ndimage.label(a > 0)
    sizes = np.bincount(lab.ravel())
    sizes[0] = 0
    keep = [i for i in range(1, n + 1) if sizes[i] >= sizes.max() * 0.02]
    arr = np.array(im)
    arr[~np.isin(lab, keep)] = 0
    out = Image.fromarray(arr)
    out = out.crop(out.getbbox())
    path = tmp / f"char_{key}.png"
    out.save(path)
    # 작은 그림은 1.3배까지만 키운다 (흐려지지 않게)
    return path, min(500, round(out.size[1] * 1.3))


def build(title, sub, char, tmp, fs=82):
    img, h = prep_sprite(char, tmp)
    solo = title is None
    copy = "" if solo else f'<div class="copy"><h1>{title}</h1><p class="sub">{html.escape(sub)}</p></div>'
    return (TEMPLATE.replace("__FS__", str(fs)).replace("__H__", str(h)).replace("__UL__", UNDERLINE)
            .replace("__BODY__", "solo" if solo else "").replace("__STARS__", STARS_HTML)
            .replace("__IMG__", img.as_uri()).replace("__COPY__", copy))


def shoot(page_html, out_jpg, tmp):
    src = tmp / f"{out_jpg.stem}.html"
    src.write_text(page_html, encoding="utf-8")
    png = tmp / f"{out_jpg.stem}.png"
    subprocess.run([EDGE, "--headless=new", "--disable-gpu", "--hide-scrollbars",
                    "--force-device-scale-factor=1", "--window-size=1200,630",
                    "--virtual-time-budget=6000", f"--screenshot={png}", src.as_uri()],
                   check=True, capture_output=True, timeout=90)
    Image.open(png).convert("RGB").save(out_jpg, quality=88, optimize=True)


META_RE = re.compile(r'\s*<meta (?:property|name)="(?:og:image(?::[a-z]+)?|twitter:card|twitter:image)"[^>]*>')


def set_meta(slug, image_url):
    p = ROOT / f"{slug}.html"
    s = p.read_bytes().decode("utf-8")
    nl = "\r\n" if "\r\n" in s else "\n"
    s = META_RE.sub("", s)
    tags = (f'<meta property="og:image" content="{image_url}" />{nl}'
            f'<meta property="og:image:width" content="1200" />{nl}'
            f'<meta property="og:image:height" content="630" />{nl}'
            f'<meta name="twitter:card" content="summary_large_image" />{nl}'
            f'<meta name="twitter:image" content="{image_url}" />{nl}')
    # og:title 바로 위(없으면 </head> 위)에 넣어요
    m = re.search(r'<meta property="og:title"', s) or re.search(r"</head>", s)
    s = s[:m.start()] + tags + s[m.start():]
    p.write_bytes(s.encode("utf-8"))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--meta", action="store_true", help="메타 태그만 반영 (그림은 안 만든다)")
    ap.add_argument("--only", default="", help="쉼표로 나눈 이름만 (예: profile,reply,og-default)")
    ap.add_argument("--out", default="", help="그림을 저장할 다른 폴더 (없으면 사이트 images/에 덮어쓴다)")
    args = ap.parse_args()

    pages = {k: v for k, v in PAGES.items() if (ROOT / f"{k}.html").exists()}
    if args.meta:
        for slug in pages:
            set_meta(slug, f"{SITE}/images/og/{slug}.jpg")
        for slug in DEFAULT_PAGES:
            if (ROOT / f"{slug}.html").exists():
                set_meta(slug, f"{SITE}/images/og-default.jpg")
        print("meta", len(pages) + len(DEFAULT_PAGES))
        return

    jobs = [(k, v, OG_DIR / f"{k}.jpg") for k, v in pages.items()]
    jobs += [(k, v, ROOT / "images" / f"{k}.jpg") for k, v in SHARED.items()]
    if args.only:
        want = set(args.only.split(","))
        jobs = [j for j in jobs if j[0] in want]
    if args.out:
        out_dir = pathlib.Path(args.out)
        out_dir.mkdir(parents=True, exist_ok=True)
        jobs = [(k, v, out_dir / f"{k}.jpg") for k, v, _ in jobs]
    OG_DIR.mkdir(parents=True, exist_ok=True)
    tmp = pathlib.Path(tempfile.mkdtemp(prefix="og_"))
    try:
        for slug, spec, out in jobs:
            title, sub, char = spec[:3]
            fs = spec[3] if len(spec) > 3 else 82
            shoot(build(title, sub, char, tmp, fs), out, tmp)
            print("img", slug, "->", out)
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


if __name__ == "__main__":
    main()
