# -*- coding: utf-8 -*-
"""은행별 ATM 사용법 페이지 /travel/atm/bank/<id>/ 를 만들어요 (data/atm-matrix.json 의 banks.<id>.steps).
쓰는 법: python tools/atm-steps.py 로 단계를 채운 뒤  python tools/atm-bank-build.py  (저장소 맨 위 폴더에서)
화면 그림은 travel-bank.js 가 그려요. 여기서는 검색용 글(제목 · 설명 · HowTo)과 JS 가 꺼져도 보이는 순서 목록을 만들어요."""
import json, os, html
from datetime import date
SITE = "https://www.uncleday.com"
V_CSS, V_JS = "20261224p", "20261224p"
M = json.load(open("data/atm-matrix.json", encoding="utf-8"))
esc = lambda s: html.escape(str(s), quote=True)
man = lambda n: (f"{n // 10000:,}만동" if n >= 10000 else f"{n:,}동")

head = open("travel/atm/index.html", encoding="utf-8").read()
HEAD_BODY = head[head.index("<header class=\"top\">"):head.index("<main")]
FOOT = head[head.index("<footer>"):head.index("<script src=\"/cities.js")]
SCRIPTS = head[head.index("<script src=\"/cities.js"):head.index("<script src=\"/travel-atm.js")]
TAIL = head[head.index("<script src=\"/account.js"):]

def pin_txt(b):
    p = b.get("pin"); return {"4": "4자리", "4+00": "4자리 + 00", "both": "4자리 또는 4자리 + 00"}.get(p, "확인 필요")
def lang_txt(steps):
    for s in steps:
        if s["k"] == "menu" and s.get("scr") == "Select language": return s["hit"]
    return "베트남어 · 영어 함께"
def callouts(b):
    f, out = b.get("flags", {}), []
    if b.get("pin") in ("4+00", "both"): out.append(("🔢", "비밀번호 뒤에 00을 붙여요", "4자리 + 00 = 6자리. 예: 1234 → 123400" if b["pin"] == "4+00" else "이 은행은 4자리, 4자리 + 00 두 방식 모두 돼요."))
    out.append(("✋", "카드를 넣기 전에 화면 버튼을 누르지 마요", "카드를 넣은 뒤에 화면 안내를 따라가요."))
    if f.get("serial"): out.append(("🔁", "'한 번 더 뽑을래요?'가 나와요", "더 뽑지 않으면 NO(또는 Exit)를 누르고 카드를 꼭 챙겨요."))
    if f.get("fee"): out.append(("🧾", "수수료 안내 화면을 확인해요", "화면에 나온 수수료를 읽고 진행해요."))
    if f.get("touch"): out.append(("👆", "터치식 ATM은 한도가 달라요", "버튼식과 터치식의 1회 한도가 다를 수 있어요."))
    return out

