"""🧾 엉클데이 가격표 이미지 만들기 — 업체 메뉴(가격 · 시간)로 깔끔한 세로 가격표 PNG 를 그려요
   다른 사람 사진(구글 리뷰 등)을 쓰지 않고, 가게 메뉴판에서 옮겨 적은 숫자만으로 새로 그려요.
   사용: python3 tools/price-card.py 입력.json 출력.png
   입력.json = {"title": "뷰스파", "sub": "부산이발관 본점 · 다낭 한시장", "note": "…", "menu": [ {sec, name{ko}, orig, min, price, desc{ko}} … ]}"""
import json, os, sys
from PIL import Image, ImageDraw, ImageFont
F = lambda w, s: ImageFont.truetype(os.path.join(os.environ.get("UD_FONTS", "/root/.fonts"), f"Pretendard-{w}.otf"), s)   # UD_FONTS = Pretendard otf 가 있는 폴더
GREEN, DEEP, CREAM, ORANGE, INK, MUTE, LINE = (17, 98, 65), (14, 40, 33), (250, 243, 224), (232, 116, 59), (30, 34, 32), (120, 112, 100), (232, 222, 202)
W, PAD = 1200, 72
d = json.load(open(sys.argv[1]))
# 같은 이름 · 같은 분류는 한 줄로 묶어요 (60분 · 90분 · 120분)
groups = []
for m in d["menu"]:
    key = (m.get("sec", {}).get("ko", ""), m["name"]["ko"])
    g = next((x for x in groups if x["key"] == key), None)
    if not g: g = {"key": key, "sec": key[0], "name": key[1], "orig": m.get("orig", ""), "desc": (m.get("desc") or {}).get("ko", ""), "rows": []}; groups.append(g)
    elif not g["desc"]: g["desc"] = (m.get("desc") or {}).get("ko", "")
    g["rows"].append((m.get("min") or 0, m["price"]))
    if not m["price"] and g["desc"] and len(g["desc"]) <= 14: g["rdesc"], g["desc"] = g["desc"], ""   # 가격 대신 '개당 1,000원' 같은 짧은 안내는 오른쪽에
won = lambda p: f"{p:,}₫".replace(",", ".")

def layout(draw=None, y0=0):
    y = y0
    def T(xy, s, f, c, a="la"):
        if draw: draw.text(xy, s, font=f, fill=c, anchor=a)
    # 머리
    if draw: draw.rectangle((0, 0, W, 300), fill=DEEP)
    T((PAD, 70), "PRICE LIST · 가격표", F("Bold", 30), (190, 220, 200))
    T((PAD, 112), d["title"], F("ExtraBold", 76), (255, 255, 255))
    T((PAD, 214), d.get("sub", ""), F("Medium", 34), (220, 232, 224))
    y = 340; last = None
    for g in groups:
        if g["sec"] and g["sec"] != last:
            prev = (last or "").split(">")[0].strip(); last = g["sec"]; sub = ">" in g["sec"]; nm = g["sec"].split(">")[-1].strip(); top_ = g["sec"].split(">")[0].strip()
            if sub and top_ != prev:   # 하위 분류로 바로 시작하면 상위 분류 제목부터
                y += 18
                if draw: draw.rounded_rectangle((PAD, y, PAD + 14, y + 44), 4, fill=ORANGE)
                T((PAD + 32, y + 22), top_, F("ExtraBold", 40), DEEP, "lm"); y += 72
            if sub:   # 하위 분류 (예: 이발관 > SET COMBO) 는 작은 제목
                y += 6; T((PAD, y + 18), nm, F("ExtraBold", 32), ORANGE, "lm"); y += 52
            else:
                y += 18
                if draw: draw.rounded_rectangle((PAD, y, PAD + 14, y + 44), 4, fill=ORANGE)
                T((PAD + 32, y + 22), nm, F("ExtraBold", 40), DEEP, "lm"); y += 72
        top = y
        # 이름이 길면 왼쪽 칸(가격 앞)까지만 쓰고 줄바꿈
        fN = F("Bold", 38); MW = W - PAD * 2 - 330; meas = ImageDraw.Draw(Image.new("RGB", (1, 1))); nl, cur = [], ""
        for w_ in g["name"].split(" "):
            t = (cur + " " + w_).strip()
            if meas.textlength(t, font=fN) > MW and cur: nl.append(cur); cur = w_
            else: cur = t
        if cur: nl.append(cur)
        ny = y
        for ln in nl: T((PAD, ny), ln, fN, INK); ny += 50
        if g["orig"] and g["orig"] != g["name"]: T((PAD, ny), g["orig"], F("Regular", 26), MUTE); ny += 36
        if g["desc"]:
            # 설명은 왼쪽 칸 폭에 맞춰 줄바꿈
            f = F("Regular", 26); words, line, lines = g["desc"].split(" "), "", []
            for w_ in words:
                t = (line + " " + w_).strip()
                if ImageDraw.Draw(Image.new("RGB", (1, 1))).textlength(t, font=f) > 640 and line: lines.append(line); line = w_
                else: line = t
            if line: lines.append(line)
            for ln in lines: T((PAD, ny), ln, f, MUTE); ny += 36
        ry = top + 4
        for mins, price in g["rows"]:
            if mins: T((W - PAD - 300, ry + 22), f"{mins}분", F("SemiBold", 32), GREEN, "lm")
            T((W - PAD, ry + 22), won(price) if price else (g.get("rdesc") or "상담 후 안내"), F("Bold", 36) if price else F("SemiBold", 30), INK if price else MUTE, "rm"); ry += 54
        y = max(ny, ry) + 18
        if draw: draw.line((PAD, y, W - PAD, y), fill=LINE, width=2)
        y += 26
    # 바닥
    y += 10
    for ln in d.get("note", "").split("\n"):
        T((PAD, y), ln, F("Medium", 27), MUTE); y += 40
    y += 24
    if draw: draw.rectangle((0, y, W, y + 110), fill=CREAM)
    T((PAD, y + 55), "Uncle Day  ·  " + d.get("foot", "엉클데이가 가게 메뉴판을 옮겨 정리했어요"), F("Bold", 30), GREEN, "lm")
    return y + 110

H = layout()
im = Image.new("RGB", (W, H), (255, 255, 255)); layout(ImageDraw.Draw(im))
im.save(sys.argv[2], optimize=True); print(W, H)
