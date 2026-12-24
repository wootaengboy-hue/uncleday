"""시술 × 도시 가격 페이지 (c/<도시>/price/<시술>/) 목록.
   캐시바이의 '제품 번호 → 페이지'처럼, 엉클데이는 '시술 이름 → 페이지'예요.
   업체 메뉴에 가격이 들어 있는 것만 써요 (가격 0 = '상담 시 안내'는 빼요).
   가격이 있는 업체가 MIN 곳보다 적으면 그 도시엔 페이지를 만들지 않아요 (빈 페이지 = 구글 스팸 판정 위험).
   pat: 메뉴 이름(한국어 + 영어)에서 찾는 말 / no: 빼는 말"""

MIN = 2

# ---- 얼굴 피부관리 메뉴 판정 (페이셜 가격 페이지 · 피부관리 모음 페이지가 같이 써요) ----
# 메뉴 이름(한국어 ¦ 영어)과 업체 분야로 걸러요: 얼굴 말이 분명한 메뉴만 · 피부과 · 피부관리 업체는 '관리 · 케어 · 디톡스' 같은 넓은 말도 인정
# 발 · 손 · 면도 · 두피 · 헤어 · 제모 · 네일 · 바디 · 마사지(페이셜 마사지 빼고) · 의료 시술(필러 · 보톡스 · 실 리프팅 · 레이저 · 니들 · 메조 · 흉터) · 윤곽 · 검사 · 추가 옵션은 뺌
import re
FACE_STRONG = re.compile(r"페이셜|facial|얼굴|안면|\bface\b|피부|\bskin|스킨|클렌[징즈]|cleans|여드름|acne|기미|모공|진정|수분|hydra|하이드라|derma|더마|미백|브라이트닝|bright|안티에이징|anti-?aging|보습|moistur|산소|oxygen|peel|필링|아쿠아|aqua|세안|화이트닝|whiten|리[주쥬][비베브]|rejuven|엔자임|enzym|dmk|pdrn|약초필|허벌 ?필|압출|extraction|co2|효소|\bo2\b", re.I)
FACE_WEAK = re.compile(r"관리|케어|care|리프팅|lift|테라피|therapy|디톡스|detox|해독", re.I)
# 넓은 말('케어 · 테라피')이 몸 관리 이름에 붙은 경우는 얼굴로 보지 않아요
FACE_WEAK_NO = re.compile(r"임산부|pregnan|스트레칭|stretch|타이|thai|릴렉스|릴랙스|relax|아로마|aroma|전신|full body|커플|couple|vip", re.I)
FACE_WEAK_OFF = ("nguon-spa", "miti-nail-spa")      # 피부 분야로 올라 있지만 마사지 · 네일 · 이발 메뉴가 많아 넓은 말은 안 믿는 업체
FACE_OUT = re.compile(r"발(?!효)|foot|feet|손(?!상)|\bhands? (care|treatment|massage|spa|scrub)|hand ?(&|and) ?foot|네일|nail|페디|pedi|왁싱|wax|제모|면도|shav|두피|scalp|헤드|head|헤어|hair|머리|샴푸|shampoo|속눈썹|lash|눈썹|brow|귀|\bear\b|바디|body|지방|(?<![가-힣])등\s*(여드름|관리|케어)|등여드름|\bback\b|필러|보톡스|filler|botox|실 ?(이마|코|얼굴)? ?리프팅|thread|CFU|HIFU|SMAS|문신|tattoo|스킨 ?부스터|booster|리쥬란|프락셔널|fractional|피코|pico|니들|needl|흉터|scar|쥐젖|점 ?제거|검사|더모스코피|dermoscop|\bprp\b|작은 얼굴|윤곽|메조|meso|넥 ?케어|neck care|\d+ ?회(권| 패키지)?|\d+ ?sessions?|제외|건드리지|않는|힐 럽|heel|뒤꿈치|\[?추가 ?옵션|\[추가|add-?on", re.I)
FACE_MASS = re.compile(r"마사지|massage", re.I)
# '페이셜 마사지'는 얼굴 관리라 인정 · '마사지 + 페이셜' 같은 몸 마사지 묶음은 뺌
FACE_MASS_OK = re.compile(r"(페이셜|facial)[^+&,]{0,8}(마사지|massage)|(마사지|massage)[^+&,]{0,10}(페이셜|facial)", re.I)
# 얼굴 세안 전문점은 메뉴 이름이 상품명(예: 크라이오 · 짐밍 · 콤보 4)이라 위의 '뺌' 말만 없으면 다 얼굴 관리로 봐요
FACE_ONLY_SHOPS = ("face-wash-fox",)
FACE_SURG_OK = re.compile(r"페이셜|facial|여드름|acne|클렌[징즈]|cleans|피부 ?관리", re.I)
def face_text(m, lang_fn, tx_fn):
    """메뉴 이름을 '한국어 ¦ 영어'로 (언어마다 따로 마사지 말을 살펴보려고 ¦ 로 나눠요)"""
    return tx_fn(m.get("name")) + " ¦ " + (lang_fn(m.get("name"), "en") or "")
