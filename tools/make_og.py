# -*- coding: utf-8 -*-
"""페이지별 공유 썸네일(og:image, 1200x630)을 만들고 각 페이지 <head>에 메타 태그를 넣습니다.

  python tools/make_og.py          # 이미지 생성 + 메타 태그 반영
  python tools/make_og.py --meta   # 메타 태그만 반영 (이미지는 그대로)

이미지: images/og/<페이지>.jpg  — Edge headless로 HTML을 찍어서 만들어요.
디자인을 바꾸면 TEMPLATE만 고치고 다시 돌리면 됩니다.
"""
import html, pathlib, re, shutil, subprocess, sys, tempfile
from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "images" / "og"
EDGE = r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
SITE = "https://whatami.kr"

# 캐릭터 그림 (tools/og_src = 고해상도, images = 사이트용 작은 그림)
C = {
    "haemong": "tools/og_src/haemong.png",
    "heart": "tools/og_src/haemong_heart.png",
    "homong": "tools/og_src/homong.png",
    "mongsil": "images/char-mongsil.png",
    "secret": "images/char-secret-mongsil.png",
    "check": "images/char-pudingi.png",
    "magnifier": "images/char-haemongi-magnifier.png",
    "vitamin": "images/char-haemongi-vitamin-face.png",
    "night": "images/char-haemongi-night-face.png",
    "shh": "images/char-haemongi-shh.png",
}

# 페이지: (작은 머리말, 큰 제목, 부제, 캐릭터, 배경 톤)
PAGES = {
    "index":            ("해몽이네 심야 연애 상담소", "보낼 카톡,<br>10초면 끝", "읽씹·썸·재회 — 그 사람 속마음부터 답장까지", "haemong", "pink"),
    "reply":            ("AI 답장 비서", "곤란한 카톡<br>답장 써줄게", "따뜻하게·담백하게·위트있게 3가지로", "haemong", "pink"),
    "noreply":          ("AI 답장 비서", "답장이 없을 때<br>보낼 한 마디", "읽씹·안읽씹, 며칠째 조용할 때", "shh", "lilac"),
    "xray":             ("사주 × AI", "그 사람<br>속마음 X-RAY", "생년월일로 보는 오늘 밤 그 사람 머릿속", "magnifier", "lilac"),
    "birthday":         ("AI 메시지", "생일 축하 메시지<br>대신 써줄게", "친구·연인·가족, 관계 맞춤으로", "heart", "pink"),
    "comfort":          ("AI 메시지", "위로가 필요한<br>그 사람에게", "부담 없이 마음 전하는 한 마디", "mongsil", "sky"),
    "decline":          ("AI 메시지", "정중하게<br>거절하는 법", "관계는 지키고, 부탁은 거절하고", "check", "mint"),
    "everyday":         ("AI 메시지", "일상 카톡<br>대신 써줄게", "어색하지 않게, 자연스럽게", "haemong", "peach"),
    "letter":           ("AI 편지", "연인에게<br>편지 써줄게", "말로 못 한 진심, 몽실이가 대신", "mongsil", "pink"),
    "reunion-letter":   ("AI 편지", "재회 편지<br>대신 써줄게", "후회 말고 진심이 닿게", "mongsil", "sky"),
    "reconnect":        ("AI 메시지", "오랜만에<br>연락하기", "어색함 없이 다시 말 거는 첫 마디", "haemong", "peach"),
    "profile":          ("사주 × AI", "사주로 쓰는<br>소개글", "소개팅·앱 프로필, 나답게", "heart", "pink"),
    "selfintro":        ("AI 첨삭", "자기소개서<br>기깔나게", "흔한 표현 빼고 내 장면으로", "check", "mint"),
    "attachment":       ("심리 테스트", "애착유형<br>테스트", "연애할 때 나는 어떤 스타일?", "mongsil", "sky"),
    "blood-type":       ("심리 테스트", "혈액형<br>성격 테스트", "A·B·O·AB, 내 연애 성향은?", "check", "mint"),
    "blood-type-guide": ("가이드", "혈액형으로 보는<br>나와 연애", "혈액형별 성격·연애 스타일 정리", "check", "mint"),
    "crush":            ("심리 테스트", "짝사랑<br>테스트", "그 사람도 나를 좋아할까?", "heart", "pink"),
    "dating":           ("심리 테스트", "이 남자,<br>연애할 생각 있을까?", "말 말고 행동으로 보는 진심", "homong", "peach"),
    "marriage":         ("심리 테스트", "이 남자,<br>결혼 생각 있을까?", "희망고문인지 진심인지 체크", "homong", "peach"),
    "reunion":          ("심리 테스트", "재회 가능성<br>테스트", "다시 만날 수 있을까?", "mongsil", "sky"),
    "gaslighting":      ("심리 테스트", "가스라이팅<br>구별 테스트", "이 사람, 나를 조종하고 있을까?", "secret", "lilac"),
    "gaslighting-guide":("가이드", "가스라이팅<br>구별 가이드", "신호와 대처법 한눈에", "secret", "lilac"),
    "kkondae":          ("심리 테스트", "꼰대<br>테스트", "나도 혹시 꼰대일까?", "check", "mint"),
    "dream":            ("심리 테스트", "꿈을 이룰 수<br>있을까 테스트", "지금 나의 꿈 실현 지수", "vitamin", "peach"),
    "salary":           ("심리 테스트", "성인되면<br>얼마 벌까", "재미로 보는 미래 연봉", "vitamin", "peach"),
    "university":       ("심리 테스트", "내가 갈 수 있는<br>대학 테스트", "재미로 보는 공부 성향", "check", "mint"),
    "types":            ("MBTI", "MBTI 연애 유형<br>16가지", "유형별 연애 사용설명서", "haemong", "pink"),
    "saju":             ("만세력 사주", "내 사주<br>오행 풀이", "생년월일시로 보는 사주팔자와 오늘의 기운", "magnifier", "lilac"),
    "today":            ("오늘의 운세", "오늘의<br>행운 비타민", "매일 무료 운세와 행운 키워드", "vitamin", "peach"),
    "tarot":            ("타로", "타로<br>오늘의 운세", "카드 한 장으로 보는 오늘", "night", "lilac"),
}
# 공용 썸네일을 쓰는 페이지 (안내·정책 페이지)
DEFAULT_PAGES = ["404", "about", "contact", "privacy", "terms", "charge", "my-history"]

