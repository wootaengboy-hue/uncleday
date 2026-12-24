"""업체 메뉴 가격 이상값 점검 (읽기만 해요 · 데이터는 안 바꿔요)
사용: node tools/share-dump.js share.json 다음에  python tools/price-audit.py share.json
  1) 10,000동 미만 가격  2) 한 업체 안에서 최저가와 최고가가 100배 이상 차이 나는 곳  3) 10,000 ~ 30,000동 (참고)
"""
import json, sys
FLOOR = 10000
d = json.load(open(sys.argv[1] if len(sys.argv) > 1 else "share.json", encoding="utf8"))
def nm(m):
    n = m.get("name")
    return (n.get("ko") or n.get("en") or "") if isinstance(n, dict) else str(n)
def rows():
    for s in d["shops"]:
        for m in s.get("menu") or []:
            p = m.get("price")
            if isinstance(p, (int, float)) and p > 0: yield s, m, p
print(f"## 1) {FLOOR:,}동 미만 (업체 id | 도시 | 분야 | 메뉴 | 시간 | 가격)")
for s, m, p in rows():
    if p < FLOOR: print(s["id"], "|", s.get("city"), "|", s.get("cat"), "|", nm(m), "|", m.get("min"), "|", int(p))
print("\n## 2) 한 업체 안 최저 · 최고가 100배 이상 차이")
for s in d["shops"]:
    ps = [(m["price"], nm(m)) for m in s.get("menu") or [] if isinstance(m.get("price"), (int, float)) and m["price"] > 0]
    if len(ps) >= 2:
        lo, hi = min(ps), max(ps)
        if hi[0] / lo[0] >= 100: print(s["id"], s.get("city"), lo, hi, round(hi[0] / lo[0]))
print(f"\n## 3) {FLOOR:,} ~ 29,999동 (참고)")
for s, m, p in rows():
    if FLOOR <= p < 30000: print(s["id"], "|", s.get("city"), "|", nm(m), "|", int(p))
