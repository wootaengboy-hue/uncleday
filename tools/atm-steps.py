# -*- coding: utf-8 -*-
"""은행별 ATM 사용 단계(steps)를 data/atm-matrix.json 에 채워요.
조사 내용은 같은 파일의 guide(글자 순서)와 같아요. 새 은행 = 아래 BANKS 에 한 항목 추가 후 `python tools/atm-steps.py`.
화면 그림은 travel-bank.js 가 kind 별 부품으로 직접 그려요 (은행 로고 · ATM 사진 · 카드사 이미지 안 씀)."""
import json, sys
P = "data/atm-matrix.json"

def prep():  return {"k": "idle", "t": "카드를 넣기 전에는 화면을 누르지 않아요", "d": "처음 화면에서는 아무 버튼도 누르지 말고 카드부터 넣어요.", "scr": "Please insert your card", "slot": "card", "warn": True}
def card():  return {"k": "idle", "t": "카드를 넣어요", "d": "카드를 카드 투입구에 끝까지 넣어요.", "scr": "Please insert your card", "slot": "card"}
def lang(lg, extra=None):
    opts = ["English", "Tiếng Việt"] + (extra or [])
    return {"k": "menu", "t": "언어를 골라요", "d": "화면에 %s 를 눌러요." % lg, "scr": "Select language", "opts": opts, "hit": lg}
def nolang(): return {"k": "info", "t": "언어 고르는 단계가 없어요", "d": "화면에 베트남어와 영어가 함께 나와요. 바로 다음 단계로 가요.", "scr": "Tiếng Việt / English", "lines": ["Nhập mã PIN", "Enter your PIN"]}
def pin(fmt, enter="ENTER", auto=False):
    d = {"k": "pin", "t": "비밀번호를 눌러요", "scr": "Enter your PIN", "fmt": fmt, "hit": enter}
    if fmt == "4+00":
        d["d"] = "비밀번호 4자리 뒤에 00을 붙여 6자리를 눌러요." + (" 이 ATM은 ENTER 없이 자동으로 넘어가요." if auto else " 그다음 녹색 %s 버튼이에요." % enter)
    elif fmt == "both":
        d["d"] = "4자리 + ENTER(또는 OK), 4자리 + 00(6자리) + ENTER(또는 OK) 두 방식 모두 돼요."
    else:
        d["d"] = "비밀번호 4자리를 누르고 %s 버튼이에요." % enter
    if auto: d["auto"] = True
    return d
def menu(t, d, scr, opts, hit, **kw): x = {"k": "menu", "t": t, "d": d, "scr": scr, "opts": opts, "hit": hit}; x.update(kw); return x
def amount(d, opts, hit="", **kw):
    kw.pop("note_", None); x = {"k": "amount", "t": "금액을 골라요", "d": d, "scr": "Select amount", "opts": opts, "hit": hit}; x.update(kw); return x
def receipt(yes, no, hit, scr="Print receipt?"): return {"k": "yesno", "t": "영수증을 고르거나 건너뛰어요", "d": "영수증이 필요하면 %s, 필요 없으면 %s 를 눌러요." % (yes, no), "scr": scr, "opts": [yes, no], "hit": hit}
def take(order): return {"k": "take", "t": "순서대로 받아요", "d": " → ".join(order) + " 순서로 받아요. 카드는 꼭 챙겨요.", "scr": "Please take your card", "order": order, "slot": "all"}
def serial(): return {"k": "yesno", "t": "한 번 더 뽑을지 물어봐요", "d": "더 뽑지 않으면 NO 를 누르고 카드를 꼭 챙겨요.", "scr": "Another transaction?", "opts": ["YES", "NO"], "hit": "NO", "warn": True}
def note(t, d, scr, hit, lines=None): return {"k": "info", "t": t, "d": d, "scr": scr, "hit": hit, "lines": lines or []}

