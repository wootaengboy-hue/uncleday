"""페이셜 가격 페이지 · 피부관리 모음 페이지의 메뉴 분류 점검 (읽기만 해요)
사용: node tools/share-dump.js share.json 다음에  python tools/facial-audit.py share.json
  - '들어감' = 얼굴 피부관리 메뉴로 본 것 · '뺌' = 예전 규칙(관리 · 페이셜 등)에는 걸렸거나 피부 업체의 메뉴인데 이번 규칙으로 뺀 것
  - 빠뜨린 피부관리 메뉴가 없는지 '뺌' 목록을 훑어 보세요."""
import json, re, sys
sys.path.insert(0, "tools")
from treatments import face_ok, FACE_OUT
d = json.load(open(sys.argv[1] if len(sys.argv) > 1 else "share.json", encoding="utf8"))
OLD = re.compile(r"페이셜|클렌징|관리|facial|cleans|hydra|derma|detox|acne|여드름|기미|모공|진정|리프팅|수분", re.I)
def names(m):
    n = m.get("name")
    return (n.get("ko") or "", n.get("en") or "") if isinstance(n, dict) else (str(n), "")
inc, exc = [], []
for s in d["shops"]:
    for m in s.get("menu") or []:
        p = m.get("price")
        if not isinstance(p, (int, float)) or p < 10000: continue
        ko, en = names(m); nm = ko + " ¦ " + en
        row = (s.get("city"), s["id"], s.get("cat"), ko, int(p))
        if face_ok(s, nm): inc.append(row)
        elif OLD.search(nm) or s.get("cat") in ("skin", "derma"): exc.append(row)
print(f"## 들어감 {len(inc)}개")
for r in sorted(inc): print(*r, sep=" | ")
print(f"\n## 뺌 {len(exc)}개 (예전 규칙에 걸렸거나 피부 · 피부과 업체의 메뉴)")
for r in sorted(exc): print(*r, sep=" | ")
