"""여행자 정보 · ATM 찾기: 오픈스트리트맵(OpenStreetMap)의 공개 지도 정보에서 도시 주변 ATM 위치를 가져와요.
   - 라이선스: ODbL. 쓰는 곳마다 '© OpenStreetMap contributors' 출처를 꼭 밝혀요.
   - amenity=atm 의 이름 · 운영 주체(operator · brand · network) · 위치만 써요. 전화번호 · 웹사이트 · 사진은 가져오지 않아요. 구글 지도 자료는 쓰지 않아요.
   - 도시는 cities.js 에 있는 도시(hidden 제외)를 전부 따라가요 → 새 도시를 더하면 다음 갱신 때 ATM 도 같이 받아요.
   - 도시 중심에서 반경 ATM_KM(기본 15km) 안만 받아요 (도시 줄에 "atmKm": 숫자 를 넣으면 그 도시만 바꿔요).
   - 운영은행 이름은 data/atm-matrix.json 의 은행 사전(aliases)으로 은행 키로 묶어요. 못 묶으면 빈 칸('은행 미확인').
   - 일주일에 한 번만 새로 받아요 (Overpass 서버에 부담을 주지 않게). 실패하면 지난번 자료를 그대로 써요.
   사용: python3 tools/atm-fetch.py [--force] [--report]   (--report = 받은 자료 요약만 다시 보기)"""
import json, os, re, sys, time, math, unicodedata, urllib.request, urllib.parse, datetime
OUT = "data/atm-vn.json"; MATRIX = "data/atm-matrix.json"; CITIES_JS = "cities.js"
ATM_KM = 15
STEP = 0.05
KM_OF = {"hcm": 20, "sapa": 5, "hoian": 10}    # 도시별 반경(km): 호치민은 시내 전체 · 사파는 사파 시내 · 호이안은 구시가지 + 안방 · 끄어다이 해변
DROP = 0.7          # 지난번보다 이만큼 이상 줄면 새 자료로 덮지 않아요
ENDPOINTS = ["https://z.overpass-api.de/api/interpreter", "https://overpass-api.de/api/interpreter", "https://overpass.private.coffee/api/interpreter", "https://maps.mail.ru/osm/tools/overpass/api/interpreter", "https://overpass.kumi.systems/api/interpreter"]
KEEP_DAYS = 90      # 한 번 안 보였다고 바로 지우지 않아요 (OSM 응답이 그때그때 달라요)

def cities():
    s = open(CITIES_JS, encoding="utf8").read()
    m = re.search(r"const CITY_DB = (\[.*?\n\]);", s, re.S)
    return [c for c in json.loads(m.group(1)) if c.get("status") != "hidden"]

def strip(s):
    s = unicodedata.normalize("NFD", s or "").replace("đ", "d").replace("Đ", "D")
    s = "".join(ch for ch in s if unicodedata.category(ch) != "Mn")
    return re.sub(r"\s+", " ", re.sub(r"[^a-z0-9가-힣 ]+", " ", s.lower())).strip()

def load_dict():
    m = json.load(open(MATRIX, encoding="utf8"))
    rules = []
    for key, b in m["banks"].items():
        for a in b.get("aliases", []):
            a = strip(a)
            if a: rules.append((key, re.compile(r"(?<![a-z0-9])" + re.escape(a).replace(r"\ ", " ") + r"(?![a-z0-9])")))
    return rules

def bank_of(rules, tags):
    # operator → brand → network → name 순서로 첫 번째로 은행이 가려지는 것을 써요 (긴 이름이 먼저 맞도록 정렬해 둠)
    for k in ("operator", "operator:en", "operator:vi", "brand", "brand:en", "brand:vi", "network", "name", "name:en", "name:vi"):
        v = strip(tags.get(k, ""))
        if not v: continue
        for key, rx in rules:
            if rx.search(v): return key
    return ""

def km(a, b):
    p = math.pi / 180; x = (b[1] - a[1]) * p * math.cos((a[0] + b[0]) / 2 * p); y = (b[0] - a[0]) * p
    return 6371 * math.hypot(x, y)

