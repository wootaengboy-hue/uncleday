/* 🏙️ 도시 목록 — 도시를 더하거나 바꿀 때는 이 파일 하나만 고쳐요 (도시 이름 · 위치 · 순서 · 상태).
 *  · 줄 순서 = 화면에 보이는 순서 (첫 화면 칩 · 지역찾기 목록)
 *  · id         = 업체의 city 값 (영문 소문자 · 한 번 정하면 바꾸지 않기 · 주소 /c/<id>/ 에 쓰여요)
 *  · name       = 13개 언어 이름 (ko en vi ja zh zh-TW ru fr de es hi th id)
 *  · geo        = 도시 중심 [위도, 경도] · zoom = 지도 처음 확대 · radiusKm = '가까운 순'이 저절로 켜지는 거리
 *  · status     = active(손님에게 보임) · coming(칩에 '준비 중'으로 보임) · hidden(손님에게 안 보임)
 *  · auto       = true 면 coming 이어도 공개 업체가 1곳 이상 생기는 순간 저절로 active 로 바뀌어요
 *  · minIndexShops = 업체가 이 수보다 적으면 도시 페이지(/c/<id>/)를 검색에 노출하지 않아요 (noindex)
 *  · sent       = 소개 문장에 도시를 나열하는 순서 · seoEn = 영어 페이지에 쓰는 정식 이름 (없으면 name.en)
 *  · nearby     = 이 도시를 볼 때 첫 화면 지도(가로 카드 · 핀)에 같이 보여 줄 도시 id 목록 (예: 다낭 → ["hoian"]) · 도시 칩을 따로 누르면 그 도시만 보여요
 *               nearbyMin = 같이 보는 도시가 최소한 차지하는 자리 수 (카드는 최대 50장 · 거리순만으로는 업체가 많은 도시가 자리를 다 차지해서) · 끄려면 nearby 를 지우기
 *  · 이 파일은 '순수 JSON 배열' 이에요 (파이썬 도구도 읽어요 · 주석은 이 머리글에만 · 쉼표 · 따옴표 주의)
 *  · 연락처 · 개인정보는 넣지 않아요 (도시 이름과 좌표만) */
const CITY_DB = [
  {"id": "hcm", "status": "active", "sent": 3, "geo": [10.776, 106.7], "zoom": 13, "radiusKm": 60, "seoEn": "Ho Chi Minh City", "name": {"ko": "호치민", "en": "Ho Chi Minh", "vi": "TP. Hồ Chí Minh", "ja": "ホーチミン", "zh": "胡志明市", "zh-TW": "胡志明市", "ru": "Хошимин", "fr": "Hô Chi Minh-Ville", "de": "Ho-Chi-Minh-Stadt", "es": "Ciudad Ho Chi Minh", "hi": "हो ची मिन्ह सिटी", "th": "โฮจิมินห์", "id": "Kota Ho Chi Minh"}, "auto": false, "minIndexShops": 3},
  {"id": "hanoi", "status": "active", "sent": 4, "geo": [21.0285, 105.852], "zoom": 13, "radiusKm": 60, "name": {"ko": "하노이", "en": "Hanoi", "vi": "Hà Nội", "ja": "ハノイ", "zh": "河内", "zh-TW": "河內", "ru": "Ханой", "fr": "Hanoï", "de": "Hanoi", "es": "Hanói", "hi": "हनोई", "th": "ฮานอย", "id": "Hanoi"}, "auto": false, "minIndexShops": 3},
  {"id": "danang", "status": "active", "sent": 1, "geo": [16.0544, 108.2022], "zoom": 13, "radiusKm": 60, "nearby": ["hoian"], "nearbyMin": 15, "name": {"ko": "다낭", "en": "Da Nang", "vi": "Đà Nẵng", "ja": "ダナン", "zh": "岘港", "zh-TW": "峴港", "ru": "Дананг", "fr": "Da Nang", "de": "Da Nang", "es": "Da Nang", "hi": "दा नांग", "th": "ดานัง", "id": "Da Nang"}, "auto": false, "minIndexShops": 3},
  {"id": "nhatrang", "status": "active", "sent": 2, "geo": [12.2388, 109.1967], "zoom": 13, "radiusKm": 60, "name": {"ko": "나트랑", "en": "Nha Trang", "vi": "Nha Trang", "ja": "ニャチャン", "zh": "芽庄", "zh-TW": "芽莊", "ru": "Нячанг", "fr": "Nha Trang", "de": "Nha Trang", "es": "Nha Trang", "hi": "न्हा ट्रांग", "th": "ญาจาง", "id": "Nha Trang"}, "auto": false, "minIndexShops": 3},
  {"id": "hoian", "status": "coming", "auto": true, "sent": 5, "geo": [15.8801, 108.338], "zoom": 14, "radiusKm": 25, "name": {"ko": "호이안", "en": "Hoi An", "vi": "Hội An", "ja": "ホイアン", "zh": "会安", "zh-TW": "會安", "ru": "Хойан", "fr": "Hội An", "de": "Hoi An", "es": "Hoi An", "hi": "होई आन", "th": "ฮอยอัน", "id": "Hoi An"}, "minIndexShops": 3},
  {"id": "phuquoc", "status": "coming", "auto": true, "sent": 6, "geo": [10.227, 103.967], "zoom": 11, "radiusKm": 30, "name": {"ko": "푸꾸옥", "en": "Phu Quoc", "vi": "Phú Quốc", "ja": "フーコック", "zh": "富国岛", "zh-TW": "富國島", "ru": "Фукуок", "fr": "Phu Quoc", "de": "Phu Quoc", "es": "Phu Quoc", "hi": "फु क्वोक", "th": "ฟูก๊วก", "id": "Phu Quoc"}, "minIndexShops": 3},
  {"id": "sapa", "status": "coming", "auto": true, "sent": 7, "geo": [22.3364, 103.8438], "zoom": 13, "radiusKm": 30, "name": {"ko": "사파", "en": "Sa Pa", "vi": "Sa Pa", "ja": "サパ", "zh": "沙坝", "zh-TW": "沙壩", "ru": "Сапа", "fr": "Sa Pa", "de": "Sa Pa", "es": "Sa Pa", "hi": "सा पा", "th": "ซาปา", "id": "Sa Pa"}, "minIndexShops": 3}
];
