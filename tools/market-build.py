# 시장 페이지 만들기: python tools/market-build.py
#  data/markets.json → travel/market/index.html (모음) · travel/market/<slug>/index.html (시장마다)
#  한시장은 data/hansijang.json 이 있으면 호수 지도 자리(#hsjMap)와 '호수 · 구역 정보: 또낭' 표기를 넣어요 (없으면 안 넣음)
import json, os, html, re
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
M = json.load(open("data/markets.json", encoding="utf-8"))
SITE = "https://www.uncleday.com"
V_CSS = "20261225i"
V_JS = "20261226e"
e = html.escape
HAS_MAP = os.path.exists("data/hansijang.json")
tpl = open("travel/index.html", encoding="utf-8").read()
HEAD_END = tpl.index("<title>")
head_pre = tpl[:HEAD_END]
# 공통 머리 · 꼬리는 허브 페이지와 같게
TAIL = tpl[tpl.index("<footer>"):]
TAIL = TAIL.replace('<script src="/travel-hub.js?v=20261223a"></script>\n', "")
CSS_LINK = f'<link rel="stylesheet" href="/market.css?v={V_CSS}">\n'
HEAD_REST = tpl[tpl.index('<meta name="theme-color"'):tpl.index("</head>")]
TOP = tpl[tpl.index("<body>"):tpl.index("<main")]

def mapurl(pid): return f"https://www.google.com/maps/place/?q=place_id:{pid}"
def ul(xs): return "<ul>" + "".join(f"<li>{e(x)}</li>" for x in xs) + "</ul>"

EXTRA_JS = "".join(f'<script src="/{f}?v={V_JS}"></script>\n' for f in ["hsj-map.js", "hsj-route.js", "hsj-cam.js", "hsj-gest.js", "hsj-ui.js", "hsj-entry.js", "hsj-stalls.js", "hsj-nav.js", "hsj-flow.js", "hsj-walk.js", "hsj-gps.js"])   # 한시장 지도 스크립트 (한시장 페이지에만)
MAPPAGE = False
def page(title, desc, path, body, ld):
    h = head_pre + f"<title>{e(title)}</title>\n<meta name=\"description\" content=\"{e(desc)}\">\n<link rel=\"canonical\" href=\"{SITE}{path}\">\n"
    h += f"<meta property=\"og:type\" content=\"website\">\n<meta property=\"og:site_name\" content=\"엉클데이 Uncle Day\">\n<meta property=\"og:title\" content=\"{e(title)}\">\n<meta property=\"og:description\" content=\"{e(desc)}\">\n"
    h += '<meta property="og:image" content="https://www.uncleday.com/images/og-voucher.jpg?v=2">\n<meta property="og:locale" content="ko_KR">\n<meta name="twitter:card" content="summary_large_image">\n'
    h += HEAD_REST.replace("\n</head>", "") + CSS_LINK
    h += "".join(f'<script type="application/ld+json">{json.dumps(x, ensure_ascii=False)}</script>\n' for x in ld) + "</head>\n"
    return (h + TOP + body + "\n" + (TAIL.replace("</body>", EXTRA_JS + "</body>") if EXTRA_JS and MAPPAGE else TAIL)).replace("/i18n.js?v=20261223k", "/i18n.js?v=20261225b")