def cells(c):
    """도시 중심 반경 안을 작은 칸(약 0.05도 ≈ 5.5km)으로 나눠요 → 큰 도시도 서버가 한 번에 못 버티는 일이 없어요."""
    lat, lon = c["geo"]; r = KM_OF.get(c["id"], c.get("atmKm", ATM_KM))
    dlat = r / 111.0; dlon = r / (111.0 * math.cos(lat * math.pi / 180))
    s0, n0, w0, e0 = lat - dlat, lat + dlat, lon - dlon, lon + dlon
    out = []; la = s0
    while la < n0:
        lo = w0
        while lo < e0:
            out.append((round(la, 4), round(lo, 4), round(min(la + STEP, n0), 4), round(min(lo + STEP, e0), 4))); lo += STEP
        la += STEP
    return out

_good = [0]
def fetch_cell(box):
    """한 칸 받기: 서버를 바꿔 가며 3번(5초 · 20초 · 60초 간격). 200 이어도 remark(서버 오류 문구)가 있으면 실패로 봐요. 0곳도 정상 응답일 때만 0곳이에요."""
    data = urllib.parse.urlencode({"data": f'[out:json][timeout:60];nwr["amenity"="atm"]({box[0]},{box[1]},{box[2]},{box[3]});out center tags;'}).encode()
    for wait in (5, 20, 60, None):
        for i in range(len(ENDPOINTS)):
            ep = ENDPOINTS[(_good[0] + i) % len(ENDPOINTS)]
            try:
                req = urllib.request.Request(ep, data=data, headers={"User-Agent": "uncleday-osm/1.0 (+https://www.uncleday.com)"})
                with urllib.request.urlopen(req, timeout=90) as r: j = json.load(r)
                if j.get("remark") or "elements" not in j: raise RuntimeError(str(j.get("remark", "no elements"))[:80])
                _good[0] = (_good[0] + i) % len(ENDPOINTS); return j["elements"]
            except Exception as ex: print("  실패", ep.split("/")[2], str(ex)[:70], flush=True)
        if wait is None: return None
        time.sleep(wait)
    return None

def load_pbf(path):
    """--pbf 파일.osm.pbf : Overpass 서버가 꽉 찼을 때 쓰는 대체 방법이에요. Geofabrik 의 베트남 지도 파일(공개 · ODbL)에서 ATM 만 뽑아요. (pip install osmium 필요)"""
    import osmium
    out = []
    for o in osmium.FileProcessor(path, osmium.osm.NODE | osmium.osm.WAY).with_locations().with_filter(osmium.filter.TagFilter(("amenity", "atm"))):
        tg = {t.k: t.v for t in o.tags}
        if o.is_node(): la, lo, ty = o.location.lat, o.location.lon, "node"
        else:
            try: la, lo, ty = o.nodes[0].location.lat, o.nodes[0].location.lon, "way"
            except Exception: continue
        out.append({"type": ty, "id": o.id, "lat": la, "lon": lo, "tags": tg})
    return out

PBF_ELS = None

def wait_server(max_min=5):
    """서버가 꽉 차 있으면 시작하지 않고 기다려요 (1분마다 작은 조회로 확인). 끝내 안 되면 False."""
    t0 = time.time()
    while time.time() - t0 < max_min * 60:
        if fetch_cell((10.77, 106.69, 10.80, 106.72)) is not None: return True
        print("  서버가 바빠요 → 1분 뒤 다시 확인", flush=True); time.sleep(60)
    return False

def fetch(c):
    """반환: (원소 목록, 실패한 칸 목록)"""
    els = {}; bad = []; lat0, lon0 = c["geo"]; r = KM_OF.get(c["id"], c.get("atmKm", ATM_KM))
    if PBF_ELS is not None:
        return [e for e in PBF_ELS if km((lat0, lon0), (e["lat"], e["lon"])) <= r], []
    for box in cells(c):
        got = fetch_cell(box)
        if got is None: bad.append(box); continue
        for e in got:
            la = e.get("lat") or (e.get("center") or {}).get("lat"); lo = e.get("lon") or (e.get("center") or {}).get("lon")
            if la is None or lo is None or km((lat0, lon0), (la, lo)) > r: continue    # 사각형 모서리는 버려요 (반경 원 안만)
            els[f"{e['type'][0]}{e['id']}"] = e
        time.sleep(1)
    return list(els.values()), bad