def face_ok(shop, nm):
    """이 업체의 이 메뉴(nm = '한국어 ¦ 영어' 이름)가 얼굴 피부관리 메뉴인가요"""
    if FACE_OUT.search(nm): return False
    for part in nm.split("¦"):
        if FACE_MASS.search(part) and not FACE_MASS_OK.search(part): return False
    cat, sid = shop.get("cat"), str(shop.get("id", ""))
    if sid.startswith(FACE_ONLY_SHOPS): return True
    if cat == "surgery": return bool(FACE_SURG_OK.search(nm))            # 성형외과는 피부관리 이름이 분명한 것만
    if FACE_STRONG.search(nm): return True
    return cat in ("skin", "derma") and sid not in FACE_WEAK_OFF and bool(FACE_WEAK.search(nm)) and not FACE_WEAK_NO.search(nm)

TREATMENTS = [
    {"id": "massage", "kw": "마사지", "en": "Massage", "pat": r"마사지|massage|타이|건식|아로마|핫스톤|스웨디시", "no": r"발|foot|키즈|kids|얼굴|페이셜|facial|두피|head",
     "why": "전신 마사지(아로마 · 핫스톤 · 타이 등) 메뉴 가격이에요. 같은 가게라도 시간(60 · 90 · 120분)과 오일 · 돌 사용에 따라 달라져요."},
    {"id": "foot", "kw": "발 마사지", "en": "Foot massage", "pat": r"발 ?마사지|발 반사|foot", "no": r"",
     "why": "많이 걸은 날 짧게 받기 좋은 발 마사지 가격이에요."},
    {"id": "facial", "kw": "페이셜 · 피부관리", "en": "Facial & skin care", "pat": r"페이셜|클렌징|관리|facial|cleans|hydra|derma|detox|acne|여드름|기미|모공|진정|리프팅|수분", "no": r"마사지|massage|네일|nail|필러|보톡스|filler|botox", "fn": face_ok,
     "why": "클렌징 · 수분 · 여드름 · 기미 관리 같은 피부관리 메뉴 가격이에요. 피부 상태에 따라 상담 후 바뀔 수 있어요."},
    {"id": "nail", "kw": "젤네일", "en": "Gel nails", "pat": r"네일|젤|nail|gel|페디|pedi|매니", "no": r"",
     "why": "젤네일 · 아트 · 페디큐어 가격이에요. 아트 개수와 연장 여부에 따라 달라져요."},
    {"id": "lash", "kw": "속눈썹 연장", "en": "Lash extensions", "pat": r"속눈썹|lash", "no": r"",
     "why": "속눈썹 연장 · 펌 가격이에요."},
    {"id": "hair", "kw": "헤어 (커트 · 펌 · 염색)", "en": "Hair (cut, perm, color)", "pat": r"커트|컷|펌|염색|헤어|드라이|cut|perm|color|hair", "no": r"",
     "why": "커트 · 펌 · 염색 가격이에요. 기장과 약제에 따라 달라져요."},
    {"id": "filler", "kw": "필러 · 보톡스", "en": "Fillers & Botox", "pat": r"필러|보톡스|주름|filler|botox|wrinkle", "no": r"",
     "why": "필러 · 보톡스 같은 시술 가격이에요. 의료 시술은 반드시 의사와 충분히 상담하고 결정해 주세요."},
]
