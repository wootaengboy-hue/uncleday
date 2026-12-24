# 한시장 1층 계단 3곳(왼쪽 위 · 왼쪽 아래 · 중앙)을 2층과 같은 모양(L · T)으로 · 1층 가게 자리를 피해 맞춤 (12/24 대표님 요청)
#   사용: python tools/hsj-stair-1f-fit.py [--write]   · 2층 좌표를 그대로 옮기면 가게와 겹쳐서, 1층 빈 길(통로)에 같은 모양을 손으로 맞춘 것
#   왼쪽 위: 윗벽 따라 가로 + 가게 08 · 09 사이 길로 내려오는 ㄱ자 · 왼쪽 아래: 왼벽 따라 세로(예전 1자 자리) + 가게 71 앞 가로 · 중앙: 예전 1자 길 + 가게 열 오른쪽 세로 길의 T자
import json, sys, os
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
P = "data/hansijang.json"; WRITE = "--write" in sys.argv
d = json.load(open(P, encoding="utf-8")); D1 = d["1"]
def rect_of(f):
    (ax, ay), (bx, by), w = f["a"], f["b"], f["w"]
    return [min(ax, bx), ay - w // 2, abs(bx - ax), w] if ay == by else [ax - w // 2, min(ay, by), w, abs(by - ay)]
def ov(a, b, m=1.5): return a[0] < b[0] + b[2] - m and b[0] < a[0] + a[2] - m and a[1] < b[1] + b[3] - m and b[1] < a[1] + a[3] - m
def F(a, b, w, n): return {"a": a, "b": b, "w": w, "n": n}
FIT = [
    {"name": "계단 (왼쪽 위)", "shape": "L", "flights": [F([122, 118], [122, 55], 40, 6), F([102, 35], [18, 35], 40, 6)], "landing": [102, 15, 41, 40], "in1": [[122, 118]], "in2": [[18, 35]]},
    {"name": "계단 (왼쪽 아래)", "shape": "L", "flights": [F([33, 705], [33, 640], 36, 6), F([55, 620], [105, 620], 40, 5)], "landing": [15, 600, 40, 40], "in1": [[33, 705]], "in2": [[105, 620]]},
    {"name": "중앙 계단", "shape": "T", "flights": [F([430, 375], [576, 375], 60, 7), F([595, 325], [595, 245], 38, 6), F([595, 425], [595, 505], 38, 6)], "landing": [576, 325, 38, 100], "in1": [[430, 375]], "in2": [[595, 245], [595, 505]]},
]
names = {s["name"] for s in FIT}; bad = 0
others = [r for i, r in enumerate(D1["stairs"]) if D1["stairsNames"][i] not in names]
print("이름 | 자리 | 가게 | 벽 | 시설 | 다른 계단 | 바깥")
for s in FIT:
    rs = [rect_of(f) for f in s["flights"]] + [s["landing"]]
    hb = sorted({b[0] for b in D1["booths"] for r in rs if ov([b[2], b[3], b[4], b[5]], r)})
    hw = [i for i, w in enumerate(D1["walls"]) for r in rs if ov(w, r)]
    hf = sorted({f[1] for f in D1["facilities"] if f[0] != "gate" for r in rs if ov([f[2] - 15, f[3] - 15, 30, 30], r, 0)})
    ho = [1 for o in others for r in rs if ov(o, r)]
    out = any(r[0] < 15 or r[1] < 15 or r[0] + r[2] > 885 or r[1] + r[3] > 735 for r in rs)
    n = len(hb) + len(hw) + len(hf) + len(ho) + int(out); bad += n
    print(s["name"], [[min(r[0] for r in rs), min(r[1] for r in rs), max(r[0] + r[2] for r in rs), max(r[1] + r[3] for r in rs)]], hb or "-", hw or "-", hf or "-", len(ho) or "-", out)
if bad: print("겹침이 있어 쓰지 않아요:", bad); sys.exit(1)
if WRITE:
    st, nm = [], []
    for r, n in zip(D1["stairs"], D1["stairsNames"]):
        if n not in names: st.append(r); nm.append(n)
    shapes = [s for s in (D1.get("stairShapes") or []) if s["name"] not in names]
    for s in FIT:
        idx = []
        for f in s["flights"]: idx.append(len(st)); st.append(rect_of(f)); nm.append(s["name"])
        idx.append(len(st)); st.append(s["landing"]); nm.append(s["name"])
        shapes.append({**s, "idx": idx})
    D1["stairs"], D1["stairsNames"] = st, nm
    # 남은 모양 계단(오른쪽 위 · 아래)의 칸 번호를 새 목록에 맞춰 다시 셈
    for s in shapes:
        if s["name"] not in names: s["idx"] = [i for i, n in enumerate(nm) if n == s["name"]]
    D1["stairShapes"] = shapes
    open(P, "w", encoding="utf-8", newline="").write(json.dumps(d, ensure_ascii=False, separators=(",", ":")))
    print("1층 계단 3곳을 2층 모양으로 바꿨어요")
