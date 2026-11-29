-- ===============================================================
-- universe72: 💆 참 스파 (Charm Spa) 다낭 — 랑데뷰 정리 + 2호점 새로 등록 (2026-11-29)
--  출처: charmspagrand.com/kr (지점 목록 · 지점 소개 · 시설) · 마맵 메뉴판 · 마이리얼트립 · Klook — 사실만 뽑아 엉클데이 말투로 새로 썼어요
--  1) rendezvous-spa → '참 스파 그랜드 (1호점)': 선짜 8 Dương Tự Minh 랑데뷰 지점은 공식 지점 목록에서 빠져 있어요
--     · 주소 36 Thái Phiên (하이쩌우 시내) · 정확한 위치 · 09:00~23:00 · 메뉴 26개(원문 이름 포함) · 방문 전 참고사항
--     · 구글 지도 연결은 예전 랑데뷰 장소라 지웠어요 → 업체 수정에서 'Charm Spa Grand Da Nang' 으로 찾기 해 주세요
--     · 대표 사진 · 후기 숫자는 그대로 (대표님 확인: 사진이 그랜드)
--  2) charm-spa-danang (새로): '참 스파 다낭 (2호점)' 283 Nguyễn Chí Thanh
--     · 가격 · 영업시간은 공개된 곳이 없어 비워 뒀어요 (메뉴는 상담 후 안내) → 검수 목록에서 채워 주세요
--     · 사진이 없어 우선 숨김(공개 전)으로 넣어요 → 검수 · 사진 뒤 업체 관리에서 공개
--  3) 두 곳 모두 업체 정보 검수 목록(검수 대기)에 올려요 · 홈페이지 링크 · 원문 메뉴 함께
--  · 전화번호는 넣지 않아요 · 바꾸기 전 값은 shop_sources.crawled.before_u72 에 백업
--  ⚠️ 실행 뒤 관리자 화면은 새로고침(F5)
-- ===============================================================

-- 0) 백업 (처음 한 번만)
insert into public.shop_sources (shop_id, crawled) select 'rendezvous-spa', '{}'::jsonb
 where not exists (select 1 from public.shop_sources where shop_id = 'rendezvous-spa');
update public.shop_sources src
   set crawled = coalesce(src.crawled, '{}'::jsonb) || jsonb_build_object('before_u72', s.data)
  from public.shops s
 where s.id = src.shop_id and s.id = 'rendezvous-spa' and not (coalesce(src.crawled, '{}'::jsonb) ? 'before_u72');