ATTEMPT = ".cache-atm/attempt"      # 마지막으로 '시도한' 시각 (성공 여부와 상관없이) · 워크플로의 캐시로 실행 사이에 이어져요
def tried_recently(hours=24):
    try: return datetime.datetime.fromisoformat(open(ATTEMPT).read().strip()) > datetime.datetime.now(datetime.timezone.utc).replace(tzinfo=None) - datetime.timedelta(hours=hours)
    except Exception: return False
def mark_attempt():
    try: os.makedirs(os.path.dirname(ATTEMPT), exist_ok=True); open(ATTEMPT, "w").write(datetime.datetime.now(datetime.timezone.utc).replace(tzinfo=None).replace(microsecond=0).isoformat())
    except Exception: pass
def fresh(cs):
    if "--force" in sys.argv or not os.path.exists(OUT): return False
    try:
        o = json.load(open(OUT)); t = o.get("fetched", "")
        if any(c["id"] not in o.get("cities", {}) for c in cs): return False   # 새로 생긴 도시가 있으면 다시
        if o.get("matrix") != json.load(open(MATRIX, encoding="utf8")).get("version"): return False   # 은행 사전이 바뀌면 다시 묶기
        return datetime.datetime.fromisoformat(t) > datetime.datetime.now(datetime.timezone.utc).replace(tzinfo=None) - datetime.timedelta(days=7)
    except Exception: return False

def report(o):
    banks = json.load(open(MATRIX, encoding="utf8"))["banks"]; rows = o["atms"]
    print("받은 날:", o["fetched"], "· 전체 ATM", len(rows))
    tab = [k for k, b in banks.items() if b.get("table")]
    print("\n[도시별]  전체 · 표 10개 은행 · 표에 없는 은행 · 은행 미확인")
    for cid, n in o["cities"].items():
        r = [x for x in rows if x[5] == cid]
        t = sum(1 for x in r if x[3] in tab); other = sum(1 for x in r if x[3] and x[3] not in tab); un = sum(1 for x in r if not x[3])
        print(f"  {cid:9s} {len(r):5d} · {t:5d} ({t / len(r) * 100 if r else 0:4.1f}%) · {other:5d} · {un:5d}")
    print("\n[은행별]")
    cnt = {}
    for x in rows: cnt[x[3]] = cnt.get(x[3], 0) + 1
    for k in tab: print(f"  {banks[k]['en']:12s} {cnt.get(k, 0)}")
    print("  (표에 없는 은행)", ", ".join(f"{banks[k]['en']} {n}" for k, n in sorted(cnt.items(), key=lambda t: -t[1]) if k and k not in tab))
    print("  (은행 미확인)", cnt.get("", 0))

