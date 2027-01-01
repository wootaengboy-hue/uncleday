/* 📝 블로그 — 포털 안 (#ptBlog) · universe23.sql
 * 검색어(예: 한시장 근처 마사지 추천)를 넣으면 '조건'(도시 · 장소 · 주제 · 시술)을 알아서 채워요 → 확인 · 고치기 → [게시]
 * 글 내용(업체 목록 · 거리 · 실제 가격 · 영업시간 · FAQ)은 매시간 자동 갱신 때 최신 업체 데이터로 다시 그려요.
 * 경쟁사 분석의 '빠진 검색어'에서 [📝 블로그 글 만들기]로 바로 넘어올 수 있어요.
 * 아래 장소 · 주제 · 시술 목록은 tools/landmarks.py · topics.py · treatments.py 와 같아요.
 */
const BLG_LM = [{"id": "han-market", "city": "danang", "ko": "한시장", "lat": 16.0682, "lon": 108.2242, "names": ["한시장", "한 시장", "han market", "chợ hàn", "cho han"]}, {"id": "my-khe", "city": "danang", "ko": "미케 비치", "lat": 16.0597, "lon": 108.2469, "names": ["미케", "미케비치", "미케 해변", "my khe", "mỹ khê"]}, {"id": "dragon-bridge", "city": "danang", "ko": "용다리", "lat": 16.0611, "lon": 108.2274, "names": ["용다리", "용 다리", "드래곤 브릿지", "dragon bridge", "cầu rồng"]}, {"id": "con-market", "city": "danang", "ko": "꼰시장", "lat": 16.0679, "lon": 108.2145, "names": ["꼰시장", "꼰 시장", "con market", "chợ cồn"]}, {"id": "an-thuong", "city": "danang", "ko": "안트엉", "lat": 16.049, "lon": 108.246, "names": ["안트엉", "안뜨엉", "an thuong", "an thượng"]}, {"id": "danang-airport", "city": "danang", "ko": "다낭 공항", "lat": 16.053, "lon": 108.202, "names": ["공항", "airport", "sân bay"]}, {"id": "lotte-danang", "city": "danang", "ko": "롯데마트 다낭", "lat": 16.0346, "lon": 108.2296, "names": ["롯데마트", "롯데 마트", "lotte mart"]}, {"id": "dam-market", "city": "nhatrang", "ko": "담시장", "lat": 12.2546, "lon": 109.1925, "names": ["담시장", "담 시장", "dam market", "chợ đầm"]}, {"id": "nhatrang-beach", "city": "nhatrang", "ko": "나트랑 해변 (쩐푸 거리)", "lat": 12.242, "lon": 109.1965, "names": ["나트랑 해변", "쩐푸", "tran phu", "trần phú", "해변"]}, {"id": "nhatrang-night-market", "city": "nhatrang", "ko": "나트랑 야시장", "lat": 12.2445, "lon": 109.1958, "names": ["야시장", "night market", "chợ đêm"]}, {"id": "stone-church", "city": "nhatrang", "ko": "나트랑 대성당 (돌성당)", "lat": 12.2466, "lon": 109.1883, "names": ["대성당", "돌성당", "cathedral", "nhà thờ núi"]}, {"id": "ben-thanh", "city": "hcm", "ko": "벤탄시장", "lat": 10.7725, "lon": 106.698, "names": ["벤탄", "벤탄시장", "ben thanh", "bến thành"]}, {"id": "bui-vien", "city": "hcm", "ko": "부이비엔 거리", "lat": 10.7675, "lon": 106.6932, "names": ["부이비엔", "여행자 거리", "bui vien", "bùi viện"]}, {"id": "notre-dame", "city": "hcm", "ko": "노트르담 성당", "lat": 10.7798, "lon": 106.699, "names": ["노트르담", "notre dame", "nhà thờ đức bà"]}, {"id": "thao-dien", "city": "hcm", "ko": "타오디엔 (2군)", "lat": 10.804, "lon": 106.736, "names": ["타오디엔", "2군", "thao dien", "thảo điền"]}, {"id": "phu-my-hung", "city": "hcm", "ko": "푸미흥 (7군)", "lat": 10.729, "lon": 106.719, "names": ["푸미흥", "7군", "phu my hung", "phú mỹ hưng"]}, {"id": "hoan-kiem", "city": "hanoi", "ko": "호안끼엠 호수", "lat": 21.0287, "lon": 105.8524, "names": ["호안끼엠", "호안 끼엠", "hoan kiem", "hoàn kiếm"]}, {"id": "old-quarter", "city": "hanoi", "ko": "하노이 구시가", "lat": 21.0347, "lon": 105.8502, "names": ["구시가", "올드쿼터", "old quarter", "phố cổ"]}, {"id": "west-lake", "city": "hanoi", "ko": "서호", "lat": 21.056, "lon": 105.823, "names": ["서호", "west lake", "hồ tây"]}, {"id": "lotte-hanoi", "city": "hanoi", "ko": "롯데센터 하노이", "lat": 21.0318, "lon": 105.8122, "names": ["롯데센터", "롯데 센터", "lotte center"]}];
const BLG_TOPIC = [["korean", "한국어 되는 마사지"], ["late", "밤늦게 하는 마사지"], ["luggage", "짐 보관 되는 마사지"], ["pickup", "픽업 되는 마사지"], ["couple", "커플 마사지 (커플룸)"], ["family", "가족이 함께 받는 마사지"], ["kids", "아이랑 받는 키즈 마사지"], ["pregnant", "임산부 마사지"], ["hotstone", "핫스톤 마사지"], ["fourhands", "포핸드 마사지"], ["thai", "타이 · 건식 마사지"], ["foot", "발 마사지"], ["sauna", "사우나 있는 스파"], ["tipfree", "팁 포함 마사지"], ["nail", "네일 · 속눈썹"], ["clinic", "한국어 상담 되는 성형 · 피부과"]];
const BLG_TREAT = [["massage", "마사지"], ["foot", "발 마사지"], ["facial", "페이셜 · 피부관리"], ["nail", "젤네일"], ["lash", "속눈썹 연장"], ["hair", "헤어 (커트 · 펌 · 염색)"], ["filler", "필러 · 보톡스"]];
const BLG_TPAT = {"luggage": "짐 보관|짐보관|샤워", "pickup": "픽업|샌딩", "couple": "커플|2인실|부부|커플룸", "family": "가족|키즈|아이 |부모님|단체|패밀리|3인|4인", "kids": "키즈|아동|아이 ", "pregnant": "임산부|산전", "hotstone": "핫스톤|바잘트", "fourhands": "포핸드|four-hands", "thai": "건식|타이|태국|시아추", "foot": "발 마사지|발마사지|발 반사|발·|족욕", "sauna": "사우나|자쿠지|스팀|찜질", "tipfree": "팁 포함|노팁"};   // tools/topics.py 의 pat (미리보기용)
const BLG_TRPAT = {"massage": ["마사지|massage|타이|건식|아로마|핫스톤|스웨디시", "발|foot|키즈|kids|얼굴|페이셜|facial|두피|head"], "foot": ["발 ?마사지|발 반사|foot", ""], "facial": ["페이셜|클렌징|관리|facial|cleans|hydra|derma|detox|acne|여드름|기미|모공|진정|리프팅|수분", "마사지|massage|네일|nail|필러|보톡스|filler|botox"], "nail": ["네일|젤|nail|gel|페디|pedi|매니", ""], "lash": ["속눈썹|lash", ""], "hair": ["커트|컷|펌|염색|헤어|드라이|cut|perm|color|hair", ""], "filler": ["필러|보톡스|주름|filler|botox|wrinkle", ""]};   // tools/treatments.py 의 pat · no (미리보기용)
const BLG = { posts: null, err: "", open: null };
const BLG_CITY = { "다낭": "danang", "danang": "danang", "나트랑": "nhatrang", "냐짱": "nhatrang", "호치민": "hcm", "호찌민": "hcm", "사이공": "hcm", "하노이": "hanoi" };
(typeof CITIES !== "undefined" ? CITIES : []).forEach(c => { BLG_CITY[c.name.ko] = c.id; BLG_CITY[c.id] = c.id; });   // 새 도시(cities.js)도 검색어에서 찾아요
const BLG_TRX = { couple: /커플|신혼|부부|연인|허니문/, family: /가족|부모님|효도|패밀리|단체/, korean: /한국어|한국인/, late: /밤늦게|늦게|24시|심야|야간|새벽/, luggage: /짐 ?보관/, pickup: /픽업|샌딩/, kids: /키즈|아이|아기|어린이/, pregnant: /임산부|임신/, hotstone: /핫스톤/, fourhands: /포핸드/, thai: /타이|건식/, foot: /발 ?마사지/, sauna: /사우나|찜질|자쿠지/, tipfree: /팁 ?포함|노팁/, nail: /네일|속눈썹/, clinic: /성형|피부과|병원|클리닉/ };
const blgSlugTxt = t => (String(t || "").toLowerCase().replace(/đ/g, "d").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "").slice(0, 50).replace(/-$/, "")) || "shop";
const blgSlug = b => { if (b.slug) return b.slug; const s = blgSlugTxt(b.kw); return s.length >= 6 && s !== "shop" ? s : [b.city, b.landmark || b.topic || b.treat || "guide"].filter(Boolean).join("-") + "-" + b.id; };
// 검색어 → 조건
function blgParse(kw) {
  const k = String(kw || "").toLowerCase(), r = { city: null, landmark: null, topic: null, treat: null, grp: null };
  for (const [w, c] of Object.entries(BLG_CITY)) if (k.includes(w)) { r.city = c; break; }
  const lm = BLG_LM.find(l => (!r.city || l.city === r.city) && l.names.some(n => k.includes(n.toLowerCase()))); if (lm) { r.landmark = lm.id; r.city = r.city || lm.city; }
  r.topics = Object.entries(BLG_TRX).filter(([, rx]) => rx.test(k)).map(([id]) => id); r.topic = r.topics[0] || null;
  if (/가격|요금|비용|얼마/.test(k)) r.treat = /네일|젤/.test(k) ? "nail" : /페이셜|피부관리|클렌징|스킨|케어|피부/.test(k) ? "facial" : /발/.test(k) ? "foot" : /헤어|커트|펌|이발/.test(k) ? "hair" : /속눈썹/.test(k) ? "lash" : /필러|보톡스/.test(k) ? "filler" : "massage";
  if (r.treat) r.topic = null;
  r.grp = /피부|스킨|케어|페이셜|에스테틱|클리닉|성형|네일|헤어|뷰티|속눈썹|이발|왁싱|skin|facial|nail|hair|beauty|clinic/.test(k) && !/마사지|massage|스파(?!.*(케어|스킨))/.test(k) ? "beauty" : "spabody";
  r.city = r.city || "danang";
  return r;
}
// 엉클데이 데이터에 없는 분야 (맛집 · 숙소 · 투어 …) — 이런 검색어로 마사지 목록을 내면 손님을 속이는 글이 돼요
// 블로그로 만들면 안 되는 검색어
//  · 표현 · 정보형 (예: '수건 좀 주세요 베트남어', '다낭 관광지 이용가이드') → 업체 목록 글과 안 맞아요 (가이드 페이지 몫)
//  · 업종 말이 없는 검색어 (예: '씬짜오 다낭', '다낭 공항 정보') → 우리 분야 주제로 바꿔서만
const BLG_DOM = /마사지|맛사지|스파|발\s*관리|풋|네일|젤|패디|속눈썹|래쉬|연장|헤어|미용|이발|바버|커트|컷|펌|염색|두피|샴푸|피부|스킨|에스테틱|관리|왁싱|제모|성형|클리닉|필러|보톡스|리프팅|뷰티|찜질|사우나|massage|spa|nail|hair|salon|beauty|facial|lash|clinic|barber|wax|skin/i;
const BLG_PHRASE = /베트남어|회화|한마디|발음|뜻|이용\s*가이드|팁은|얼마인가요|해주세요|주세요|할 수 있나요|되나요|아파요/i;
const blgPhrase = kw => BLG_PHRASE.test(kw || "");
const blgViet = kw => blgPhrase(kw) && /베트남어/.test(kw || "");   // → 📘 /blog/vietnamese-for-spa/ 가이드 한 곳으로 모아요
const blgPostOut = p => !!p && !String(p.body || "").trim() && blgOut(p.kw);   // 정보 본문이 있으면 업종 말이 없어도 올라가요
const blgOut = kw => (!BLG_DOM.test(kw || "") || blgPhrase(kw)) && !/베트남어/.test(kw || "");   // 주제를 바꿔야 올라가는 검색어
const BLG_OUT = /맛집|식당|음식|먹거리|카페|커피|베이커리|호텔|숙소|리조트|풀빌라|빌라|에어비앤비|가라오케|노래방|골프|렌트|렌터카|차량|택시|투어|술집|클럽|bar\b|pub\b|restaurant|food|cafe|coffee|hotel|villa|golf|karaoke/i;
// 엉클데이 분야가 아닌 경쟁사 주제를 '같은 손님 · 같은 장소'로 우리 분야 검색어로 바꿔요 (예: 다낭 2룸 풀빌라 추천 – 커플 · 가족 여행 → 커플 · 가족 여행에 좋은 다낭 마사지 추천)
function blgReframe(kw) {
  const k = String(kw || ""), auds = [[/커플|신혼|부부|연인|허니문/, "커플"], [/가족|패밀리/, "가족"], [/부모님|효도/, "부모님과 함께"], [/아이|키즈|아기/, "아이와 함께"], [/친구|우정|여자끼리|남자끼리/, "친구끼리"], [/단체|모임|워크숍|회사/, "단체"], [/혼자|나홀로|1인/, "혼자"], [/골프/, "골프 후"], [/공항|출국|마지막 날/, "출국 전"]];
  const a = [...new Set(auds.filter(([rx]) => rx.test(k)).map(([, l]) => l))].slice(0, 2);
  const cityKo = (Object.entries({ "다낭": "다낭", "나트랑": "나트랑", "냐짱": "나트랑", "호치민": "호찌민", "호찌민": "호찌민", "하노이": "하노이" }).find(([w]) => k.includes(w)) || [, "다낭"])[1];
  const lm = BLG_LM.find(l => l.names.some(n => k.toLowerCase().includes(n.toLowerCase())));
  if (a.includes("출국 전")) return `출국 전 받기 좋은 ${cityKo} 마사지 (짐 보관 · 샤워)`;
  if (a.includes("골프 후")) return `골프 후 받기 좋은 ${cityKo} 마사지 추천`;
  if (a.length) return `${a.join(" · ")} 여행에 좋은 ${cityKo} 마사지 추천`;
  if (lm) return `${cityKo} ${lm.ko} 근처 마사지 추천`;
  return null;
}
const blgKm = (a, b) => { const R = 6371, t = Math.PI / 180, dl = (b[0] - a[0]) * t, dn = (b[1] - a[1]) * t, x = Math.sin(dl / 2) ** 2 + Math.cos(a[0] * t) * Math.cos(b[0] * t) * Math.sin(dn / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(x)); };
// 미리보기: 대략 몇 곳이 나올지 (정확한 결과는 게시 후 사이트 페이지에서)
function blgPreview(b) {
  const live = (typeof shops !== "undefined" ? shops : []).filter(s => s.city === b.city && !(typeof META !== "undefined" && META[s.id] && META[s.id].published === false));
  const blob = s => [...(s.tags || []).map(t => t.ko || ""), ...(s.menu || []).map(m => (m.name || {}).ko || ""), (s.desc || {}).ko || "", (s.address || {}).ko || ""].join(" ");
  let xs = live;
  if (b.topic) { const rx = BLG_TPAT[b.topic] ? new RegExp(BLG_TPAT[b.topic]) : BLG_TRX[b.topic];
    xs = xs.filter(s => b.topic === "korean" ? (s.staffLangs || []).includes("ko") || /한국어|한국인/.test(blob(s)) : b.topic === "late" ? (s.close || "") >= "23:00" || /^24/.test(s.close || "") : b.topic === "nail" ? s.cat === "nail" || /네일|속눈썹/.test(blob(s)) : b.topic === "clinic" ? ["surgery", "derma", "skin", "dental"].includes(s.cat) : rx && rx.test(blob(s))); }
  else if (b.treat) { const [pt, no] = BLG_TRPAT[b.treat] || ["."], rp = new RegExp(pt, "i"), rn = no ? new RegExp(no, "i") : null;
    xs = xs.filter(s => (s.menu || []).some(m => { const t = [(m.name || {}).ko, (m.name || {}).en].join(" "); return +m.price > 0 && rp.test(t) && !(rn && rn.test(t)); })); }
  else { const gOf = cat => ((typeof CATEGORIES !== "undefined" ? CATEGORIES : []).find(c => c.id === cat || (c.members || []).includes(cat)) || {}).id || "beauty"; xs = xs.filter(s => gOf(s.cat) === (b.grp || "spabody")); }
  const lm = BLG_LM.find(l => l.id === b.landmark);
  if (lm) { xs = xs.filter(s => s.geo).map(s => ({ s, d: blgKm([lm.lat, lm.lon], s.geo) })).sort((a, c) => a.d - c.d); const near = xs.filter(x => x.d <= 5); xs = (near.length >= 2 ? near : xs.slice(0, 6)).map(x => ({ ...x.s, _d: x.d })); }
  return xs.slice(0, 10);
}