-- 1) 참 스파 그랜드 (1호점)
update public.shops
   set data = (data - 'geoApprox' - 'gplace') || $j${
     "name": {"ko": "참 스파 그랜드 (1호점)", "en": "Charm Spa Grand Da Nang", "vi": "Charm Spa Grand Đà Nẵng"},
     "address": {"ko": "36 Thái Phiên, Phước Ninh, Hải Châu, Đà Nẵng", "en": "36 Thai Phien, Phuoc Ninh, Hai Chau, Da Nang", "vi": "36 Thái Phiên, Phước Ninh, Hải Châu, Đà Nẵng"},
     "geo": [16.065148, 108.222730],
     "open": "09:00", "close": "23:00", "closed": [],
     "staffLangs": ["en", "vi"],
     "desc": {
       "ko": "다낭 시내 하이쩌우 타이피엔 거리에 있는 참 스파의 대표 지점이에요.\n유럽풍 건물에 라탄 · 대나무로 꾸민 방이고, 1인실 · 커플룸 · 가족룸 · VIP룸이 따로 있어요.\n남녀가 나뉜 건식 · 습식 사우나는 마사지를 받으면 무료예요.\n시술이 끝나면 매일 바뀌는 간식과 허브차를 줘요.\n페이셜은 더말로지카(Dermalogica) 제품을 써요.\n예전 선짜의 '랑데뷰' 지점은 지금 공식 지점 목록에 없어요.",
       "en": "Charm Spa's flagship branch on Thai Phien Street in downtown Hai Chau.\nA European-style building with rattan and bamboo rooms — singles, couple, family and VIP rooms.\nSeparate men's and women's dry and wet saunas are free with a massage.\nA light snack and herbal tea are served after your treatment, with a menu that changes daily.\nFacials use Dermalogica products.\nThe former 'Rendez Vous' branch in Son Tra is no longer on the official branch list.",
       "vi": "Chi nhánh chính của Charm Spa trên đường Thái Phiên, trung tâm Hải Châu.\nTòa nhà phong cách châu Âu, phòng mây tre — phòng đơn, cặp đôi, gia đình và VIP.\nXông hơi khô và ướt riêng nam nữ miễn phí khi dùng massage.\nSau liệu trình có đồ ăn nhẹ và trà thảo mộc, thực đơn đổi mỗi ngày.\nChăm sóc da mặt dùng sản phẩm Dermalogica.\nChi nhánh 'Rendez Vous' ở Sơn Trà không còn trong danh sách chi nhánh chính thức."},
     "recommend": {"ko": "시내에서 사우나까지 넉넉하게 즐기고 싶은 분", "en": "Those who want a full spa visit with sauna downtown", "vi": "Người muốn trải nghiệm spa trọn vẹn kèm xông hơi ở trung tâm"},
     "tags": [
       {"ko": "하이쩌우 시내", "en": "Downtown Hai Chau", "vi": "Trung tâm Hải Châu"},
       {"ko": "남녀 분리 사우나 무료", "en": "Free sauna (men/women separate)", "vi": "Xông hơi miễn phí (nam nữ riêng)"},
       {"ko": "시술 후 간식 · 허브차", "en": "Snack & herbal tea after", "vi": "Đồ ăn nhẹ & trà sau liệu trình"},
       {"ko": "커플 · 가족룸", "en": "Couple & family rooms", "vi": "Phòng cặp đôi & gia đình"}],
     "menu": [
       {"min": 60, "price": 660000, "orig": "Traditional (Lotion/Aloe Vera)", "name": {"ko": "베트남 전통 마사지", "en": "Vietnamese traditional massage", "vi": "Massage truyền thống"}, "desc": {"ko": "로션 · 알로에로 하는 전통 마사지 · 햇볕 탄 날에 좋아요", "en": "With lotion or aloe vera — good after a day in the sun", "vi": "Dùng lotion hoặc lô hội"}},
       {"min": 90, "price": 880000, "orig": "Traditional (Lotion/Aloe Vera)", "name": {"ko": "베트남 전통 마사지", "en": "Vietnamese traditional massage", "vi": "Massage truyền thống"}},
       {"min": 60, "price": 480000, "orig": "Swedish Therapy", "name": {"ko": "스웨디시 마사지", "en": "Swedish massage", "vi": "Massage Thụy Điển"}, "desc": {"ko": "부드러운 압의 오일 마사지", "en": "Gentle oil massage", "vi": "Massage dầu nhẹ nhàng"}},
       {"min": 90, "price": 680000, "orig": "Swedish Therapy", "name": {"ko": "스웨디시 마사지", "en": "Swedish massage", "vi": "Massage Thụy Điển"}},
       {"min": 60, "price": 620000, "orig": "Aroma Therapy", "name": {"ko": "아로마 마사지", "en": "Aroma massage", "vi": "Massage tinh dầu"}},
       {"min": 90, "price": 850000, "orig": "Aroma Therapy", "name": {"ko": "아로마 마사지", "en": "Aroma massage", "vi": "Massage tinh dầu"}},
       {"min": 60, "price": 610000, "orig": "Thai Therapy", "name": {"ko": "타이 마사지", "en": "Thai massage", "vi": "Massage Thái"}, "desc": {"ko": "오일 없이 스트레칭 · 지압 위주", "en": "Stretching and pressure, no oil", "vi": "Kéo giãn & ấn huyệt, không dầu"}},
       {"min": 90, "price": 840000, "orig": "Thai Therapy", "name": {"ko": "타이 마사지", "en": "Thai massage", "vi": "Massage Thái"}},
       {"min": 60, "price": 590000, "orig": "Deep Tissue", "name": {"ko": "딥티슈 · 지압 마사지", "en": "Deep tissue & acupressure", "vi": "Massage mô sâu & ấn huyệt"}, "desc": {"ko": "강한 압 · 뭉친 곳 집중", "en": "Strong pressure on tight spots", "vi": "Lực mạnh, tập trung điểm căng"}},
       {"min": 90, "price": 820000, "orig": "Deep Tissue", "name": {"ko": "딥티슈 · 지압 마사지", "en": "Deep tissue & acupressure", "vi": "Massage mô sâu & ấn huyệt"}},
       {"min": 60, "price": 620000, "orig": "Hot Stone", "name": {"ko": "핫스톤 마사지", "en": "Hot stone massage", "vi": "Massage đá nóng"}},
       {"min": 90, "price": 850000, "orig": "Hot Stone", "name": {"ko": "핫스톤 마사지", "en": "Hot stone massage", "vi": "Massage đá nóng"}},
       {"min": 70, "price": 710000, "orig": "Hot Stone & Herbal", "name": {"ko": "허브 · 핫스톤 마사지", "en": "Herbal & hot stone massage", "vi": "Massage thảo dược & đá nóng"}},
       {"min": 90, "price": 880000, "orig": "Hot Stone & Herbal", "name": {"ko": "허브 · 핫스톤 마사지", "en": "Herbal & hot stone massage", "vi": "Massage thảo dược & đá nóng"}},
       {"min": 90, "price": 905000, "orig": "Bamboo Cane", "name": {"ko": "따뜻한 대나무 마사지", "en": "Hot bamboo massage", "vi": "Massage ống tre"}},
       {"min": 60, "price": 590000, "orig": "Pregnant Lady", "name": {"ko": "임산부 마사지", "en": "Pregnancy massage", "vi": "Massage bà bầu"}},
       {"min": 60, "price": 490000, "orig": "Foot Reflexology with Hot Stone", "name": {"ko": "발 마사지 (핫스톤)", "en": "Foot reflexology with hot stone", "vi": "Massage chân đá nóng"}},
       {"min": 90, "price": 715000, "orig": "Foot Reflexology with Hot Stone", "name": {"ko": "발 마사지 (핫스톤)", "en": "Foot reflexology with hot stone", "vi": "Massage chân đá nóng"}},
       {"min": 50, "price": 510000, "orig": "Shoulder & Neck", "name": {"ko": "어깨 · 목 집중", "en": "Shoulder & neck", "vi": "Vai & cổ"}},
       {"min": 60, "price": 560000, "orig": "Shoulder & Back", "name": {"ko": "어깨 · 등 집중", "en": "Shoulder & back", "vi": "Vai & lưng"}},
       {"min": 60, "price": 490000, "orig": "Natural Facial", "name": {"ko": "천연 페이셜", "en": "Natural facial", "vi": "Chăm sóc da mặt thiên nhiên"}},
       {"min": 60, "price": 510000, "orig": "Dermalogica Whitening", "name": {"ko": "미백 페이셜 (더말로지카)", "en": "Whitening facial (Dermalogica)", "vi": "Chăm sóc da trắng sáng (Dermalogica)"}},
       {"min": 60, "price": 560000, "orig": "Premium Herbal Body Scrub & Body Mask", "name": {"ko": "프리미엄 허브 바디 스크럽 · 마스크", "en": "Premium herbal body scrub & mask", "vi": "Tẩy da chết & đắp mặt nạ toàn thân thảo dược"}},
       {"min": 60, "price": 319000, "orig": "Nourishing Hair Wash 1 – Relaxing", "name": {"ko": "헤드 스파 샴푸", "en": "Head spa hair wash", "vi": "Gội đầu dưỡng sinh"}},
       {"min": 90, "price": 600000, "orig": "Nourishing Hair Wash 3 – New Life", "name": {"ko": "헤드 스파 샴푸 (긴 코스)", "en": "Head spa hair wash (long)", "vi": "Gội đầu dưỡng sinh (dài)"}},
       {"min": 120, "price": 934000, "orig": "Combo 1 – Rendez Vous (1 person)", "name": {"ko": "콤보 (마사지 + 관리)", "en": "Combo (massage + care)", "vi": "Combo (massage + chăm sóc)"}, "desc": {"ko": "구성은 상담 때 안내해요", "en": "Contents confirmed when booking", "vi": "Nội dung sẽ tư vấn khi đặt"}}
     ],
     "notice": {
       "ko": "마지막 예약은 60분 코스 밤 9시 · 90분 코스 밤 8시 반이에요.\n예약 시간 15분 전에 도착해 주세요. 10분 넘게 늦으면 예약이 취소될 수 있어요.\n만 5세 이상부터 받을 수 있어요.\n가격에 팁이 포함돼 있어요.",
       "en": "Last booking: 9 PM for 60-min and 8:30 PM for 90-min treatments.\nPlease arrive 15 minutes early — bookings may be cancelled if you are more than 10 minutes late.\nAges 5 and up.\nTips are included in the price.",
       "vi": "Nhận khách cuối: 21:00 cho gói 60 phút, 20:30 cho gói 90 phút.\nVui lòng đến trước 15 phút — trễ hơn 10 phút có thể bị hủy lịch.\nTừ 5 tuổi trở lên.\nGiá đã bao gồm tiền tip."}
   }$j$::jsonb
 where id = 'rendezvous-spa';

