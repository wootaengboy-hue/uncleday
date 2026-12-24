"""한시장 상점 글(items) → 칸 나눈 정보(info) 만들기.  python tools/hsj-stall-parse.py [--write]
   · data/hansijang-stalls.json 의 각 상점 글에 있는 사실만 옮겨요 (없는 값을 만들거나 번역하지 않음)
   · 이미 손으로 만든 info(256호 등)가 있으면 건드리지 않아요
   · info = {summary, items[], prices[{item,price,note?}], tips[], fixed, fixedText}  → hsj-stalls.js 의 card() 가 그려요
   · 규칙으로 못 나눈 글은 버리지 않고 tips(메모)에 그대로 남겨요
   · 정리 결과 점검용 목록은 작업물/시험파일/hsj-stalls-report.txt"""
import json, re, sys, os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
F = os.path.join(ROOT, "data", "hansijang-stalls.json")
NUM = r"\d[\d,.]*(?:만(?:\d+천)?|천)?"
PRICE = re.compile(rf"({NUM}(?:\s*[~\-～]\s*{NUM})?\s*(?:동|₫)?\s*~?)")
VI = re.compile(r"[ạảãàáâấầẩẫậăắằẳẵặẹẻẽèéêếềểễệịỉĩìíọỏõòóôốồổỗộơớờởỡợụủũùúưứừửữựỳỷỹỵđ]", re.I)


def has_unit(s): return bool(re.search(r"[만천동₫]", s))


def fix_price(p):
    p = re.sub(r"\s+", "", p).replace("～", "~")
    if re.search(r"[만천]", p) and "동" not in p and not p.endswith("~"): p += "동"
    elif re.search(r"[만천]", p) and "동" not in p and p.endswith("~"): p = p[:-1] + "동~"
    return p


def split_top(s, seps):
    """괄호 밖에서만 구분 (괄호 안의 쉼표 · 마침표는 건드리지 않음)"""
    out, cur, depth, i = [], "", 0, 0
    while i < len(s):
        c = s[i]
        if c in "([": depth += 1
        elif c in ")]": depth = max(0, depth - 1)
        if depth == 0 and any(s.startswith(x, i) for x in seps):
            sep = next(x for x in seps if s.startswith(x, i)); out.append(cur); cur = ""; i += len(sep); continue
        cur += c; i += 1
    out.append(cur)
    return [x.strip() for x in out if x.strip()]


def clean_item(t):
    t = re.sub(r"^[\s,·/+&및]+|[\s,·/+&]+$", "", t)
    t = re.sub(r"\s+", " ", t)
    t = re.sub(r"^\d층\s+", "", t)   # 앞의 "1층 " 같은 위치 말은 뺌
    return t


def parse_piece(piece, last):
    """한 조각 → (가격들, 남은 글). 가격들 = [{item, price, note?}]"""
    paren = []
    def hold(m): paren.append(m.group(1)); return f"«{len(paren) - 1}»"
    s = re.sub(r"[(（]([^()（）]*)[)）]", hold, piece)
    ms = [m for m in PRICE.finditer(s) if has_unit(m.group(1))]
    if not ms: return [], piece
    res, pos = [], 0
    for k, m in enumerate(ms):
        before = s[pos:m.start()]
        item = clean_item(re.sub(r"«\d+»", "", before))
        after_end = ms[k + 1].start() if k + 1 < len(ms) else len(s)
        after = s[m.end():after_end]
        unit = ""
        mu = re.match(r"\s*(/[^\s,·]+)", after)
        if mu: unit = mu.group(1); after = after[mu.end():]
        note = []
        for pm in re.finditer(r"«(\d+)»", after if k + 1 < len(ms) else after): note.append(paren[int(pm.group(1))])
        rest = clean_item(re.sub(r"«\d+»", "", after)) if k + 1 == len(ms) else ""
        if rest == "등": rest = ""
        if rest and len(rest) <= 14 and not re.search(r"\d", rest): note.append(rest); rest = ""
        if not item: item = last or "참고가"
        elif re.fullmatch(r"[A-Z]{1,2}", item) and last: item = re.sub(r"\s+[A-Z]{1,2}$", "", last) + " " + item   # 크기(S · L)만 있으면 앞 품목 이름을 이어 써요
        price = fix_price(m.group(1)) + unit
        d = {"item": item, "price": price}
        if note: d["note"] = " · ".join(note)
        res.append(d); last = item
        pos = m.end()
        if k + 1 == len(ms) and rest: res.append({"_rest": rest})
    left = [r["_rest"] for r in res if "_rest" in r]
    return [r for r in res if "_rest" not in r], " ".join(left)