// 분야 밖 검색어(풀빌라 · 맛집 · 투어 …) → 같은 손님을 노리는 우리 분야 주제 여러 개
//  마사지 · 스킨케어 · 네일 · 헤어 · 뷰티샵 · 피부과/성형 · 발 마사지 — 업체가 2곳 이상 나오는 것만, 많이 나오는 순
function blgReframes(kw, title) {
  const k = [kw, title].filter(Boolean).join(" ");
  const auds = [[/커플|신혼|부부|연인|허니문/, "커플", "couple"], [/가족|패밀리/, "가족", "family"], [/부모님|효도/, "부모님과 함께", "family"], [/아이|키즈|아기/, "아이와 함께", "kids"], [/친구|우정|여자끼리|남자끼리/, "친구끼리", null], [/단체|모임|워크숍|회사/, "단체", "family"], [/혼자|나홀로|1인/, "혼자", null], [/골프/, "골프 후", null], [/공항|출국|마지막 날/, "출국 전", "luggage"]];
  const A = auds.filter(([rx]) => rx.test(k)), al = [...new Set(A.map(a => a[1]))].slice(0, 2);
  const cityId = (Object.entries(BLG_CITY).find(([w]) => k.toLowerCase().includes(w)) || [, "danang"])[1];
  // 엉클데이와 상관없는 검색어도 '그 손님이 처한 상황'으로 바꿔요 (환전하러 간 김에 · 관광 후 · 출국 전 · 밤늦게 …)
  //  [알아보는 말, 앞에 붙는 말, 주제, 도시별 장소]
  const SITU = [
    [/환전|환율|금은방/, "환전하고 들르기 좋은 ", null, { danang: "han-market", hcm: "ben-thanh", nhatrang: "dam-market", hanoi: "old-quarter" }],
    [/공항|출국|입국|유심|심카드|esim|이심|마지막 ?날|짐/, "출국 전 받기 좋은 ", "luggage", { danang: "danang-airport" }],
    [/야시장|밤|늦게|새벽|긴급|응급/, "밤늦게 가기 좋은 ", "late", {}],
    [/커뮤니티|카페 ?모임|한인|교민|한국인|씬짜오|신짜오/, "한국어 되는 ", "korean", {}],
    [/날씨|비 ?오는|우기|장마|더위|더운|덥/, "비 오는 날 · 더운 날 가기 좋은 ", "sauna", {}],
    [/해변|비치|바다|수영/, "해변 놀고 가기 좋은 ", null, { danang: "my-khe", nhatrang: "nhatrang-beach" }],
    [/풀빌라|빌라|리조트|호텔|숙소|베드룸|에어비앤비/, "가족 · 단체 여행에 좋은 ", "family", {}],
    [/맛집|식당|음식|먹거리|카페|커피|쌀국수|반미/, "맛집 투어 후 쉬어 가기 좋은 ", null, {}],
    [/관광|명소|일정|코스|가이드|여행|투어|바나힐|호이안|준비물|체크리스트/, "관광 후 피로 풀기 좋은 ", null, {}],
  ];
  const sit = al.length ? null : SITU.find(([rx]) => rx.test(k));
  const C = ((typeof CITIES !== "undefined" ? CITIES : []).find(c => c.id === cityId) || { name: { ko: { danang: "다낭", nhatrang: "나트랑", hcm: "호찌민", hanoi: "하노이" }[cityId] } }).name.ko;
  const lm = BLG_LM.find(l => l.city === cityId && l.names.some(n => k.toLowerCase().includes(n.toLowerCase()))) || (sit && sit[3][cityId] && BLG_LM.find(l => l.id === sit[3][cityId])) || null;
  const near = lm ? `${lm.ko.startsWith(C) ? lm.ko.slice(C.length).trim() : lm.ko} 근처 ` : "", trip = al.length ? (al.includes("출국 전") ? "출국 전 받기 좋은 " : al.includes("골프 후") ? "골프 후 받기 좋은 " : `${al.join(" · ")} 여행에 좋은 `) : sit ? sit[1] : "";
  const base = { city: cityId, landmark: lm ? lm.id : null, topic: null, treat: null, grp: "spabody" };
  // 손님 정보가 여럿이면(커플 · 가족) 업체가 가장 많이 나오는 주제로
  const at = ([...new Set(A.map(a => a[2]).concat(sit && sit[2] ? [sit[2]] : []).filter(Boolean))].map(t => [t, blgPreview({ ...base, topic: t }).length]).filter(x => x[1] >= 2).sort((x, y) => y[1] - x[1])[0] || [])[0] || null;
  // '한국어 되는' · '밤늦게' · '비 오는 날(사우나)'은 업체 조건이라, 그 조건으로 걸러진 마사지 글에만 붙여요
  const claim = sit && ["korean", "late", "sauna"].includes(sit[2]), tr2 = claim ? "" : trip;
  const O = [
    ["💆 마사지", `${trip}${C} ${near}마사지 추천`, { topic: at }],
    ["✨ 스킨케어", `${tr2}${C} ${near}스킨케어 · 피부관리 추천`, { treat: "facial", grp: "beauty" }],
    ["💅 네일", `${C} ${near}네일 · 속눈썹 추천`, { topic: "nail", grp: "beauty" }],
    ["💇 헤어", `${C} ${near}헤어샵 추천 (커트 · 펌 · 염색)`, { treat: "hair", grp: "beauty" }],
    ["💄 뷰티샵", `${tr2}${C} ${near}뷰티샵 추천 (피부 · 네일 · 헤어)`, { grp: "beauty" }],
    ["🏥 피부과 · 성형", `${C} 한국어 상담 되는 피부과 · 성형 추천`, { topic: "clinic", grp: "beauty", landmark: null }],
    ["🦶 발 마사지", `${C} ${near}발 마사지 추천`, { topic: "foot" }],
  ].map(([lab, kw2, f]) => { const p = { ...base, ...f }; const xs = blgPreview(p); return { lab, kw: kw2.replace(/\s+/g, " ").trim(), p, n: xs.length, ids: xs.map(s => s.id), generic: !trip && !p.landmark && !p.topic && !p.treat, aud: !!trip && kw2.startsWith(trip) }; });
  // 손님 정보(커플 등)가 있는데 그 주제로 업체가 모자라면 주제 없이 마사지 전체로
  if (O[0].n < 2 && O[0].p.topic) { O[0].p = { ...O[0].p, topic: null }; const xs = blgPreview(O[0].p); O[0].n = xs.length; O[0].ids = xs.map(s => s.id); O[0].generic = !tr2 && !O[0].p.landmark; if (claim) { O[0].kw = `${C} ${near}마사지 추천`.replace(/\s+/g, " ").trim(); O[0].aud = false; } }
  O.forEach(o => { o.sit = !!(at && o.p.topic === at); if (claim && o.lab !== "💆 마사지") o.generic = !o.p.landmark && !o.p.topic && !o.p.treat; });
  return O.filter(o => o.n >= 2).sort((a, c) => c.n - a.n);
}
// 골라서 바꾸는 칸 (블로그 글 · 새 글 · 경쟁사 분석에서 같이 써요)
// '전부 올리기'에서 뺄 것: 이미 있는 글 · 도시 목록 페이지와 같은 넓은 주제 · 앞 주제와 업체가 80% 이상 겹치는 주제 (구글 '비슷한 글 대량' 방지)
function blgBulkPlan(list, keepKw) {
  const have = new Set(((BLG.posts || []).map(p => p.kw)).filter(k => k !== keepKw).map(k => String(k).replace(/\s+/g, "")));
  const go = [], skip = [];
  for (const o of [...list].sort((x, y) => y.aud - x.aud || y.n - x.n)) {   // 손님(커플 · 가족 …)을 콕 집은 주제를 먼저 남겨요
    if (have.has(o.kw.replace(/\s+/g, ""))) { skip.push([o, "이미 있는 글"]); continue; }
    if (o.generic) { skip.push([o, "도시 업체 목록 페이지와 같은 주제"]); continue; }
    const dup = go.find(g => { const a = new Set(g.ids), c = o.ids.filter(i => a.has(i)).length; return c / Math.min(g.ids.length, o.ids.length) >= 0.8; });
    if (dup) { skip.push([o, `'${dup.lab}' 글과 업체가 거의 같음`]); continue; }
    go.push(o);
  }
  return { go, skip };
}
function blgFixHtml(list, attrs, keepKw) {
  if (!list.length) return `<span class="hint">엉클데이 분야로 바꿀 주제를 찾지 못했어요</span>`;
  const P = blgBulkPlan(list, keepKw), why = new Map(P.skip.map(([o, w]) => [o, w]));
  const ex = list.filter(o => why.get(o) === "이미 있는 글");
  // 카테고리별로: 이미 글이 있는 주제는 고르는 칸에서 빼고(아래에 '이미 있음'으로만 보여 줘요), 남은 주제는 한 번에 올리기
  const first = list.findIndex(o => why.get(o) !== "이미 있는 글" && !o.generic);   // 도시 목록과 같은 넓은 주제는 고르는 칸에서도 빼요
  return `<span class="blg-fix">${first >= 0 ? `<select data-fixsel>${list.map((o, i) => why.get(o) === "이미 있는 글" || o.generic ? "" : `<option value="${i}">${o.lab} · ${esc(o.kw)} (${o.n}곳)</option>`).join("")}</select>` : ""}${first >= 0 ? `<button class="btn sm main" ${attrs}>🔄 이 주제로 바꾸기</button>` : ""}${P.go.length ? `<button class="btn sm" ${attrs.replace(/data-(\w+)/, "data-$1all")} style="border-color:#116241;color:#116241">📚 남은 카테고리 전부 올리기 (${P.go.length}개)</button>` : ""}</span>
    <small class="hint" style="display:block;margin-top:4px">${P.go.length ? `올릴 카테고리: <b>${P.go.map(o => o.lab).join(" · ")}</b>` : "✅ 바꿀 수 있는 카테고리 글이 모두 이미 있어요. 이 글은 지워도 돼요."}${ex.length ? `<br>이미 있음: ${ex.map(o => o.lab).join(" · ")}` : ""}${P.skip.length > ex.length ? `<br>빼는 것: ${P.skip.filter(([, w]) => w !== "이미 있는 글").map(([o, w]) => `${o.lab} (${esc(w)})`).join(" · ")}` : ""}</small>`;
}
// 여러 주제를 한 번에 게시 (첫 번째는 basePost 를 바꾸고, 나머지는 새 글)
async function blogBulk(list, { basePost = null, fromUrl = null } = {}) {
  const P = blgBulkPlan(list, basePost && basePost.kw); if (!P.go.length) return 0;
  if (!(await blgModal({ title: `${P.go.length}개 주제로 한 번에 올려요`, sub: "확인하면 바로 게시되고, 1시간 안에 사이트에 생겨요.", items: P.go.map(o => ({ to: o.kw, n: o.n, lab: o.lab })), skips: P.skip.map(([o, w]) => ({ kw: o.lab + " · " + o.kw, why: w })), yes: `✅ ${P.go.length}개 게시하기` }))) return 0;
  let n = 0;
  for (const [i, o] of P.go.entries()) {
    if (i === 0 && basePost) { const r = await sb.from("blog_posts").update({ kw: o.kw, title: null, ...o.p, status: "published" }).eq("id", basePost.id).select().single(); if (!r.error) { BLG.posts[BLG.posts.findIndex(x => x.id === basePost.id)] = r.data; n++; } continue; }
    const r = await sb.from("blog_posts").insert({ kw: o.kw, ...o.p, status: "published", from_url: fromUrl || (basePost && basePost.from_url) || null }).select().single();
    if (!r.error) { (BLG.posts = BLG.posts || []).unshift(r.data); n++; }
  }
  blogDraw(); toast(`📚 ${n}개 글을 게시했어요 · 1시간 안에 사이트에 생겨요`, 4000); return n;
}
async function blogNewP(o, fromUrl) {
  const r = await sb.from("blog_posts").insert({ kw: o.kw, ...o.p, from_url: fromUrl || null }).select().single();
  if (r.error) { alert(r.error.message); return null; }
  (BLG.posts = BLG.posts || []).unshift(r.data); BLG.open = r.data.id; blogDraw(); return r.data;
}