-- 2) 참 스파 다낭 (2호점) — 새로 (숨김으로 시작)
insert into public.shops (id, data, sort, published, updated_by)
select 'charm-spa-danang', $j${
  "id": "charm-spa-danang", "cat": "massage", "city": "danang",
  "name": {"ko": "참 스파 다낭 (2호점)", "en": "Charm Spa Da Nang (Nguyen Chi Thanh)", "vi": "Charm Spa Đà Nẵng (Nguyễn Chí Thanh)"},
  "address": {"ko": "283 Nguyễn Chí Thanh, Hải Châu, Đà Nẵng", "en": "283 Nguyen Chi Thanh, Hai Chau, Da Nang", "vi": "283 Nguyễn Chí Thanh, Hải Châu, Đà Nẵng"},
  "geo": [16.0688, 108.2209], "geoApprox": true, "map": "",
  "open": "", "close": "", "closed": [],
  "staffLangs": ["en", "vi"],
  "img": "", "imgPos": "50% 50%", "rating": 0, "reviews": 0, "verified": false,
  "desc": {
    "ko": "2013년에 문을 연 참 스파의 첫 지점이에요.\n한 시장 · 한강과 가까운 시내에 있어요.\n서비스룸 5개에 마사지 침대 15개 · 발 마사지 의자 3개가 있는 아담한 곳이에요.\n가족끼리 쓸 수 있는 가족 마사지룸이 따로 있어요.",
    "en": "Charm Spa's very first branch, opened in 2013.\nDowntown, close to Han Market and the Han River.\nA cosy spa with 5 treatment rooms — 15 massage beds and 3 foot massage chairs.\nThere is a separate family massage room.",
    "vi": "Chi nhánh đầu tiên của Charm Spa, mở từ 2013.\nỞ trung tâm, gần chợ Hàn và sông Hàn.\nSpa nhỏ xinh với 5 phòng — 15 giường massage và 3 ghế massage chân.\nCó phòng massage gia đình riêng."},
  "recommend": {"ko": "한 시장 구경 전후로 가볍게 받고 싶은 분", "en": "Those who want a massage before or after Han Market", "vi": "Người muốn massage trước hoặc sau khi đi chợ Hàn"},
  "tags": [
    {"ko": "한 시장 근처", "en": "Near Han Market", "vi": "Gần chợ Hàn"},
    {"ko": "가족 마사지룸", "en": "Family massage room", "vi": "Phòng massage gia đình"},
    {"ko": "참 스파 첫 지점", "en": "Charm Spa's first branch", "vi": "Chi nhánh đầu tiên"}],
  "menu": [
    {"min": 60, "price": 0, "orig": "Deep Tissue Body Massage", "name": {"ko": "딥티슈 마사지", "en": "Deep tissue massage", "vi": "Massage mô sâu"}},
    {"min": 90, "price": 0, "orig": "Deep Tissue Body Massage", "name": {"ko": "딥티슈 마사지", "en": "Deep tissue massage", "vi": "Massage mô sâu"}},
    {"min": 60, "price": 0, "orig": "Herbal & Hot Stone Body Massage", "name": {"ko": "허브 · 핫스톤 마사지", "en": "Herbal & hot stone massage", "vi": "Massage thảo dược & đá nóng"}},
    {"min": 90, "price": 0, "orig": "Herbal & Hot Stone Body Massage", "name": {"ko": "허브 · 핫스톤 마사지", "en": "Herbal & hot stone massage", "vi": "Massage thảo dược & đá nóng"}},
    {"min": 60, "price": 0, "orig": "Foot Massage", "name": {"ko": "발 마사지", "en": "Foot massage", "vi": "Massage chân"}},
    {"min": 60, "price": 0, "orig": "Dermalogica Facial", "name": {"ko": "페이셜 (더말로지카)", "en": "Facial (Dermalogica)", "vi": "Chăm sóc da mặt (Dermalogica)"}},
    {"min": 60, "price": 0, "orig": "Hair Wash", "name": {"ko": "헤드 스파 샴푸", "en": "Head spa hair wash", "vi": "Gội đầu dưỡng sinh"}}
  ],
  "notice": {
    "ko": "가격과 영업시간은 지금 확인하고 있어요.\n예약을 요청하시면 엉클데이가 확인해서 안내해 드려요.",
    "en": "Prices and opening hours are being confirmed.\nSend a booking request and Uncle Day will confirm the details for you.",
    "vi": "Giá và giờ mở cửa đang được xác nhận.\nHãy gửi yêu cầu đặt lịch, Uncle Day sẽ xác nhận cho bạn."}
}$j$::jsonb, coalesce((select sort from public.shops where id = 'rendezvous-spa'), 0), false, 'universe72'
 where not exists (select 1 from public.shops where id = 'charm-spa-danang');