def parse(r):
    lines = [l.strip() for l in (r.get("items") or "").split("\n") if l.strip()]
    pro, fixed_raw, det = "", "", []
    for l in lines:
        if l.startswith("품목:"): pro = l[3:].strip()
        elif l.startswith("정찰제 여부:"): fixed_raw = l.split(":", 1)[1].strip()
        else: det.append(re.sub(r"^[·•\-]\s*", "", l))
    items = []
    for t in re.split(r"[·/,]", pro):
        t = clean_item(t)
        if t and t not in items: items.append(t)
    I = {}
    fl = r.get("floor")
    if items:
        shown = "·".join(items[:3]) + (" 등" if len(items) > 3 else "")
        I["summary"] = f"{fl}층 {shown} 매장이에요."
        I["items"] = items
    prices, tips = [], []
    last = ""
    for line in det:
        for piece in split_top(line, [". ", "; "]):
            piece = piece.strip().rstrip(".")
            if not piece: continue
            if re.match(r"^\d층\s", piece) and not has_unit(piece) and (piece.endswith("명점") or piece.endswith("매장") or piece.endswith("가게") or "구역" in piece[-4:] or True) and len(piece) <= 22 and not re.search(r"\d+[만천]", piece):
                continue   # '2층 크록스·신발 명점' 처럼 위치 + 품목만 있는 말은 요약과 겹쳐서 뺌
            if re.search(r"(매장 구역|매장구역)$", piece): continue
            for sub in split_top(piece, [", "]) if has_unit(piece) else [piece]:
                ps, rest = parse_piece(sub, last)
                if ps: prices += ps; last = ps[-1]["item"]
                if rest and not ps:
                    rest = rest.strip()
                    if rest and rest not in tips: tips.append(rest)
                elif rest:
                    if rest not in tips: tips.append(rest)
    seen, up = set(), []
    for p in prices:
        k = (p["item"], p["price"])
        if k in seen: continue
        seen.add(k); up.append(p)
    # 같은 품목이 두 번 나오면(예: 하와이안 셔츠 6만~8만 / 6~8만) 값만 다른 것도 둘 다 남겨요 (자료가 둘이라 합치지 않음)
    if up: I["prices"] = up
    tips = [t for t in tips if not (t in items or t == pro)]
    if tips: I["tips"] = tips
    fr = fixed_raw
    if fr:
        if "혼재" in fr or ("정찰" in fr and "흥정" in fr and "미확인" not in fr): I["fixed"] = "mixed"; I["fixedText"] = "정찰제와 흥정이 섞여 있어요"
        elif fr.startswith("정찰제"): I["fixed"] = "fixed"
        elif fr.startswith("미확인"): I["fixed"] = "unknown"; I["fixedText"] = "흥정이 기본이에요" if "흥정 기본" in fr else ""
        elif "흥정" in fr: I["fixed"] = "bargain"; I["fixedText"] = ""
        else: I["fixed"] = "unknown"; I["fixedText"] = fr
        if not I.get("fixedText"): I.pop("fixedText", None)
    return I


if __name__ == "__main__":
    d = json.load(open(F, encoding="utf-8")); rep = []; n = 0
    for r in d:
        if r.get("info"): rep.append(f"[손으로 정리됨 · 건드리지 않음] {r['floor']}층 {r['booth']}호"); continue
        I = parse(r)
        if I: r["info"] = I; n += 1
        rep.append(f"{r['floor']}층 {r['booth']}호  | 원문: {r['items'].replace(chr(10), ' ⏎ ')}\n    → 요약: {I.get('summary')} | 품목: {I.get('items')} | 가격: " + "; ".join(f"{p['item']}={p['price']}" + (f"({p['note']})" if p.get('note') else "") for p in I.get('prices', [])) + f" | 메모: {I.get('tips')} | 정찰제: {I.get('fixed')} {I.get('fixedText', '')}")
    os.makedirs(os.path.join(ROOT, "작업물", "시험파일"), exist_ok=True)
    open(os.path.join(ROOT, "작업물", "시험파일", "hsj-stalls-report.txt"), "w", encoding="utf-8").write("\n".join(rep))
    print("정리한 상점", n, "/", len(d))
    if "--write" in sys.argv:
        raw = open(F, encoding="utf-8").read(); ind = 2 if raw.startswith("[\n  {") else None
        json.dump(d, open(F, "w", encoding="utf-8", newline=""), ensure_ascii=False, indent=ind); print("저장했어요")