// 🔄 분야 밖 검색어 여러 개를 한 번에 우리 주제로 (검색어마다 1개씩)
//  - 검색어마다 고를 수 있는 주제 중 '손님 상황을 살린 것 → 업체 많은 것' 순으로 첫 번째 맞는 걸 골라요
//  - 이미 있는 글 · 도시 목록과 같은 넓은 주제 · 같은 장소에서 업체가 80% 이상 겹치는 글은 빼요 (구글 '비슷한 글 대량' 방지)
function blgAutoPlan(srcs, keepIds = []) {
  const live = (BLG.posts || []).filter(p => !keepIds.includes(p.id) && p.status === "published" && !blgPostOut(p) && !blgViet(p.kw));
  const taken = live.map(p => ({ kw: String(p.kw).replace(/\s+/g, ""), lm: p.landmark || "", ids: blgPreview(p).map(s => s.id) }));
  const have = new Set((BLG.posts || []).filter(p => !keepIds.includes(p.id)).map(p => String(p.kw).replace(/\s+/g, "")));
  const go = [], skip = [];
  for (const s of srcs) {
    const L = blgReframes(s.kw, s.title).sort((x, y) => y.sit - x.sit || y.aud - x.aud || y.n - x.n); let why = L.length ? "" : "맞는 업체가 2곳 이상인 주제가 없어요";
    const o = L.find(o => { const k = o.kw.replace(/\s+/g, "");
      if (have.has(k) || taken.some(t => t.kw === k)) { why = "비슷한 주제 글이 이미 있어요"; return false; }
      if (o.generic) { why = "도시 업체 목록과 같은 주제예요"; return false; }
      const d = taken.find(t => t.lm === (o.p.landmark || "") && o.ids.filter(i => t.ids.includes(i)).length / Math.min(t.ids.length, o.ids.length) >= 0.8);
      if (d) { why = "다른 글과 업체가 거의 같아요"; return false; }
      return true; });
    if (o) { go.push({ s, o }); taken.push({ kw: o.kw.replace(/\s+/g, ""), lm: o.p.landmark || "", ids: o.ids }); } else skip.push({ s, why });
  }
  return { go, skip };
}
async function blgAutoRun(srcs, { inPlace = false } = {}) {
  const P = blgAutoPlan(srcs, inPlace ? srcs.map(s => s.id) : []);
  const ok = await blgModal(P.go.length ? { title: `${P.go.length}개 글을 엉클데이 주제로 바꿔 올려요`, sub: "확인하면 바로 게시되고, 1시간 안에 사이트에 생겨요.", items: P.go.map(x => ({ from: x.s.kw, to: x.o.kw, n: x.o.n, lab: x.o.lab })), skips: P.skip.map(x => ({ kw: x.s.kw, why: x.why })), yes: `✅ ${P.go.length}개 게시하기` }
    : { title: "바꿔 올릴 수 있는 검색어가 없어요", sub: "모두 이미 비슷한 글이 있거나, 맞는 업체가 부족해요.", skips: P.skip.map(x => ({ kw: x.s.kw, why: x.why })) });
  if (!ok) return 0;
  let n = 0;
  for (const { s, o } of P.go) {
    const r = inPlace ? await sb.from("blog_posts").update({ kw: o.kw, title: null, ...o.p, status: "published" }).eq("id", s.id).select().single()
                      : await sb.from("blog_posts").insert({ kw: o.kw, ...o.p, status: "published", from_url: s.url || null }).select().single();
    if (r.error) continue; n++;
    if (inPlace) BLG.posts[BLG.posts.findIndex(x => x.id === s.id)] = r.data; else (BLG.posts = BLG.posts || []).unshift(r.data);
  }
  blogDraw(); toast(`🔄 ${n}개 글을 우리 주제로 바꿔 게시했어요 · 1시간 안에 사이트에 생겨요`, 5000); return n;
}