-- 3) 검수 목록(검수 대기)에 올리기 — 홈페이지 · 원문 메뉴
insert into public.shop_sources (shop_id, review) values ('charm-spa-danang', 'todo') on conflict (shop_id) do nothing;
update public.shop_sources
   set web = 'https://charmspagrand.com/kr/', fb = 'https://www.facebook.com/charmspagrand', review = 'todo', updated_at = now(),
       crawled = coalesce(crawled, '{}'::jsonb) || $j${
         "hours": "09:00 - 23:00 (마지막 예약 60분 21:00 · 90분 20:30)",
         "address": "36 Thái Phiên, Phước Ninh, Hải Châu, Đà Nẵng",
         "features": ["남녀 분리 건식 · 습식 사우나 (마사지 이용 시 무료)", "시술 후 간식 · 허브차", "1인실 · 커플룸 · 가족룸 · VIP룸", "더말로지카 페이셜", "팁 포함 가격 (마이리얼트립 · 블로그 기준 · 마맵은 불포함 표기 → 확인 필요)"],
         "src": ["https://charmspagrand.com/kr/charm-spa-grand-da-nang.html", "https://mamap.co.kr (참 스파 그랜드 메뉴판)", "https://experiences.myrealtrip.com/products/3442211"],
         "note_u72": "예전 랑데뷰(8 Dương Tự Minh, 선짜) 지점 → 공식 지점 목록에 없음 · 이 업체를 그랜드 1호점으로 바꿈 · 구글 지도 다시 연결 필요"
       }$j$::jsonb
 where shop_id = 'rendezvous-spa';