def page(k, b):
    name = b["ko"]; steps = b["steps"]; url = f"{SITE}/travel/atm/bank/{k}/"
    lim = b.get("limits") or {}
    lims = [f"ATM {man(lim['atm'])}"] if lim.get("atm") else []
    if lim.get("touch"): lims.append(f"터치식 {man(lim['touch'])}")
    limtxt = " · ".join(lims) if lims else "확인 필요"
    title = f"{name} ATM에서 현금 뽑는 방법 (그림으로 보기) · 베트남 | 엉클데이 Uncle Day"
    desc = (f"베트남 {name} ATM에서 현금을 뽑는 순서를 ATM 화면 그림과 함께 {len(steps)}단계로 정리했어요. 비밀번호 {pin_txt(b)} · 1회 한도 {limtxt}. 엉클데이 조사 기준이에요.")
    howto = {"@context": "https://schema.org", "@type": "HowTo", "name": f"{name} ATM에서 현금 뽑는 방법", "description": desc, "inLanguage": "ko",
             "step": [{"@type": "HowToStep", "position": i + 1, "name": s["t"], "text": s["d"]} for i, s in enumerate(steps)]}
    bc = {"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
        {"@type": "ListItem", "position": 1, "name": "엉클데이", "item": SITE + "/"}, {"@type": "ListItem", "position": 2, "name": "여행자 정보", "item": SITE + "/travel/"},
        {"@type": "ListItem", "position": 3, "name": "ATM 찾기", "item": SITE + "/travel/atm/"}, {"@type": "ListItem", "position": 4, "name": f"{name} ATM 사용법", "item": url}]}
    others = "".join(f'<a class="tb-oth" href="/travel/atm/bank/{o}/" aria-label="{esc(ob["ko"])} 사용법">' + (f'<img src="{esc(ob["logo"])}?v={V_JS}" alt="" loading="lazy">' if ob.get("logo") else esc(ob["ko"])) + '</a>' for o, ob in M["banks"].items() if ob.get("steps") and o != k)
    call = "".join(f'<li><span aria-hidden="true">{i}</span><div><b>{esc(t)}</b><p>{esc(d)}</p></div></li>' for i, t, d in callouts(b))
    if steps:
        stage = f'<ol class="tb-plain">' + "".join(f"<li><b>{esc(s['t'])}</b> — {esc(s['d'])}</li>" for s in steps) + "</ol>"
    else:
        stage = '<p class="tb-none">이 은행은 사용 순서를 아직 확인 중이에요. 확인이 끝나면 그림과 함께 올릴게요.</p>'
    return f"""<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<base href="/">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="color-scheme" content="only light">
<title>{esc(title)}</title>
<meta name="description" content="{esc(desc)}">
<link rel="canonical" href="{url}">
<meta property="og:type" content="article">
<meta property="og:site_name" content="엉클데이 Uncle Day">
<meta property="og:title" content="{esc(name)} ATM에서 현금 뽑는 방법 (그림으로 보기)">
<meta property="og:description" content="{esc(desc)}">
<meta property="og:url" content="{url}">
<meta property="og:image" content="https://www.uncleday.com/images/og-atm.jpg?v=20261230">
<meta property="og:image:width" content="1200"><meta property="og:image:height" content="600">
<meta property="og:locale" content="ko_KR">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#FAF3E0">
<link rel="icon" type="image/png" sizes="32x32" href="/images/favicon-32.png">
<link rel="apple-touch-icon" href="/images/favicon-180.png">
<link rel="manifest" href="/site.webmanifest">
<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Jua&family=Poppins:wght@600;800&display=swap">
<link rel="stylesheet" href="/style.css?v=20261225b">
<link rel="stylesheet" href="/travel.css?v={V_CSS}">
<script type="application/ld+json">{json.dumps(bc, ensure_ascii=False)}</script>
<script type="application/ld+json">{json.dumps(howto, ensure_ascii=False)}</script>
</head>
<body data-bank="{k}">
{HEAD_BODY}<main class="wrap ta-wrap tb-wrap">
  <nav class="tb-crumb"><a href="/travel/">‹ 여행자 정보</a> · <a href="/travel/atm/" id="tbBack">ATM 찾기</a></nav>
  <h1>{esc(name)} ATM에서 뽑는 방법</h1>
  <p class="tb-badge" id="tbBadge"><a href="/travel/atm/">내 카드 고르기 →</a></p>
  <ul class="tb-sum">
    <li><span aria-hidden="true">🗣️</span><small>언어</small><b>{esc(lang_txt(steps))}</b></li>
    <li><span aria-hidden="true">🔢</span><small>비밀번호</small><b>{esc(pin_txt(b))}</b></li>
    <li><span aria-hidden="true">💵</span><small>1회 한도</small><b>{esc(limtxt)}</b></li>
  </ul>
  <section class="tb-stagebox" aria-label="사용 순서"><div id="tbStage">{stage}</div></section>
  <section class="ta-box tb-call"><h2>헷갈리기 쉬운 곳</h2><ul>{call}</ul></section>
  <section class="ta-box tb-more"><h2>{esc(name)} 정보</h2>
    <ul><li>1회 출금 한도: <b>{esc(limtxt)}</b></li><li>연속 출금: <b>{"물어봐요 (한 번 더 뽑을지 선택)" if b.get("flags", {}).get("serial") else "확인 필요"}</b></li><li id="tbCardLim" hidden></li></ul>
    <p><a class="tb-link" id="tbFind" href="/travel/atm/?bank={k}">📍 가까운 {esc(name)} ATM 찾기</a></p>
    <h3>다른 은행 사용법</h3><p class="tb-others">{others}</p>
  </section>
  <p class="ta-warn tb-foot" role="note">⚠️ 은행 · ATM 기종에 따라 화면이 조금 다를 수 있어요. 화면에 나오는 수수료 안내를 꼭 확인하세요. 이 안내는 엉클데이 조사 기준({esc(M.get("checked", ""))} 확인)이고, 카드사 · 은행과는 관계가 없어요. 비밀번호와 카드 번호는 이 페이지에 입력하지 않아요.</p>
</main>
{FOOT}{SCRIPTS}<script src="/travel-bank.js?v={V_JS}"></script>
{TAIL}"""

n = 0
for k, b in M["banks"].items():
    if "steps" not in b: continue
    d = f"travel/atm/bank/{k}"; os.makedirs(d, exist_ok=True)
    open(f"{d}/index.html", "w", encoding="utf-8", newline="\n").write(page(k, b)); n += 1
print(n, "pages")
