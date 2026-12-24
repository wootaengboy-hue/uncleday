# 한시장 L · T 계단 자료 점검: 계단 표 · 1층↔2층 짝 · 겹침 · 쇼핑 지도 비교 (자료만 · 화면 없음)
#   사용: python tools/hsj-stair-shape-check.py   (결과 표를 출력하고, 어긋나면 종료 코드 1)
import json, sys
j = json.load(open("data/hansijang.json", encoding="utf8"))
D1, D2 = j["1"], j["2"]; bad = 0
def ov(a, b, m=0.5): return a[0] < b[0] + b[2] - m and b[0] < a[0] + a[2] - m and a[1] < b[1] + b[3] - m and b[1] < a[1] + a[3] - m
print("① 계단 표")
print("층 | 이름 | 모양 | 2층 입구(in2) | 방향 | 1층 짝")
names1 = {n: D1["stairs"][i] for i, n in enumerate(D1["stairsNames"]) if "난간" not in n}
for i, n in enumerate(D1["stairsNames"]): print(f"1 | {n} | I | - | 위(▲ 2층) | -")
for s in D2["stairShapes"]:
    print(f"2 | {s['name']} | {s['shape']} | {s['in2']} | 아래(▼ 1층) | {'있음' if s['name'] in names1 else '없음'}")
print("\n② 1층 · 2층 짝 위치 차이(계단 중심 좌표 차이 · 1층은 I 모양 그대로)")
for s in D2["stairShapes"]:
    if s["name"] in names1:
        a = names1[s["name"]]; r = [D2["stairs"][i] for i in s["idx"]]
        x0 = min(q[0] for q in r); y0 = min(q[1] for q in r); x1 = max(q[0] + q[2] for q in r); y1 = max(q[1] + q[3] for q in r)
        c2 = ((x0 + x1) / 2, (y0 + y1) / 2); c1 = (a[0] + a[2] / 2, a[1] + a[3] / 2)
        print(f"  {s['name']}: 1층 중심 {c1} · 2층 중심 {c2} · 차이 ({c2[0]-c1[0]:.0f}, {c2[1]-c1[1]:.0f})")
print("\n③ 겹침 (계단 칸 × 가게 · 중앙 마당 테두리 · 다른 계단)")
for s in D2["stairShapes"]:
    rs = [D2["stairs"][i] for i in s["idx"]]; hit = []
    for q in rs:
        for b in D2["booths"]:
            if ov(q, [b[2], b[3], b[4], b[5]]): hit.append("가게 " + b[0])
        for k, o in enumerate(D2["stairs"]):
            if o is not q and k not in s["idx"] and ov(q, o) and "난간" in D2["stairsNames"][k] and s["name"] != D2["stairsNames"][k]: hit.append("테두리 " + str(k))
    for t in D2["stairShapes"]:
        if t is not s:
            for q in rs:
                for o in [D2["stairs"][i] for i in t["idx"]]:
                    if ov(q, o): hit.append("다른 계단 " + t["name"])
    print(f"  {s['name']}: 겹침 {len(set(hit))}개 {sorted(set(hit))[:6]}"); bad += len(set(hit))
print("\n④ 쇼핑 지도(참고 캡처)와 위치 비교 · 0~1 좌표 (지도 바깥 파란 테두리 안쪽을 0~1로 · 쇼핑 지도는 도식이라 축척이 달라요)")
# 쇼핑 지도 캡처에서 눈으로 잰 계단 중심 (캡처 픽셀: 테두리 x 2~455 · y 80~447) → 0~1
MAP = {"계단 (왼쪽 위)": (22, 100), "계단 (오른쪽 위)": (420, 95), "계단 (왼쪽 아래)": (50, 413), "계단 (오른쪽 아래)": (415, 415), "중앙 계단": (290, 258)}
W, H = D2["size"]; tol = 0.05; over = []
for s in D2["stairShapes"]:
    r = [D2["stairs"][i] for i in s["idx"]]
    cx = (min(q[0] for q in r) + max(q[0] + q[2] for q in r)) / 2 / W; cy = (min(q[1] for q in r) + max(q[1] + q[3] for q in r)) / 2 / H
    mx, my = (MAP[s["name"]][0] - 2) / 453, (MAP[s["name"]][1] - 80) / 367
    dx, dy = cx - mx, cy - my; flag = "초과" if max(abs(dx), abs(dy)) > tol else "ok"
    print(f"  {s['name']}: 사이트 ({cx:.3f}, {cy:.3f}) · 지도 ({mx:.3f}, {my:.3f}) · 차이 ({dx:+.3f}, {dy:+.3f}) {flag}")
    if flag == "초과": over.append(s["name"])
print("  5% 초과:", over or "없음")
sys.exit(1 if bad else 0)
