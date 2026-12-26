#!/usr/bin/env python3
"""환율 받기 → data/fx.json (VND 1동 = 각 통화 얼마) · 하루 한 번 · 키 없음 · 실패하면 지난 파일 그대로.
출처 1: open.er-api.com (ExchangeRate-API 열린 주소 · 출처 표시 필수 · 하루 한 번만 요청)
출처 2(예비): jsDelivr 의 fawazahmed0 currency-api
USD 를 기준으로 받아 VND 로 나눠요 (작은 숫자 반올림 오차를 줄이려고).
"""
import json, os, sys, time, urllib.request
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data", "fx.json")
CUR = ["KRW", "USD", "JPY", "CNY", "TWD", "RUB", "EUR", "INR", "THB", "IDR", "SGD", "AUD", "GBP"]
MAXJUMP = 0.20   # 지난 값과 20% 넘게 다르면 저장하지 않아요

def get(url):
    req = urllib.request.Request(url, headers={"User-Agent": "uncleday-fx/1.0"})
    with urllib.request.urlopen(req, timeout=25) as r:
        return json.load(r)

def from_er():
    d = get("https://open.er-api.com/v6/latest/USD")
    if d.get("result") != "success": raise ValueError("er-api 실패")
    r = d["rates"]; vnd = float(r["VND"])
    day = time.strftime("%Y-%m-%d", time.strptime(d["time_last_update_utc"], "%a, %d %b %Y %H:%M:%S %z"))
    return day, {c: float(r[c]) / vnd for c in CUR}, "exchangerate-api"

def from_fawaz():
    d = get("https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.min.json")
    r = d["usd"]; vnd = float(r["vnd"])
    return d["date"], {c: float(r[c.lower()]) / vnd for c in CUR}, "currency-api"

def main():
    old = {}
    try: old = json.load(open(OUT, encoding="utf-8"))
    except Exception: pass
    if old.get("fetched") == time.strftime("%Y-%m-%d", time.gmtime()) and "--force" not in sys.argv:
        print("오늘 이미 받음 — 건너뜀"); return 0
    got = None
    for fn in (from_er, from_fawaz):
        try: got = fn(); break
        except Exception as e: print("환율 출처 실패:", fn.__name__, e)
    if not got: print("환율을 못 받음 — 지난 파일 유지"); return 0
    day, rates, src = got
    for c, v in rates.items():
        if not (v > 0): print("값 이상:", c, v); return 0
        o = (old.get("vnd") or {}).get(c)
        if o and abs(v / o - 1) > MAXJUMP:
            print(f"{c} 가 지난 값과 {abs(v/o-1):.0%} 달라서 저장하지 않음 — 지난 파일 유지"); return 0
    out = {"date": day, "fetched": time.strftime("%Y-%m-%d", time.gmtime()), "source": src, "vnd": {c: float("%.6g" % v) for c, v in rates.items()}}
    json.dump(out, open(OUT, "w", encoding="utf-8", newline="\n"), ensure_ascii=False, indent=1); open(OUT, "a").write("\n")
    print("환율 저장:", day, src); return 0

if __name__ == "__main__": sys.exit(main())