update public.shop_sources
   set web = 'https://charmspagrand.com/kr/', fb = 'https://www.facebook.com/charmspadanang', review = 'todo', updated_at = now(),
       crawled = coalesce(crawled, '{}'::jsonb) || $j${
         "hours": "확인 필요",
         "address": "283 Nguyễn Chí Thanh, Hải Châu, Đà Nẵng",
         "menu": [
           {"name": "Deep Tissue Body Massage", "name_ko": "딥티슈 마사지", "minutes": 60, "price": ""},
           {"name": "Deep Tissue Body Massage", "name_ko": "딥티슈 마사지", "minutes": 90, "price": ""},
           {"name": "Herbal & Hot Stone Body Massage", "name_ko": "허브 · 핫스톤 마사지", "minutes": 60, "price": ""},
           {"name": "Herbal & Hot Stone Body Massage", "name_ko": "허브 · 핫스톤 마사지", "minutes": 90, "price": ""},
           {"name": "Foot Massage", "name_ko": "발 마사지", "minutes": 60, "price": ""},
           {"name": "Dermalogica Facial", "name_ko": "페이셜 (더말로지카)", "minutes": 60, "price": ""},
           {"name": "Hair Wash", "name_ko": "헤드 스파 샴푸", "minutes": 60, "price": ""}],
         "features": ["2013년 첫 지점", "서비스룸 5개 · 침대 15 · 발 마사지 의자 3", "가족 마사지룸", "한 시장 · 한강 근처"],
         "src": ["https://charmspagrand.com/kr/charm-spa-grand-da-nang.html", "https://www.klook.com/vi/activity/155424-charm-spa-massage-nguyen-chi-thanh-street-in-da-nang/"],
         "note_u72": "가격 · 영업시간 공개 자료 없음 → 가게에 확인 · 페이스북 페이지에 '닫음' 표시가 보여 영업 중인지도 한 번 확인 · 사진 허락 · 구글 지도 연결 필요"
       }$j$::jsonb
 where shop_id = 'charm-spa-danang';

