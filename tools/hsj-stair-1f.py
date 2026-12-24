# 한시장 1층 계단을 2층 L · T 계단의 짝으로 만들어요 (자료 data/hansijang.json · 몇 번을 돌려도 같아요)
#   사용: python tools/hsj-stair-1f.py          → 계산 · 표만 보여줘요 (파일은 안 바꿔요)
#         python tools/hsj-stair-1f.py --write  → 겹침이 없는 계단만 1층에 만들어 넣어요
# 위치 맞추기: 1층과 2층은 건물 크기가 달라요 (1층 900×750 · 2층 860×750) → 좌표를 그대로 옮기지 않고
#   2층 건물 바깥선(0~860 × 0~750)을 1층 바깥 벽의 안쪽 면(x 15~885 · y 15~735)에 맞춰 늘이고 줄여요
#   x1 = 15 + x2 × 870/860 · y1 = 15 + y2 × 720/750   (가운데 빈 공간(아트리움)이 1층 중앙 계단 줄기 시작 x≈430 과 맞는지로 확인)
# 1층 쪽에 가게 · 벽 · 시설 · 다른 계단과 겹치면 만들지 않고 이유를 알려줘요 (가게를 지우거나 옮기지 않아요)
import json, sys, os
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
P = "data/hansijang.json"; WRITE = "--write" in sys.argv
d = json.load(open(P, encoding="utf-8")); D1, D2 = d["1"], d["2"]
SX, SY, OX, OY = 870 / 860, 720 / 750, 15, 15
def mx(x): return OX + x * SX
def my(y): return OY + y * SY
def rect_of(f):
    (ax, ay), (bx, by), w = f["a"], f["b"], f["w"]
    return [min(ax, bx), ay - w // 2, abs(bx - ax), w] if ay == by else [ax - w // 2, min(ay, by), w, abs(by - ay)]
def ov(a, b, m=1.5): return a[0] < b[0] + b[2] - m and b[0] < a[0] + a[2] - m and a[1] < b[1] + b[3] - m and b[1] < a[1] + a[3] - m
def rmap(r):
    x0, y0, x1, y1 = mx(r[0]), my(r[1]), mx(r[0] + r[2]), my(r[1] + r[3]); return [round(x0), round(y0), round(x1) - round(x0), round(y1) - round(y0)]
def pmap(p): return [round(mx(p[0])), round(my(p[1]))]
def mapped(sh):
    """2층 모양 → 1층 모양 (줄 · 참 · 판을 같은 규칙으로 옮기고, 이어지는 변이 안 벌어지게 정수로 맞춤)"""
    nf = len(sh["flights"]); rs2 = [D2["stairs"][i] for i in sh["idx"]]; rs = [rmap(r) for r in rs2]
    flights = []
    for j, f in enumerate(sh["flights"]):
        r = rs[j]; horiz = f["a"][1] == f["b"][1]
        a, b = pmap(f["a"]), pmap(f["b"])
        if horiz: a[1] = b[1] = r[1] + r[3] // 2
        else: a[0] = b[0] = r[0] + r[2] // 2
        flights.append({"a": a, "b": b, "w": r[3] if horiz else r[2], "n": f["n"]})
    out = {"name": sh["name"], "shape": sh["shape"], "flights": flights, "landing": rs[nf]}
    if sh.get("pad"): out["pad"] = rs[nf + 1]
    out["in1"] = [flights[0]["a"][:]]; out["in2"] = [pmap(p) for p in sh["in2"]]
    return out, rs
rows = []; made = []
print("① 층별 계단 짝 표 (위치는 각 층 자기 좌표)")
print("층 | 계단 이름 | 모양 | 자리(x0,y0,x1,y1) | 짝")
have1 = {s["name"] for s in (D1.get("stairShapes") or [])}
for i, n in enumerate(D1["stairsNames"]):
    r = D1["stairs"][i]
    if any(i in s["idx"] for s in (D1.get("stairShapes") or [])): continue
    print(f"1 | {n} | I(1자) | {r[0]},{r[1]},{r[0]+r[2]},{r[1]+r[3]} | {'2층에 있음' if any(s['name']==n for s in D2['stairShapes']) else '2층에 없음'}")
for s in (D1.get("stairShapes") or []):
    q = [D1["stairs"][i] for i in s["idx"]]
    print(f"1 | {s['name']} | {s['shape']} | {min(a[0] for a in q)},{min(a[1] for a in q)},{max(a[0]+a[2] for a in q)},{max(a[1]+a[3] for a in q)} | 2층에 있음")
for s in D2["stairShapes"]:
    q = [D2["stairs"][i] for i in s["idx"]]
    pair = s["name"] in {n for k, n in enumerate(D1["stairsNames"]) if "난간" not in n}
    print(f"2 | {s['name']} | {s['shape']} | {min(a[0] for a in q)},{min(a[1] for a in q)},{max(a[0]+a[2] for a in q)},{max(a[1]+a[3] for a in q)} | {'1층에 있음' if pair else '1층에 없음'}")
print("\n② 2층 → 1층 위치 맞춤 (x1 = 15 + x2×%.4f · y1 = 15 + y2×%.2f)" % (SX, SY))
print("2층 아트리움(가운데 빈 공간 테두리) x320~570 · y260~560 → 1층", [round(mx(320)), round(my(260)), round(mx(570)), round(my(560))])
print("2층 중앙 T 줄기 시작 x410 → 1층 x%d (1층 중앙 계단 왼쪽 끝 x430)" % round(mx(410)))
print("\n③ 계단 5곳 1층 자리 · 겹침")
print("이름 | 1층에 놓을 자리 | 가게 | 벽 | 시설 | 다른 1층 계단 | 결과")
for s in D2["stairShapes"]:
    m, rs = mapped(s)
    bb = [min(r[0] for r in rs), min(r[1] for r in rs), max(r[0] + r[2] for r in rs), max(r[1] + r[3] for r in rs)]
    already = s["name"] in have1
    if already: rows.append((s["name"], bb, [], [], [], [], "이미 만듦")); print(f"{s['name']} | {bb} | - | - | - | - | 이미 만들어 둠"); continue
    hb = sorted({b[0] for b in D1["booths"] for r in rs if ov([b[2], b[3], b[4], b[5]], r)})
    hw = sorted({i for i, w in enumerate(D1["walls"]) for r in rs if ov(w, r)})
    hf = sorted({f[1] for f in D1["facilities"] for r in rs if ov([f[2] - 15, f[3] - 15, 30, 30], r, 0)})
    hs = sorted({D1["stairsNames"][i] for i, w in enumerate(D1["stairs"]) for r in rs if ov(w, r)})
    FAC_OK = {"계단 (오른쪽 아래)"}   # 12/24 대표님: 화장실·게이트 09 쪽에 실제 계단이 있음 → 시설 아이콘만 겹칠 땐 계단을 놓고 화장실 아이콘을 옆으로 비킴
    ok = not (hb or hw or hs) and (not hf or s["name"] in FAC_OK)
    if ok and hf: s["_movewc"] = True
    print(f"{s['name']} | {bb} | {hb or '-'} | {hw or '-'} | {hf or '-'} | {hs or '-'} | {'만들 수 있어요' if ok else '막힘 (그대로 둠)'}")
    rows.append((s["name"], bb, hb, hw, hf, hs, "ok" if ok else "막힘"))
    if ok: made.append(m)
if WRITE and made:
    st, nm = D1["stairs"], D1["stairsNames"]; shapes = D1.setdefault("stairShapes", [])
    for f in D1["facilities"]:
        if f[0] == "wc" and f[2] >= 794: f[2] = 770; f[3] = 712   # 화장실 아이콘을 새 계단 왼쪽으로
    for m in made:
        idx = []
        for f in m["flights"]: idx.append(len(st)); st.append(rect_of(f)); nm.append(m["name"])
        idx.append(len(st)); st.append(m["landing"]); nm.append(m["name"])
        if m.get("pad"): idx.append(len(st)); st.append(m["pad"]); nm.append(m["name"])
        m["idx"] = idx; shapes.append(m)
    open(P, "w", encoding="utf-8", newline="").write(json.dumps(d, ensure_ascii=False, separators=(",", ":")))
    print("\n1층에 만든 계단:", [m["name"] for m in made])
elif made: print("\n(--write 를 붙이면 아래 계단을 1층에 만들어요)", [m["name"] for m in made])