// 게시 미리보기 창 (브라우저 기본 경고창 대신) — 원래 검색어 → 바뀐 제목을 카드로 보여 주고, 빼는 것은 접어 둬요
function blgModal({ title, sub = "", items = [], skips = [], yes = "" }) {
  return new Promise(done => {
    const d = document.createElement("div"); d.className = "overlay center"; d.style.zIndex = 70;
    d.innerHTML = `<div class="modal blg-m"><div class="blg-mh"><span>${items.length ? "📝" : "ℹ️"}</span><div><h2>${esc(title)}</h2>${sub ? `<p>${esc(sub)}</p>` : ""}</div></div>
      <div class="blg-ml">${items.map(x => `<div class="blg-mi">${x.from ? `<small><s>${esc(x.from)}</s> →</small>` : ""}<b>${esc(x.to)}</b><span>${[x.lab ? esc(x.lab) : "", x.n != null ? `업체 ${x.n}곳` : ""].filter(Boolean).join(" · ")}</span></div>`).join("")}
      ${skips.length ? `<details class="blg-ms" ${items.length ? "" : "open"}><summary>빼는 것 ${skips.length}개 · 이유 보기</summary>${skips.map(x => `<div><b>${esc(x.kw)}</b><small>${esc(x.why)}</small></div>`).join("")}</details>` : ""}</div>
      <div class="btns">${items.length ? `<button class="btn" data-no>취소</button><button class="btn main blg-my" data-yes>${esc(yes)}</button>` : `<button class="btn main" data-no>확인</button>`}</div></div>`;
    document.body.appendChild(d);
    const close = v => { d.remove(); done(v); };
    d.querySelector("[data-no]").onclick = () => close(false);
    const y = d.querySelector("[data-yes]"); if (y) y.onclick = () => close(true);
    d.addEventListener("click", e => { if (e.target === d) close(false); });
  });
}
// 같은 검색어로 두 번 게시된 글 (사이트에는 먼저 만든 1개만 올라가요) → 나중에 만든 것들
function blgDups() {
  const P = (BLG.posts || []).filter(p => p.status === "published"), seen = new Set(), out = [];
  [...P].sort((a, c) => String(a.created_at).localeCompare(String(c.created_at))).forEach(p => { const k = String(p.kw).replace(/\s+/g, ""); if (seen.has(k)) out.push(p); else seen.add(k); });
  return out;
}
// "Q: … / A: …" 글 → [{q, a}]
function blgFaqParse(t) { const out = []; let cur = null;
  String(t || "").split(/\n/).forEach(l => { const m = l.match(/^\s*(Q|A|질문|답)\s*[:：]\s*(.*)$/i); if (!m) { if (cur && l.trim()) cur[cur.a != null ? "a" : "q"] += " " + l.trim(); return; }
    if (/^(q|질문)$/i.test(m[1])) { cur = { q: m[2].trim(), a: null }; out.push(cur); } else if (cur) cur.a = m[2].trim(); });
  return out.filter(x => x.q && x.a).slice(0, 6); }