-- 4) 검색어: '참스파 · 랑데뷰'로 찾아도 나오게
insert into public.search_synonyms (kind, target, words, updated_by)
select 'shop', x, '{}', 'universe72' from unnest(array['rendezvous-spa', 'charm-spa-danang']) x
 where not exists (select 1 from public.search_synonyms where kind = 'shop' and target = x);
update public.search_synonyms
   set words = (select array_agg(distinct w) from unnest(words || array['참스파','참스파그랜드','참스파 그랜드','charm spa','charm spa grand','랑데뷰','랑데뷰스파','타이피엔']) w),
       updated_at = now(), updated_by = 'universe72'
 where kind = 'shop' and target = 'rendezvous-spa';
update public.search_synonyms
   set words = (select array_agg(distinct w) from unnest(words || array['참스파','참스파다낭','참스파 2호점','charm spa','한시장 마사지']) w),
       updated_at = now(), updated_by = 'universe72'
 where kind = 'shop' and target = 'charm-spa-danang';

-- 5) 확인
select id, published, data->'name'->>'ko' as name, jsonb_array_length(data->'menu') as menus from public.shops where id in ('rendezvous-spa', 'charm-spa-danang');

-- 되돌리기 (필요할 때만):
-- update public.shops s set data = src.crawled->'before_u72' from public.shop_sources src where src.shop_id = s.id and s.id = 'rendezvous-spa' and src.crawled ? 'before_u72';
-- delete from public.shops where id = 'charm-spa-danang';