def crumbs(items):
    return {"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [{"@type": "ListItem", "position": i + 1, "name": n, "item": SITE + u} for i, (n, u) in enumerate(items)]}

mk = M["markets"]
def card(m):
    badge = '<span class="mk-badge">호수 지도 · 길 안내</span>' if (m["map"] and HAS_MAP) else ""
    return f'<a class="mk-card" href="/travel/market/{m["slug"]}/"><span class="mk-meta">{e(m["city"])} · {e(m["kind"])}</span><b>{e(m["name"])}</b><small>{e(m["one"])}</small>{badge}</a>'

# 모음
body = f'''<main class="wrap ta-wrap mk-wrap">
  <p class="mk-back"><a href="/travel/">‹ 여행자 정보</a></p>
  <h1>베트남 시장 모음</h1>
  <p class="ta-sub">다낭 · 호이안에서 여행자가 많이 찾는 시장을 모았어요. 위치와 가는 방법, 사면 좋은 것, 알아 둘 점을 정리했어요.</p>
  <div class="mk-grid">{"".join(card(m) for m in mk)}</div>
  <p class="ta-fine">엉클데이 조사 기준 · 확인일 {M["checked"]}</p>
  <div class="ta-help"><p>궁금한 점이 있으면 채팅으로 편하게 물어보세요.</p><a class="ta-cta kakao-link" data-chat>상담하기</a></div>
</main>'''
os.makedirs("travel/market", exist_ok=True)
open("travel/market/index.html", "w", encoding="utf-8", newline="\n").write(page("베트남 시장 모음 · 다낭 한시장 · 꼰시장 · 야시장 | 엉클데이", "다낭 한시장 · 꼰시장 · 선짜 야시장, 호이안 야시장의 위치 · 가는 방법 · 사면 좋은 것 · 알아 둘 점을 한곳에 모았어요.", "/travel/market/", body,
    [crumbs([("엉클데이", "/"), ("여행자 정보", "/travel/"), ("시장", "/travel/market/")])]))

for m in mk:
    src = [s for s in M["sources"] if m["id"] in s["for"]]
    MAPPAGE = bool(m["map"] and HAS_MAP)
    hours = f'<p>운영 시간은 공식 안내로 확인하지 못해 적지 않았어요. 가기 전에 구글 지도에서 확인해 주세요.</p>' if not m.get("hours") else f'<p>{e(m["hours"]["text"])} (확인일 {e(m["hours"]["date"])})</p>'
    mapsec = ""
    if m["map"] and HAS_MAP:
        mapsec = '<section class="mk-sec" id="hsjMap" data-map="hansijang"><h2>호수 지도 · 길 안내</h2><p class="mk-note">지도를 불러오는 중이에요.</p><p class="mk-credit">호수 · 구역 정보: 또낭</p></section>'
    elif m["map"]:
        mapsec = '<section class="mk-sec"><h2>호수 지도 · 길 안내</h2><p class="mk-note">호수 지도와 길 안내는 준비 중이에요.</p></section>'
    body = f'''<main class="wrap ta-wrap mk-wrap">
  <p class="mk-back"><a href="/travel/market/">‹ 시장 모음</a></p>
  <p class="mk-meta">{e(m["city"])} · {e(m["kind"])} · {e(m["vi"])}</p>
  <h1>{e(m["name"])}</h1>
  {"".join(f"<p class=\"ta-sub\">{e(t)}</p>" for t in m["intro"])}
  {mapsec}
  <section class="mk-sec"><h2>대략 위치</h2><p>{e(m["where"])}</p><p><a class="mk-link" href="{mapurl(m["place_id"])}" target="_blank" rel="noopener noreferrer">구글 지도에서 열기</a></p></section>
  <section class="mk-sec"><h2>가는 방법</h2>{ul(m["go"])}</section>
  <section class="mk-sec"><h2>사면 좋은 것</h2>{ul(m["buy"])}</section>
  <section class="mk-sec"><h2>알아 둘 점</h2>{ul(m["tips"])}<h3>운영 시간</h3>{hours}</section>
  <p class="ta-fine">엉클데이 조사 기준 · 확인일 {M["checked"]}</p>
  <div class="ta-help"><p>궁금한 점이 있으면 채팅으로 편하게 물어보세요.</p><a class="ta-cta kakao-link" data-chat>상담하기</a></div>
</main>'''
    d = f'{m["name"]}({m["vi"]}) 위치 · 가는 방법 · 사면 좋은 것 · 알아 둘 점을 정리했어요.'
    out = f"travel/market/{m['slug']}"; os.makedirs(out, exist_ok=True)
    open(out + "/index.html", "w", encoding="utf-8", newline="\n").write(page(f"{m['name']} · {m['city']} {m['kind']} 가이드 | 엉클데이", d, f"/travel/market/{m['slug']}/", body,
        [crumbs([("엉클데이", "/"), ("여행자 정보", "/travel/"), ("시장", "/travel/market/"), (m["name"], f"/travel/market/{m['slug']}/")])]))
print("시장 페이지", len(mk) + 1, "개 · 한시장 지도 자료", "있음" if HAS_MAP else "없음")