K = ["card"]
A = lambda *a: list(a)
BANKS = {
 "vpbank": {"steps": [prep(), card(), lang("English"), pin("4", "OK"), menu("Withdrawal", "Withdrawal 을 눌러요.", "Select transaction", ["Withdrawal", "Balance inquiry", "Transfer"], "Withdrawal"), menu("계좌 종류", "Current account 를 눌러요.", "Select account", ["Current account", "Saving account"], "Current account"), amount("100,000 ~ 5,000,000 ₫ 중에서 골라요.", ["100,000", "500,000", "1,000,000", "2,000,000", "3,000,000", "5,000,000"]), receipt("OK", "NO", "OK"), take(["카드", "영수증", "현금"])]},
 "eximbank": {"serial": True, "steps": [prep(), card(), nolang(), pin("4+00"), menu("Current → Cash Withdrawal", "Current 을 누르고, 이어서 Cash Withdrawal 을 눌러요.", "Select account", ["Current", "Saving"], "Current"), receipt("YES", "NO", "YES"), amount("100,000 ~ 2,000,000 ₫ · '기타' 버튼으로 3,000,000 ₫ 까지 가능해요.", ["100,000", "500,000", "1,000,000", "2,000,000", "Other"], "", note_="기타 = 300만동"), take(["영수증", "현금"]), serial()]},
 "vietbank": {"steps": [prep(), card(), lang("English"), pin("4", "ENTER"), menu("Cash Withdrawal", "Cash Withdrawal 을 눌러요.", "Select transaction", ["Cash Withdrawal", "Balance inquiry", "Transfer"], "Cash Withdrawal"), menu("계좌 종류", "Saving account 를 눌러요.", "Select account", ["Saving account", "Current account"], "Saving account"), amount("50,000 ~ 3,000,000 ₫ 중에서 골라요.", ["50,000", "100,000", "500,000", "1,000,000", "2,000,000", "3,000,000"]), receipt("YES", "NO", "YES"), take(["카드", "현금", "영수증"])]},
 "ocb": {"steps": [prep(), card(), lang("English"), pin("4+00"), menu("Cash Withdrawal", "Cash Withdrawal 을 눌러요.", "Select transaction", ["Cash Withdrawal", "Balance inquiry"], "Cash Withdrawal"), note("수수료 안내 화면", "수수료 안내 화면이 나와요. 내용을 확인하고 YES 를 눌러요.", "Fee notice", "YES", ["Transaction fee", "Continue?"]), menu("계좌 종류", "Saving account 를 눌러요.", "Select account", ["Saving account", "Current account"], "Saving account"), amount("100,000 ~ 3,000,000 ₫ 중에서 골라요.", ["100,000", "500,000", "1,000,000", "2,000,000", "3,000,000"]), receipt("YES", "NO", "YES"), take(["카드", "현금", "영수증"])], "fee": True},
 "shinhan": {"steps": [prep(), card(), lang("한국어", ["한국어"]), note("주의사항 화면", "자동화 코너 이용 시 주의사항 화면에서 확인 버튼을 눌러요.", "Notice", "확인", ["자동화 코너 이용 시 주의사항"]), pin("4+00"), menu("출금", "출금 버튼 → 영수증 예/아니오 → 예금 출금 버튼 순서예요.", "메뉴 선택", ["출금", "잔액조회", "이체"], "출금"), amount("10만동 · 50만동 단위로 +/- 를 눌러 조절하고 확인을 눌러요. 최대 300만동이에요.", ["+ 100,000", "+ 500,000", "- 100,000", "- 500,000"], "확인", ko=True), note("지폐 매수 입력", "금액 확인 화면에서 입력 버튼을 누르고, 지폐 매수를 숫자 키패드로 누른 뒤 입력 버튼을 눌러요.", "금액 확인", "입력", ["금액 확인"]), take(["카드", "영수증", "현금"])]},
 "abbank": {"serial": True, "steps": [prep(), card(), lang("English"), pin("4+00"), menu("Cash Withdrawal → Saving account", "Cash Withdrawal 을 누르고 이어서 Saving account 를 눌러요.", "Select account", ["Saving account", "Current account"], "Saving account"), amount("100,000 ~ 2,000,000 ₫ 중에서 골라요.", ["100,000", "500,000", "1,000,000", "2,000,000"]), receipt("YES", "NO", "YES"), take(["현금", "영수증"]), serial()]},
 "scb": {"serial": True, "steps": [prep(), card(), lang("English"), pin("4+00", auto=True), menu("Cash Withdrawal → Default account", "Cash Withdrawal 을 누르고 이어서 Default account 를 눌러요.", "Select account", ["Default account"], "Default account"), amount("100,000 ~ 2,000,000 ₫ 중에서 골라요.", ["100,000", "500,000", "1,000,000", "2,000,000"]), receipt("YES", "NO", "YES"), take(["현금", "영수증"]), serial()]},
 "bidv": {"touch": True, "fee": True, "steps": [prep(), card(), lang("한국어", ["한국어"]), note("복제 주의 안내", "카드 불법 복제 주의 안내 화면에서 다음을 눌러요. 기기에 따라 이 화면이 없어요.", "Anti-skimming notice", "다음", ["카드 불법 복제 주의"]), pin("both", "ENTER"), menu("수수료 안내 → 현금 인출", "Enter(수수료 안내) → 현금 인출 → 기본 계좌 순서예요.", "Select transaction", ["현금 인출", "잔액 조회"], "현금 인출", fee=True), amount("100,000 ~ 2,000,000 ₫ · 기타 버튼 3,000,000 ₫ · 터치식 ATM은 5,000,000 ₫ 까지예요.", ["100,000", "500,000", "1,000,000", "2,000,000", "기타"], ""), receipt("예", "아니오", "아니오", "영수증 출력 (+500₫)"), take(["카드", "현금"])]},
 "vietinbank": {"serial": True, "touch": True, "steps": [prep(), card(), lang("English", ["한국어"]), pin("4+00", "ENTER"), menu("Cash Withdrawal → Checking", "Cash Withdrawal(인출)을 누르고 이어서 Checking(예금)을 눌러요.", "Select account", ["Checking", "Saving"], "Checking"), amount("200,000 ~ 2,000,000 ₫ · 기타 버튼 3,000,000 ₫ 까지예요.", ["200,000", "500,000", "1,000,000", "2,000,000", "Other"]), {"k": "yesno", "t": "영수증 화면은 기기마다 달라요", "d": "NEXT/CANCEL, YES/NO, 예/아니오 중 기기에 나온 말로 골라요.", "scr": "Print receipt?", "opts": ["YES", "NO"], "hit": "YES"}, take(["현금", "영수증"]), {"k": "yesno", "t": "한 번 더 뽑을지 물어봐요", "d": "Continue 는 계속, Exit 는 취소하고 카드를 받아요. 카드는 꼭 챙겨요.", "scr": "Continue?", "opts": ["Continue", "Exit"], "hit": "Exit", "warn": True}]},
 "agribank": {"steps": [prep(), card(), lang("English"), pin("4+00"), menu("Cash Withdrawal", "Cash Withdrawal 을 눌러요.", "Select transaction", ["Cash Withdrawal", "Balance inquiry"], "Cash Withdrawal"), menu("계좌 종류", "Default account 를 눌러요.", "Select account", ["Default account"], "Default account"), {"k": "amount", "t": "금액을 직접 눌러요", "d": "300만동을 뽑으려면 키패드로 3,000,000 을 직접 누르고 YES 를 눌러요.", "scr": "Enter amount", "opts": [], "keypad": "3,000,000", "hit": "YES"}, receipt("YES", "NO", "YES"), take(["카드", "현금", "영수증"])]},
 "tpbank": {"fee": True, "steps": [dict(lang("EN", []), t="언어는 EN 을 먼저 골라요", d="카드를 넣기 전에 화면 언어에서 EN 을 눌러요.", opts=["VN", "EN"]), {"k": "idle", "t": "카드를 넣어요", "d": "카드를 카드 투입구에 끝까지 넣어요.", "scr": "Please insert your card", "slot": "card"}, pin("4+00"), note("이용 수수료 안내", "기기에 따라 이용 수수료 안내 화면이 나올 수도, 안 나올 수도 있어요. 나오면 수수료를 확인하고 Agree & Continue 를 터치해요.", "Fee notice", "Agree & Continue", ["Service fee"]), amount("100,000 ~ 5,000,000 ₫ 중에서 골라요.", ["100,000", "500,000", "1,000,000", "2,000,000", "5,000,000"]), {"k": "take", "t": "카드를 받은 뒤 현금을 받아요", "d": "카드 → 현금 순서로 받아요.", "scr": "Please take your card", "order": ["카드", "현금"], "slot": "all"}, {"k": "yesno", "t": "영수증은 PRINT 또는 END", "d": "영수증이 필요하면 PRINT, 필요 없으면 END 를 눌러요.", "scr": "Receipt", "opts": ["PRINT", "END"], "hit": "PRINT"}]},
 "hdbank": {"steps": []},
}

def main():
    j = json.load(open(P, encoding="utf-8"))
    for k, v in BANKS.items():
        assert k in j["banks"], k
        b = j["banks"][k]
        for s in v["steps"]:
            s.pop("note_", None)
        b["steps"] = v["steps"]
        for f in ("serial", "touch", "fee"):
            if v.get(f): b.setdefault("flags", {})[f] = True
    json.dump(j, open(P, "w", encoding="utf-8", newline="\n"), ensure_ascii=False, indent=1)
    print({k: len(b.get("steps", [])) for k, b in j["banks"].items() if "steps" in b})
main()
