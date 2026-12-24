# 한시장 2층 계단 모양 (I · L · T) 자료를 data/hansijang.json 에 넣어요
#   기준: 다낭 한시장 2층 쇼핑 지도 캡처(참고용 · 저장소에 안 올림) 에서 읽은 모양과, 지금 계단 칸 좌표
#   a = 아래쪽 끝(1층 쪽) · b = 위쪽 끝(2층 쪽) · w = 폭 · n = 단 수 · landing = 층계단 참 · pad = 맨 위 평평한 판
#   in1 = 1층에서 계단에 들어서는 끝 · in2 = 2층에서 계단에 들어서는 끝(들)
#   연락처 · 관리자 전용 정보는 넣지 않아요 (공개 자료)
import json, os
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
P = "data/hansijang.json"
d = json.load(open(P, encoding="utf-8"))
def fl(a, b, w, n): return {"a": a, "b": b, "w": w, "n": n}
SHAPES = [
  {"name": "계단 (왼쪽 위)", "shape": "L", "flights": [fl([140, 140], [140, 80], 40, 6), fl([120, 60], [55, 60], 40, 5)], "landing": [120, 40, 40, 40], "pad": [30, 40, 25, 40], "in1": [[140, 140]], "in2": [[42, 60]]},
  {"name": "계단 (왼쪽 아래)", "shape": "L", "flights": [fl([140, 650], [140, 710], 40, 6), fl([120, 730], [30, 730], 40, 6)], "landing": [120, 710, 40, 40], "in1": [[140, 650]], "in2": [[30, 730]]},
  {"name": "계단 (오른쪽 위)", "shape": "L", "flights": [fl([856, 20], [820, 20], 40, 5), fl([800, 40], [800, 110], 40, 6)], "landing": [780, 0, 40, 40], "in1": [[856, 20]], "in2": [[800, 110]]},
  {"name": "계단 (오른쪽 아래)", "shape": "L", "flights": [fl([856, 730], [810, 730], 40, 5), fl([790, 710], [790, 650], 40, 6)], "landing": [770, 710, 40, 40], "in1": [[856, 730]], "in2": [[790, 650]]},
  {"name": "중앙 계단", "shape": "T", "flights": [fl([410, 415], [510, 415], 60, 6), fl([535, 355], [535, 270], 50, 6), fl([535, 475], [535, 560], 50, 6)], "landing": [510, 355, 50, 120], "in1": [[410, 415]], "in2": [[535, 270], [535, 560]]},
]
def rect(f):
    (ax, ay), (bx, by), w = f["a"], f["b"], f["w"]
    return [min(ax, bx), ay - w // 2, abs(bx - ax), w] if ay == by else [ax - w // 2, min(ay, by), w, abs(by - ay)]
f2 = d["2"]; rims = [(r, n) for r, n in zip(f2["stairs"], f2["stairsNames"]) if "난간" in n]
st, nm = [], []
for k, s in enumerate(SHAPES):
    idx = []
    for f in s["flights"]: f["rect"] = rect(f); idx.append(len(st)); st.append(f["rect"]); nm.append(s["name"])
    idx.append(len(st)); st.append(s["landing"]); nm.append(s["name"])
    if s.get("pad"): idx.append(len(st)); st.append(s["pad"]); nm.append(s["name"])
    s["idx"] = idx
    for f in s["flights"]: del f["rect"]
for r, n in rims: st.append(r); nm.append(n)
f2["stairs"] = st; f2["stairsNames"] = nm; f2["stairShapes"] = SHAPES
open(P, "w", encoding="utf-8", newline="").write(json.dumps(d, ensure_ascii=False, separators=(",", ":")))
print("계단 칸", len(st), "· 모양", len(SHAPES))