if __name__ == "__main__":
    cs = cities()
    if "--report" in sys.argv: report(json.load(open(OUT))); sys.exit(0)
    if fresh(cs): print("ATM 자료가 아직 최신이에요 (7일 안)"); sys.exit(0)
    if "--force" not in sys.argv and "--pbf" not in sys.argv and tried_recently(): print("24시간 안에 한 번 시도했어요 → 이번에는 건너뛰고 지난 자료 유지"); sys.exit(0)
    mark_attempt()
    rules = load_dict(); ver = json.load(open(MATRIX, encoding="utf8")).get("version")
    old = json.load(open(OUT)) if os.path.exists(OUT) else {"atms": [], "cities": {}}
    old_by = {x[0]: x for x in old.get("atms", [])}
    centers = {c["id"]: c["geo"] for c in cs}
    if "--pbf" in sys.argv: PBF_ELS = load_pbf(sys.argv[sys.argv.index("--pbf") + 1]); print("지도 파일에서 ATM", len(PBF_ELS), "곳 읽음", flush=True)
    elif not wait_server(): print("OSM 서버가 계속 바빠서 이번에는 받지 못했어요 → 지난 자료 유지"); sys.exit(2)
    seen = {}; ok_city = {}; stats = {}; today = datetime.date.today(); warns = []
    for c in cs:
        cid = c["id"]; print(cid, "받는 중 …", flush=True)
        els, bad = fetch(c)
        oldn = sum(1 for x in old.get("atms", []) if x[5] == cid)
        st = {"raw": len(els), "bad_cells": len(bad), "complete": not bad}
        if not els and (oldn or bad): ok_city[cid] = False; warns.append(f"{cid}: 0곳 → 실패로 처리, 지난 자료 유지 ({oldn}곳)")
        elif oldn >= 10 and len(els) <= oldn * (1 - DROP): ok_city[cid] = False; warns.append(f"{cid}: {oldn}곳 → {len(els)}곳으로 70% 이상 줄어서 지난 자료 유지")
        elif not els: ok_city[cid] = False; warns.append(f"{cid}: 0곳 (OSM 에 없거나 받기 실패) → 저장하지 않음")
        else: ok_city[cid] = not bad
        if bad: warns.append(f"{cid}: 실패한 칸 {len(bad)}개 → 불완전 " + str(bad[:6]))
        if ok_city[cid] or (els and bad and not (oldn >= 10 and len(els) <= oldn * (1 - DROP))):
            for aid, e in els.items() if isinstance(els, dict) else [(f"{e['type'][0]}{e['id']}", e) for e in els]:
                tg = e.get("tags") or {}
                lat = e.get("lat") or (e.get("center") or {}).get("lat"); lon = e.get("lon") or (e.get("center") or {}).get("lon")
                seen.setdefault(aid, [aid, round(lat, 6), round(lon, 6), bank_of(rules, tg), (tg.get("operator") or tg.get("brand") or tg.get("network") or tg.get("name") or "")[:48], "", ""])
        stats[cid] = st; print(cid, "받음", len(els), "곳 · 실패한 칸", len(bad), flush=True)
    for x in seen.values():       # 두 도시 반경이 겹쳐도 가장 가까운 도시 중심에 한 번만
        x[5] = min(centers, key=lambda k: km(centers[k], (x[1], x[2])))
    for cid in stats: stats[cid]["final"] = sum(1 for x in seen.values() if x[5] == cid)
    rows = list(seen.values())
    # 이번에 안 보인 ATM: 그 도시를 완전히 받았을 때만 gone 표시, KEEP_DAYS 일 넘으면 뺌 · 실패 · 불완전 도시는 지난 자료 그대로
    for aid, x in old_by.items():
        if aid in seen: continue
        og = x[6] if len(x) > 6 and x[6] else ""
        g = (og or today.isoformat()) if ok_city.get(x[5], False) else og
        if g and (today - datetime.date.fromisoformat(g)).days > KEEP_DAYS: continue
        rows.append([x[0], x[1], x[2], bank_of(rules, {"operator": x[4]}) or x[3], x[4], x[5], g])
    rows.sort(key=lambda x: x[0])
    for x in rows:
        if not x[6]: x.pop()                                                   # gone 칸은 있을 때만
    cities_out = {c["id"]: {"geo": c["geo"], "km": KM_OF.get(c["id"], c.get("atmKm", ATM_KM))} for c in cs}
    out = {"fetched": datetime.datetime.now(datetime.timezone.utc).replace(tzinfo=None).replace(microsecond=0).isoformat(), "matrix": ver,
           "license": "© OpenStreetMap contributors, ODbL 1.0", "cols": ["id", "lat", "lon", "bank", "operator", "city"], "cities": cities_out, "stats": stats, "atms": rows}
    if not rows: print("받은 ATM 이 하나도 없어서 저장하지 않아요"); sys.exit(1)
    os.makedirs("data", exist_ok=True)
    json.dump(out, open(OUT, "w", encoding="utf8"), ensure_ascii=False, separators=(",", ":"))
    report(out)
    print("\n[겹침 제거 전 → 후 · 실패한 칸]")
    for k, v in stats.items(): print(f"  {k:9s} {v['raw']:5d} → {v['final']:5d} · 실패 칸 {v['bad_cells']}")
    print("\n[경고]"); [print(" ", w) for w in warns] or print("  없음")