TONES = {
    "pink":  ("#FFE9EE", "#FF5A7E"),
    "peach": ("#FFF1E3", "#F2793D"),
    "lilac": ("#F1EAFF", "#7C5CE0"),
    "sky":   ("#E6F1FF", "#3B82F6"),
    "mint":  ("#E5F7EF", "#11946A"),
}

TEMPLATE = """<!doctype html><html><head><meta charset="utf-8">
<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css">
<style>
html,body{margin:0;width:1200px;height:630px;overflow:hidden}
body{font-family:"Pretendard Variable",Pretendard,sans-serif;background:__BG__;position:relative;color:#2A2230}
.dot{position:absolute;border-radius:50%;background:__ACC__;opacity:.10}
.d1{width:420px;height:420px;right:-120px;top:-160px}.d2{width:260px;height:260px;left:-90px;bottom:-110px}
.card{position:absolute;left:64px;top:64px;width:640px;height:502px;display:flex;flex-direction:column;justify-content:center}
.kick{display:inline-block;align-self:flex-start;font-size:30px;font-weight:800;color:__ACC__;background:#fff;border-radius:999px;padding:10px 24px;box-shadow:0 2px 0 rgba(0,0,0,.05)}
h1{margin:26px 0 0;font-size:82px;line-height:1.12;font-weight:900;letter-spacing:-2.5px}
p{margin:26px 0 0;font-size:32px;font-weight:600;color:#6B5E70;letter-spacing:-.5px}
.url{position:absolute;left:64px;bottom:44px;font-size:26px;font-weight:800;color:__ACC__;letter-spacing:.5px}
.char{position:absolute;right:70px;bottom:0;height:__CH__px;max-width:470px;object-fit:contain;object-position:bottom}
</style></head><body>
<div class="dot d1"></div><div class="dot d2"></div>
<div class="card"><span class="kick">__KICK__</span><h1>__TITLE__</h1><p>__SUB__</p></div>
<div class="url">whatami.kr</div>
<img class="char" src="__IMG__">
</body></html>"""


def render(slug, kick, title, sub, char, tone, tmp):
    bg, acc = TONES[tone]
    img = (ROOT / C[char]).resolve()
    h = 560 if char in ("haemong", "heart", "homong") else 440  # 작은 그림은 덜 키워서 흐림 방지
    page = (TEMPLATE.replace("__BG__", bg).replace("__ACC__", acc).replace("__CH__", str(h))
            .replace("__KICK__", html.escape(kick)).replace("__TITLE__", title)
            .replace("__SUB__", html.escape(sub)).replace("__IMG__", img.as_uri()))
    src = tmp / f"{slug}.html"
    src.write_text(page, encoding="utf-8")
    png = tmp / f"{slug}.png"
    subprocess.run([EDGE, "--headless=new", "--disable-gpu", "--hide-scrollbars",
                    "--force-device-scale-factor=1", "--window-size=1200,630",
                    "--virtual-time-budget=4000", f"--screenshot={png}", src.as_uri()],
                   check=True, capture_output=True, timeout=60)
    Image.open(png).convert("RGB").save(OUT / f"{slug}.jpg", quality=88, optimize=True)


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
    meta_only = "--meta" in sys.argv
    OUT.mkdir(parents=True, exist_ok=True)
    pages = {k: v for k, v in PAGES.items() if (ROOT / f"{k}.html").exists()}
    if not meta_only:
        tmp = pathlib.Path(tempfile.mkdtemp(prefix="og_"))
        try:
            for slug, spec in pages.items():
                render(slug, *spec, tmp)
                print("img", slug)
        finally:
            shutil.rmtree(tmp, ignore_errors=True)
    for slug in pages:
        set_meta(slug, f"{SITE}/images/og/{slug}.jpg")
    for slug in DEFAULT_PAGES:
        if (ROOT / f"{slug}.html").exists():
            set_meta(slug, f"{SITE}/images/og-default.jpg")
    print("meta", len(pages) + len(DEFAULT_PAGES))


if __name__ == "__main__":
    main()