// ✍️ AI 본문 초안 (blog-ai) — 검색어 · 도시 · 장소 · 업종
async function blgAi(kw, cityId, lmId, what) {
  const cs = typeof CITIES !== "undefined" ? CITIES : [], lm = BLG_LM.find(l => l.id === lmId);
  const r = await sb.functions.invoke("blog-ai", { body: { kw, city: ((cs.find(c => c.id === cityId) || {}).name || {}).ko || "", place: lm ? lm.ko : "", what: what || "" } });
  let d = r.data; if (r.error) { let j = null, m = r.error.message || ""; try { j = await r.error.context.json(); } catch (e) {} throw aiErr(j, 0, m); }
  if (typeof d === "string") d = JSON.parse(d); if (d.error || d.ok === false) throw aiErr(d, 0, ""); return d;
}
// 업종과 상관없는 검색어를 '그 주제 그대로' 정보 글 초안으로 (본문 · 질문은 AI, 게시는 사람이 확인한 뒤)
async function blgInfoRun(items) {
  if (!items.length) return 0;
  if (!(await blgModal({ title: `${items.length}개 검색어로 정보 글 초안을 만들어요`, sub: "AI가 글마다 본문 · 자주 묻는 질문을 써요 (글 1개 약 30~50원 · 20~40초). 만든 글은 '초안'으로 저장돼요 — 읽고 고친 뒤 [🌐 게시]를 눌러 주세요.", items: items.map(x => ({ to: x.kw, n: null, lab: "✍️ 정보 글 · AI 초안" })), yes: `✍️ ${items.length}개 초안 만들기` }))) return 0;
  let n = 0, fail = 0;
  for (const [i, x] of items.entries()) {
    toast(`✍️ ${i + 1}/${items.length} 쓰는 중… ${x.kw}`, 40000);
    try {
      const p = blgParse(x.kw), city = (x.post && x.post.city) || p.city || "danang", d = await blgAi(x.kw, city, p.landmark, "");
      const row = { kw: x.kw, title: d.title || null, intro: d.intro || null, body: d.body || null, faq: d.faq || [], status: "draft" };
      const r = x.post ? await sb.from("blog_posts").update(row).eq("id", x.post.id).select().single()
                       : await sb.from("blog_posts").insert({ ...row, city, landmark: p.landmark || null, grp: "spabody", from_url: x.url || null }).select().single();
      if (r.error) throw r.error; n++;
      if (x.post) BLG.posts[BLG.posts.findIndex(q => q.id === x.post.id)] = r.data; else (BLG.posts = BLG.posts || []).unshift(r.data);
    } catch (e) { fail++; toast("초안 실패: " + x.kw + " — " + e.message, 6000); }
  }
  blogDraw(); toast(`✍️ 정보 글 초안 ${n}개를 만들었어요${fail ? ` (${fail}개 실패)` : ""} · 읽고 고친 뒤 [🌐 게시]를 눌러 주세요`, 7000); return n;
}
async function blogLoad() {
  const r = await sb.from("blog_posts").select("*").order("created_at", { ascending: false }).limit(300);
  if (r.error) { BLG.err = /blog_posts|42P01|PGRST20/.test((r.error.message || "") + (r.error.code || "")) ? "setup" : r.error.message; BLG.posts = []; } else { BLG.err = ""; BLG.posts = r.data || []; }
  blogDraw();
}
// 분야 밖 검색어 → 같은 손님을 노리는 우리 분야 검색어 (검색어에 손님 정보가 없으면 제목에서도 찾아요)
const blgFixKw = b => (blgReframes(b.kw, b.title)[0] || {}).kw || null;
async function blogNew(kw, fromUrl) {
  const p = blgParse(kw);
  if (p.topics.length > 1 && !p.treat) p.topic = p.topics.map(t => [t, blgPreview({ ...p, topic: t }).length]).sort((x, y) => y[1] - x[1])[0][0];   // 주제가 여럿이면 업체가 많이 나오는 쪽
  delete p.topics;
  const r = await sb.from("blog_posts").insert({ kw, ...p, from_url: fromUrl || null }).select().single();
  if (r.error) { alert(/blog_posts/.test(r.error.message) ? "universe23.sql 을 먼저 실행해 주세요" : r.error.message); return null; }
  (BLG.posts = BLG.posts || []).unshift(r.data); BLG.open = r.data.id; blogDraw();
  const sec = document.getElementById("ptBlogSec"); if (sec) sec.scrollIntoView({ behavior: "smooth", block: "start" });
  return r.data;
}
function blogDraw() {
  const el = document.getElementById("ptBlog"); if (!el) return;
  if (!BLG.posts) { el.innerHTML = `<p class="hint">불러오는 중…</p>`; blogLoad(); return; }
  if (BLG.err === "setup") { el.innerHTML = `<div class="uni-err">블로그를 쓰려면 Supabase SQL 편집기에서 <b>supabase/universe23.sql</b> 을 한 번 실행해 주세요.</div>`; return; }
  if (BLG.err) { el.innerHTML = `<div class="uni-err">${esc(BLG.err)}</div>`; return; }
  const cs = typeof CITIES !== "undefined" ? CITIES : [], cn = id => ((cs.find(c => c.id === id) || {}).name || {}).ko || id || "";
  const opt = (list, v, none) => `<option value="">${none}</option>` + list.map(([id, l]) => `<option value="${id}" ${id === v ? "selected" : ""}>${esc(l)}</option>`).join("");
  el.innerHTML = `<div class="crl-add"><input id="blgKw" placeholder="검색어 (예: 한시장 근처 마사지 추천 · 다낭 키즈 마사지 · 나트랑 젤네일 가격)"><button class="btn sm main" data-bnew>📝 글 만들기</button></div><div id="blgFixNew"></div>
    <p class="hint">글은 <b>우리 업체 데이터</b>로만 만들어요 (가까운 순 · 실제 가격 · 영업시간 · 한국어 응대 · FAQ). 매시간 최신 정보로 다시 그려지고, 맞는 업체가 2곳보다 적으면 게시해도 페이지가 생기지 않아요.</p>
    ${(() => { const d = blgDups(); return d.length ? `<div class="uni-err" style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between"><span>⚠️ 같은 검색어로 두 번 올린 글이 <b>${d.length}개</b> 있어요 (예: ${esc(d[0].kw)}). 사이트에는 먼저 만든 글만 올라가요.</span><button class="btn sm danger" data-bdeldup>🗑️ 중복 ${d.length}개 지우기</button></div>` : ""; })()}
    ${(() => { const vn = BLG.posts.filter(p => blgViet(p.kw)).length, bad = BLG.posts.filter(p => blgPostOut(p)); return (vn ? `<p class="hint" style="background:#eef6ff;border-radius:10px;padding:8px 12px">📘 '○○ 베트남어' 검색어 글 ${vn}개는 <a href="/blog/vietnamese-for-spa/" target="_blank" rel="noopener"><b>마사지 · 스파에서 쓰는 베트남어</b></a> 가이드 한 곳으로 모았어요.</p>` : "") + (bad.length ? `<div class="uni-err" style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between"><span>⚠️ 검색어 그대로는 사이트에 안 올라가는 글이 ${bad.length}개 있어요 (예: ${esc(bad[0].kw)}). 엉클데이 주제로 바꾸거나, 정보 본문을 쓰면 올라가요.</span><span style="display:flex;gap:6px;flex-wrap:wrap"><button class="btn sm main" data-bconvall>🔄 ${bad.length}개 모두 우리 주제로 바꾸기</button><button class="btn sm" data-binfoall style="border-color:#1a73e8;color:#1a73e8">✍️ ${bad.length}개 그대로 정보 글로 (AI)</button><button class="btn sm danger" data-bdelphrase>🗑️ 모두 지우기</button></span></div>` : ""); })()}
    <div class="crl-list">${BLG.posts.length ? BLG.posts.map(b => {
      const open = BLG.open === b.id, pv = open ? blgPreview(b) : [], lm = BLG_LM.find(l => l.id === b.landmark);
      const cond = [cn(b.city), lm && "📍 " + lm.ko, b.topic && "🏷️ " + ((BLG_TOPIC.find(t => t[0] === b.topic) || [])[1] || b.topic), b.treat && "💰 " + ((BLG_TREAT.find(t => t[0] === b.treat) || [])[1] || b.treat) + " 가격"].filter(Boolean).join(" · ");
      return `<div class="crl-job ${b.status === "published" ? "published" : "done"} ${open ? "open" : ""}"><button class="crl-h" data-bopen="${b.id}"><span class="st">${b.status === "published" && (b.body || "").trim() && !blgPostOut(b) ? "✍️ " : ""}${b.status === "published" ? (blgDups().includes(b) ? "⚠️ 같은 글이 이미 있어요 (지워 주세요)" : blgViet(b.kw) ? "📘 베트남어 가이드에 모음" : blgPostOut(b) ? "⚠️ 사이트에 안 나와요 (업종 안 맞음 · 주제 바꾸기)" : blgPreview(b).length < 2 ? "⚠️ 게시됐지만 업체가 2곳보다 적어 안 나와요" : "🌐 게시됨") : "📝 초안"}</span><b>${esc(b.title || b.kw)}</b><small>${esc(cond)} · ${dt(b.created_at)}</small></button>
        ${open ? `<div class="crl-body" data-bpost="${b.id}">
          <label>노리는 검색어<input data-bf="kw" value="${esc(b.kw)}"></label>
          <label>제목 <small class="hint">비우면 "검색어 — 가까운 순 · 실제 가격 정리 (연도)"처럼 자동</small><input data-bf="title" value="${esc(b.title || "")}"></label>
          <div class="crl-two"><label>도시<select data-bf="city">${cs.map(c => `<option value="${c.id}" ${c.id === b.city ? "selected" : ""}>${esc(c.name.ko)}</option>`).join("")}</select></label>
            <label>기준 장소 (가까운 순)<select data-bf="landmark">${opt(BLG_LM.filter(l => l.city === b.city).map(l => [l.id, l.ko]), b.landmark, "없음")}</select></label></div>
          <div class="crl-two"><label>주제<select data-bf="topic">${opt(BLG_TOPIC, b.topic, "없음")}</select></label><label>시술 가격<select data-bf="treat">${opt(BLG_TREAT, b.treat, "없음")}</select></label></div>
          <label>업체 종류<select data-bf="grp">${opt([["spabody", "마사지 · 스파"], ["beauty", "피부 · 뷰티 · 성형"]], b.grp, "마사지 · 스파")}</select></label>
          <label>첫 문단 <small class="hint">비우면 자동 문장 · 사람이 쓴 한두 줄이 들어가면 더 좋아요</small><textarea data-bf="intro" rows="3">${esc(b.intro || "")}</textarea></label>
          <div class="blg-ai"><button type="button" class="btn sm main" data-bai="${b.id}">✍️ 본문 초안 만들기 (AI)</button><small class="hint">검색어 주제 자체를 설명하는 <b>정보 글 + 자주 묻는 질문</b>을 써서 <b>바로 저장</b>해요 (초안 상태). 업체 목록은 본문 아래에 자동으로 붙어요. 읽고 고친 뒤 <b>[🌐 게시]</b>를 눌러 주세요.</small></div>
          <label>본문 <small class="hint">## 소제목 · - 목록 · **굵게** · 비우면 '업체 목록 글'로 만들어져요</small><textarea data-bf="body" rows="${b.body ? 16 : 4}" placeholder="## 피지는 왜 생길까요&#10;…">${esc(b.body || "")}</textarea></label>
          <label>자주 묻는 질문 <small class="hint">"Q: 질문" 다음 줄에 "A: 답"</small><textarea data-bfaq rows="${(b.faq || []).length ? 6 : 3}">${esc((b.faq || []).map(x => `Q: ${x.q}\nA: ${x.a}`).join("\n\n"))}</textarea></label>
          ${blgViet(b.kw) ? `<p class="hint" style="background:#eef6ff;border-radius:10px;padding:8px 12px">📘 '○○ 베트남어' 검색어는 글을 따로 만들지 않고 <a href="/blog/vietnamese-for-spa/" target="_blank" rel="noopener"><b>마사지 · 스파에서 쓰는 베트남어</b></a> 가이드 한 곳에 모아요. 이 검색어에 맞는 표현에는 '많이 찾아요' 표시가 붙어요. 이 글은 그대로 두셔도 돼요.</p>` : blgPostOut(b) ? `<p class="crl-err">⚠️ 이 검색어 그대로는 엉클데이 업체 목록과 안 맞아서 사이트에 글이 안 생겨요. <b>위의 [✍️ 본문 초안 만들기]</b>로 이 주제 그대로 정보 글을 쓰거나, 아래에서 <b>우리 주제로 바꾸면</b> 올라가요.<br>${blgFixHtml(blgReframes(b.kw, b.title), `data-bfix="${b.id}"`, b.kw)}</p>` : b.title && BLG_OUT.test(b.title) ? `<p class="crl-err">⚠️ 제목에 '${esc(b.title.match(BLG_OUT)[0])}'이(가) 들어 있어요. 글 내용은 마사지 · 뷰티 업체라 제목과 안 맞아요. 제목을 비우면 자동 제목이 붙어요.</p>` : ""}
          <div class="blg-pv"><b>미리보기 (예상 ${pv.length}곳${pv.length < 2 ? " — ⚠️ 2곳보다 적어서 페이지가 안 생겨요. 장소 · 주제를 바꿔 보세요" : ""})</b><ol>${pv.map(s => `<li>${esc((s.name || {}).ko || s.id)}${s._d != null ? ` <small>약 ${s._d.toFixed(1)}km</small>` : ""}</li>`).join("")}</ol></div>
          <p class="hint">주소: <code>/blog/${esc(blgSlug(b))}/</code>${b.status === "published" ? ` · <a href="/blog/${esc(blgSlug(b))}/" target="_blank" rel="noopener">사이트에서 보기 ↗</a> (게시 후 1시간 안에 생겨요)` : ""}${b.from_url ? ` · 주제 얻은 곳: <a href="${esc(b.from_url)}" target="_blank" rel="noopener nofollow">경쟁사 글</a>` : ""}</p>
          <div class="crl-act">${b.status === "published" ? `<button class="btn sm main" data-bsave="${b.id}">고친 내용 저장</button><button class="btn sm" data-bunpub="${b.id}">게시 내리기</button><button class="btn sm" data-bnaver="${b.id}" style="background:#03c75a;color:#fff;border-color:#03c75a">📗 네이버 블로그 요약본</button>` : `<button class="btn sm main" data-bpub="${b.id}" ${BLG_OUT.test(b.kw) && !String(b.body || "").trim() ? "disabled" : ""}>🌐 게시</button><button class="btn sm" data-bsave="${b.id}">저장만</button>`}<button class="btn sm danger" data-bdel="${b.id}">🗑️</button></div><div class="nv-box"></div>
        </div>` : ""}</div>`;
    }).join("") : `<p class="hint">아직 글이 없어요. 위에 검색어를 넣거나, 경쟁사 분석의 '빠진 검색어'에서 [📝 블로그 글 만들기]를 눌러 보세요.</p>`}</div>`;
  const collect = id => { const box = el.querySelector(`[data-bpost="${id}"]`), o = {}; box.querySelectorAll("[data-bf]").forEach(i => o[i.dataset.bf] = i.value.trim() || null); o.kw = o.kw || "";
    const fq = box.querySelector("[data-bfaq]"); if (fq) o.faq = blgFaqParse(fq.value); return o; };
  const up = async (id, patch, msg) => { const r = await sb.from("blog_posts").update(patch).eq("id", id).select().single(); if (r.error) { alert(r.error.message); return; } BLG.posts[BLG.posts.findIndex(x => x.id === id)] = r.data; if (msg) toast(msg, 3500); blogDraw(); };
  el.querySelectorAll("[data-bnew]").forEach(b => b.onclick = async () => { const kw = document.getElementById("blgKw").value.trim(); if (kw.length < 2) { toast("검색어를 적어 주세요"); return; }
    if (blgViet(kw)) { document.getElementById("blgFixNew").innerHTML = `<p class="hint">📘 '${esc(kw)}' 는 <a href="/blog/vietnamese-for-spa/" target="_blank" rel="noopener">마사지 · 스파에서 쓰는 베트남어</a> 가이드에 이미 들어 있어요. 글을 따로 만들 필요 없어요.</p>`; return; }
    if (blgOut(kw)) { const L = blgReframes(kw), box = document.getElementById("blgFixNew");
      box.innerHTML = `<p class="crl-err">'${esc(kw)}' 는 엉클데이 분야(마사지 · 스파 · 뷰티 · 피부 · 네일 · 헤어)가 아니에요. 같은 손님을 노리는 우리 주제로 골라 만들어 주세요.<br>${blgFixHtml(L, "data-bfixnew")}</p>`;
      const ab = box.querySelector("[data-bfixnewall]"); if (ab) ab.onclick = async () => { ab.disabled = true; if (!(await blogBulk(L))) ab.disabled = false; };
      const nb = box.querySelector("[data-bfixnew]"); if (nb) nb.onclick = async () => { nb.disabled = true; const c = L[+box.querySelector("[data-fixsel]").value]; if (c && await blogNewP(c)) toast("📝 '" + c.kw + "' 초안을 만들었어요", 3500); };
      return; } b.disabled = true; await blogNew(kw); b.disabled = false; });
  el.querySelectorAll("[data-bopen]").forEach(b => b.onclick = () => { const id = +b.dataset.bopen; BLG.open = BLG.open === id ? null : id; blogDraw(); });
  el.querySelectorAll("[data-bpost] [data-bf]").forEach(i => i.onchange = () => { const id = +i.closest("[data-bpost]").dataset.bpost, p = BLG.posts.find(x => x.id === id); Object.assign(p, collect(id)); if (i.dataset.bf === "city") p.landmark = null; blogDraw(); });
  el.querySelectorAll("[data-bnaver]").forEach(x => x.onclick = () => naverOpen(BLG.posts.find(p => p.id === +x.dataset.bnaver)));
  el.querySelectorAll("[data-bfix]").forEach(x => x.onclick = () => { const id = +x.dataset.bfix, o = BLG.posts.find(p => p.id === id), L = blgReframes(o.kw, o.title), c = L[+x.parentNode.querySelector("[data-fixsel]").value]; if (!c) return;
    up(id, { kw: c.kw, title: null, ...c.p }, `'${c.kw}'(으)로 바꿨어요 · 게시 상태면 1시간 안에 사이트에 생겨요`); });
  el.querySelectorAll("[data-bfixall]").forEach(x => x.onclick = async () => { const o = BLG.posts.find(p => p.id === +x.dataset.bfixall); x.disabled = true; if (!(await blogBulk(blgReframes(o.kw, o.title), { basePost: o }))) x.disabled = false; });
  el.querySelectorAll("[data-bai]").forEach(x => x.onclick = async () => {
    const box = el.querySelector(`[data-bpost="${x.dataset.bai}"]`), v = n => box.querySelector(`[data-bf="${n}"]`);
    const kw = v("kw").value.trim(); if (!kw) return toast("검색어를 먼저 적어 주세요");
    if (v("body").value.trim() && !confirm("지금 본문을 AI 초안으로 바꿀까요?")) return;
    const cs = (typeof CITIES !== "undefined" ? CITIES : []), lm = BLG_LM.find(l => l.id === v("landmark").value);
    x.disabled = true; const t0 = x.textContent; x.textContent = "✍️ 쓰는 중… (20~40초)";
    try {
      const r = await sb.functions.invoke("blog-ai", { body: { kw, city: ((cs.find(c => c.id === v("city").value) || {}).name || {}).ko || "", place: lm ? lm.ko : "", what: v("treat").value ? (BLG_TREAT.find(t => t[0] === v("treat").value) || [])[1] : v("topic").value ? (BLG_TOPIC.find(t => t[0] === v("topic").value) || [])[1] : "" } });
      let d = r.data; if (r.error) { let j = null, m = r.error.message || ""; try { j = await r.error.context.json(); } catch (e) {} throw aiErr(j, 0, m); }
      if (typeof d === "string") d = JSON.parse(d); if (d.error || d.ok === false) throw aiErr(d, 0, "");
      if (!v("title").value.trim()) v("title").value = d.title || "";
      v("intro").value = d.intro || v("intro").value; v("body").value = d.body || ""; v("body").rows = 16;
      const fq = box.querySelector("[data-bfaq]"); fq.value = (d.faq || []).map(q => `Q: ${q.q}\nA: ${q.a}`).join("\n\n"); fq.rows = 6;
      // 바로 저장해요 (다른 곳을 눌러도 사라지지 않게). 사람이 읽기 전이라 '초안'으로 — 확인 후 [🌐 게시]
      const id = +x.dataset.bai, wasPub = (BLG.posts.find(q => q.id === id) || {}).status === "published";
      await up(id, { ...collect(id), status: "draft" }, wasPub ? "✍️ 초안을 저장했어요. 확인 전이라 잠시 '초안'으로 내렸어요 — 읽고 고친 뒤 [🌐 게시]를 눌러 주세요" : "✍️ 초안을 저장했어요 — 읽고 고친 뒤 [🌐 게시]를 눌러 주세요");
    } catch (e) { toast("초안을 못 만들었어요: " + e.message, 7000); }
    x.disabled = false; x.textContent = t0;
  });
  el.querySelectorAll("[data-bsave]").forEach(b => b.onclick = () => up(+b.dataset.bsave, collect(+b.dataset.bsave), "저장했어요 · 1시간 안에 사이트에 반영돼요"));
  el.querySelectorAll("[data-bpub]").forEach(b => b.onclick = () => { const id = +b.dataset.bpub, o = collect(id); if (blgPreview({ ...BLG.posts.find(x => x.id === id), ...o }).length < 2 && !o.body && !confirm("예상 업체가 2곳보다 적어서 페이지가 안 생길 수 있어요. 그래도 게시할까요?")) return; up(id, { ...o, status: "published" }, "🌐 게시했어요. 1시간 안에 블로그 페이지가 생겨요"); });
  el.querySelectorAll("[data-bconvall]").forEach(x => x.onclick = async () => { x.disabled = true; if (!(await blgAutoRun(BLG.posts.filter(p => blgPostOut(p)), { inPlace: true }))) x.disabled = false; });
  el.querySelectorAll("[data-bdeldup]").forEach(x => x.onclick = async () => { const d = blgDups(); if (!d.length) return;
    if (!(await blgModal({ title: `중복 글 ${d.length}개를 지워요`, sub: "같은 검색어로 먼저 만든 글은 그대로 남아요.", items: d.map(p => ({ to: p.kw, n: blgPreview(p).length, lab: "나중에 만든 글" })), yes: `🗑️ ${d.length}개 지우기` }))) return;
    const r = await sb.from("blog_posts").delete().in("id", d.map(p => p.id)); if (r.error) return toast(r.error.message);
    BLG.posts = BLG.posts.filter(p => !d.includes(p)); blogDraw(); toast(`🗑️ 중복 ${d.length}개를 지웠어요`, 3500); });
  el.querySelectorAll("[data-binfo]").forEach(x => x.onclick = () => { const b = el.querySelector(`[data-bai="${x.dataset.binfo}"]`); if (b) { b.scrollIntoView({ behavior: "smooth", block: "center" }); b.click(); } });
  el.querySelectorAll("[data-binfoall]").forEach(x => x.onclick = async () => { x.disabled = true; const bad = BLG.posts.filter(p => blgPostOut(p)); await blgInfoRun(bad.map(p => ({ kw: p.kw, post: p }))); x.disabled = false; });
  el.querySelectorAll("[data-bdelphrase]").forEach(x => x.onclick = () => { const bad = BLG.posts.filter(p => blgPostOut(p));
    confirmBox(`주제가 안 맞는 글 ${bad.length}개를 지울까요?`, async () => { const r = await sb.from("blog_posts").delete().in("id", bad.map(p => p.id)); if (r.error) return toast(r.error.message); BLG.posts = BLG.posts.filter(p => !bad.includes(p)); blogDraw(); toast(`🗑️ ${bad.length}개를 지웠어요 · 1시간 안에 사이트에서도 사라져요`, 4000); }, bad.map(p => "· " + p.kw).slice(0, 12).join("\n"), "지우기"); });
  el.querySelectorAll("[data-bunpub]").forEach(b => b.onclick = () => up(+b.dataset.bunpub, { status: "draft" }, "게시를 내렸어요. 1시간 안에 페이지가 사라져요"));
  el.querySelectorAll("[data-bdel]").forEach(b => b.onclick = async () => { if (!confirm("이 글을 지울까요?")) return; const r = await sb.from("blog_posts").delete().eq("id", +b.dataset.bdel); if (r.error) { alert(r.error.message); return; } BLG.posts = BLG.posts.filter(x => x.id !== +b.dataset.bdel); blogDraw(); });
  if (typeof compDraw === "function") compDraw();   // 게시한 검색어는 경쟁사 분석 '빠진 검색어'에서 빠져요
}

/* 📗 네이버 블로그 요약본 — 사이트 글(blog/<주소>/naver.json)을 네이버 블로그 말투 · 형식으로 바꿔 줘요.
 * 사이트 글과 문장이 똑같으면 네이버가 '유사 문서'로 봐서 노출이 떨어져요 → 짧게 요약하고 말투 · 구성을 다르게, 링크는 1~2개만.
 */
const won2 = n => n >= 1e6 ? (n / 1e6).toFixed(n % 1e6 ? 1 : 0) + "백만 동" : Math.round(n / 1000) + "k동";
function naverPost(d) {
  const where = d.landmark ? `${d.city} ${d.landmark} 근처` : d.city;
  const what = d.treat ? d.treat : d.topic ? d.topic : "마사지 · 스파";
  const titles = [
    `${d.kw} | ${d.n}곳 가격 · 위치 정리`,
    `${where}에서 ${what} 어디 갈까? ${d.n}곳 비교 (${new Date().getFullYear()})`,
    `${d.kw} — 한국어 되는 곳 · 가격 · 영업시간 한눈에`,
  ];
  const top = d.shops.slice(0, 5);
  const L = [];
  L.push(`${d.city} 여행 가서 ${d.landmark ? d.landmark + " 근처에서 " : ""}${what} 받을 곳 찾는 분들 많으시죠? 😊`);
  L.push(`엉클데이에 등록된 업체 정보로 가격 · 거리 · 영업시간을 한 번에 정리해 봤어요.`);
  L.push("");
  L.push(`✔️ 한눈에 요약`);
  L.push(`· ${where} 업체 ${d.n}곳 비교`);
  if (d.lo) L.push(`· 가격은 ${won2(d.lo)}${d.hi && d.hi !== d.lo ? "~" + won2(d.hi) : "부터"} (메뉴 · 시간에 따라 달라요)`);
  if (d.kn) L.push(`· 한국어 응대 되는 곳 ${d.kn}곳`);
  if (top[0] && top[0].dist != null) L.push(`· ${d.landmark}에서 제일 가까운 곳: ${top[0].name} (약 ${top[0].dist}km)`);
  L.push("");
  L.push(`📍 추천 리스트`);
  top.forEach((s, i) => {
    const bits = [s.dist != null ? `약 ${s.dist}km` : "", s.from ? `${won2(s.from)}부터` : "", s.hours ? `영업 ${s.hours}` : "", s.ko ? "한국어 OK" : ""].filter(Boolean).join(" · ");
    L.push(`${i + 1}. ${s.name}${s.en && s.en !== s.name && !s.name.includes(s.en.split(" ")[0]) ? ` (${s.en})` : ""}`);
    if (bits) L.push(`   ${bits}`);
    if (s.tags.length) L.push(`   👉 ${s.tags.join(", ")}`);
  });
  if (d.tips.length) { L.push(""); L.push(`💡 가기 전에 알아 두면 좋은 것`); d.tips.forEach(([q, a]) => L.push(`· ${q} ${a.split(". ")[0]}.`)); }
  L.push("");
  L.push(`🔗 업체별 실제 가격 비교표 · 지도 · 예약은 여기서 볼 수 있어요`);
  L.push(d.url);
  L.push(`(한국어로 문의 · 예약할 수 있어요. 가격은 바뀔 수 있으니 가기 전에 한 번 더 확인하세요.)`);
  L.push("");
  const tag = s => "#" + s.replace(/[\s·()\-—|]/g, "");
  const tags = [...new Set([tag(d.kw), tag(d.city + "마사지"), tag(d.city + "여행"), d.landmark && tag(d.city + d.landmark), d.topic && tag(d.city + d.topic.split(" ")[0]), tag(d.city + "스파"), "#베트남마사지", "#엉클데이"].filter(Boolean))].slice(0, 10);
  L.push(tags.join(" "));
  const text = L.join("\n");
  const html = L.map(l => l === "" ? "<p><br></p>" : /^(✔️|📍|💡|🔗)/.test(l) ? `<p><b>${esc(l)}</b></p>` : /^https?:\/\//.test(l) ? `<p><a href="${esc(l)}">${esc(l)}</a></p>` : `<p>${esc(l).replace(/^ {3}/, "&nbsp;&nbsp;&nbsp;")}</p>`).join("");
  return { titles, text, html, tags };
}
async function naverOpen(b) {
  const box = document.querySelector(`[data-bpost="${b.id}"] .nv-box`); if (!box) return;
  box.innerHTML = `<p class="hint">불러오는 중…</p>`;
  let d; try { const r = await fetch(`/blog/${blgSlug(b)}/naver.json`, { cache: "no-store" }); if (!r.ok) throw 0; d = await r.json(); }
  catch (e) { box.innerHTML = `<p class="crl-err">아직 사이트에 글이 만들어지기 전이에요. 게시 후 1시간 안에 생기면 다시 눌러 주세요.</p>`; return; }
  const P = naverPost(d);
  box.innerHTML = `<div class="nv"><b>📗 네이버 블로그 요약본</b><p class="hint">사이트 글과 문장 · 구성을 다르게 만든 짧은 요약이에요 (네이버 '유사 문서' 방지). 사진은 허락받은 업체 사진 2~3장을 같이 올리면 좋아요.</p>
    <label>제목 고르기</label>${P.titles.map(t => `<div class="nv-t"><span>${esc(t)}</span><button class="btn sm" data-nvcopy="${esc(t)}">복사</button></div>`).join("")}
    <label>본문</label><textarea rows="14" readonly>${esc(P.text)}</textarea>
    <div class="crl-act"><button class="btn sm main" data-nvrich>📋 본문 복사 (굵은 글씨 · 링크 포함)</button><button class="btn sm" data-nvplain>글자만 복사</button><a class="btn sm" href="https://blog.naver.com/GoBlogWrite.naver" target="_blank" rel="noopener">네이버 블로그 글쓰기 ↗</a></div></div>`;
  box.querySelectorAll("[data-nvcopy]").forEach(x => x.onclick = () => portalCopy(x.dataset.nvcopy));
  box.querySelector("[data-nvplain]").onclick = () => portalCopy(P.text);
  box.querySelector("[data-nvrich]").onclick = async () => {
    try { await navigator.clipboard.write([new ClipboardItem({ "text/html": new Blob([P.html], { type: "text/html" }), "text/plain": new Blob([P.text], { type: "text/plain" }) })]); toast("📋 복사했어요. 네이버 블로그 글쓰기 화면에 붙여 넣으세요"); }
    catch (e) { portalCopy(P.text); }
  };
}
