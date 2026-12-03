-- ===============================================================
-- universe85: 🔒 업체 연락처 시트 → 관리자 계약 정보에 넣기 (2026-12-03)
--  출처: Claude 시트 '엉클데이 업체 연락처' > 업체 연락처 탭 (41곳 · 업체 ID 기준)
--  · 저장 위치 = shop_private.contract (관리자만 읽는 표) — 손님 화면 · 업체 공개 정보(shops)에는 안 들어가요
--  · 이메일 → 이메일 칸 · 왓츠앱 번호 → 전화 칸 · 잘로 → 잘로 칸 · 카카오·라인·위챗·인스타 → '카톡/기타 메신저' 칸
--  · 이미 적어 둔 칸은 그대로 두고 빈칸만 채워요 (덮어쓰지 않아요)
--  · 시트 메모와 연락 상태는 계약 메모 아래에 한 줄로 붙여요 (두 번 실행해도 한 번만)
--  · 홈페이지 · 페이스북은 이미 업체 정보에 있어서 건드리지 않아요
--  · 백업 settings.backup_u85 · 실행 뒤 관리자 새로고침(F5)
-- ===============================================================
-- 0) 백업: 지금 계약 정보를 설정 표 backup_u85 에 통째로 남겨요 (처음 실행할 때만)
insert into public.settings (key, value)
select 'backup_u85', coalesce(jsonb_object_agg(shop_id, contract), '{}'::jsonb) from public.shop_private
on conflict (key) do nothing;

with sheet as (
  select x->>'shop_id' as shop_id, x - 'shop_id' - 'memo' as ct, x->>'memo' as memo
    from jsonb_array_elements($j$[
{
"shop_id": "dahan-spa",
"email": "dahanspa12@gmail.com",
"phone": "+84 94 118 5762 (WhatsApp)",
"kakao": "카카오 pf.kakao.com/_xhcsYxl",
"memo": "[연락처 시트 12/3] 호이안 본점 체인 · 연락 상태: 연락 전"
},
{
"shop_id": "azit-spa",
"memo": "[연락처 시트 12/3] 공개 연락처 못 찾음 → 현장 방문 · 연락 상태: 현장 방문 필요"
},
{
"shop_id": "villa-de-spa",
"memo": "[연락처 시트 12/3] 페이스북 메신저로 연락 · 연락 상태: 연락 전"
},
{
"shop_id": "view-spa",
"email": "sun.kool0o0@gmail.com",
"memo": "[연락처 시트 12/3] 개인 메일로 보임 · 페이스북에 공개된 주소 · 연락 상태: 연락 전"
},
{
"shop_id": "rendezvous-spa",
"memo": "[연락처 시트 12/3] Charm Spa 체인 지점 · 페이스북 메신저로 연락 · 연락 상태: 연락 전"
},
{
"shop_id": "moringa-spa",
"email": "moringaspadanang@gmail.com",
"memo": "[연락처 시트 12/3] 연락 상태: 연락 전"
},
{
"shop_id": "herbal-spa",
"email": "herbalspadn@gmail.com",
"phone": "+84 901 825 789 (WhatsApp)",
"zalo": "+84 901 825 789",
"kakao": "Line herbalspa",
"memo": "[연락처 시트 12/3] 다낭 2개 지점 체인 · 연락 상태: 연락 전"
},
{
"shop_id": "sarangbang-spa",
"memo": "[연락처 시트 12/3] 공개 연락처 못 찾음 → 현장 방문 · 연락 상태: 현장 방문 필요"
},
{
"shop_id": "papaya-spa",
"memo": "[연락처 시트 12/3] 공개 연락처 못 찾음 → 현장 방문 · 연락 상태: 현장 방문 필요"
},
{
"shop_id": "clover-spa",
"email": "cloverspadanang@gmail.com",
"phone": "+84 909 433 086 (WhatsApp)",
"zalo": "0909 433 086",
"memo": "[연락처 시트 12/3] 여러 도시 체인 · 연락 상태: 연락 전"
},
{
"shop_id": "sform-clinic",
"kakao": "인스타그램 instagram.com/sformclinic.global",
"memo": "[연락처 시트 12/3] 홈페이지·메일 못 찾음 · 연락 상태: 연락 전"
},
{
"shop_id": "doctor-international",
"phone": "+84 935 412 283 (WhatsApp)",
"memo": "[연락처 시트 12/3] 연락 상태: 연락 전"
},
{
"shop_id": "seoul-plastic-danang",
"email": "cskh@seoulcenter.vn",
"memo": "[연락처 시트 12/3] 서울센터 체인 다낭점 · 고객센터 메일 · 연락 상태: 연락 전"
},
{
"shop_id": "dr-harvard",
"email": "doctorbeauty43@gmail.com",
"memo": "[연락처 시트 12/3] 연락 상태: 연락 전"
},
{
"shop_id": "linh-chau",
"email": "thammyvienlinhchau1973@gmail.com",
"memo": "[연락처 시트 12/3] 연락 상태: 연락 전"
},
{
"shop_id": "xuan-truong",
"email": "tuvan@thammyxuantruong.com",
"memo": "[연락처 시트 12/3] 체인 · 다낭점 152A 2/9 거리 · 연락 상태: 연락 전"
},
{
"shop_id": "golden-lotus-spa",
"email": "igoldenlotu6@gmail.com",
"memo": "[연락처 시트 12/3] Golden Lotus 그룹 · 연락 상태: 연락 전"
},
{
"shop_id": "ngo-massage-spa",
"memo": "[연락처 시트 12/3] 연락 상태: 연락 전"
},
{
"shop_id": "swan-spa",
"phone": "+84 869 745 586 (WhatsApp)",
"zalo": "+84 869 745 586",
"kakao": "카카오 pf.kakao.com/_xgFhBX · WeChat swanspavn",
"memo": "[연락처 시트 12/3] 연락 상태: 연락 전"
},
{
"shop_id": "jw-korea-hospital",
"email": "cskh.benhvienjw@gmail.com",
"phone": "+84 964 845 399 (WhatsApp)",
"zalo": "잘로 있음 (번호 확인 필요)",
"memo": "[연락처 시트 12/3] 연락 상태: 연락 전"
},
{
"shop_id": "dr-quang-tuan",
"email": "info@thammyquangtuan.com",
"phone": "+84 914 045 843 (WhatsApp)",
"memo": "[연락처 시트 12/3] 연락 상태: 연락 전"
},
{
"shop_id": "dr-thanh-hoa",
"memo": "[연락처 시트 12/3] 공개 연락처 못 찾음 → 현장 방문 · 연락 상태: 현장 방문 필요"
},
{
"shop_id": "villa-aesthetica",
"email": "sale@villaaesthetica.com",
"kakao": "인스타그램 instagram.com/villaaesthetica",
"memo": "[연락처 시트 12/3] 메일은 인스타그램에 공개된 것 · 연락 상태: 연락 전"
},
{
"shop_id": "paragon-spa",
"memo": "[연락처 시트 12/3] 페이스북 메신저로 연락 · 연락 상태: 연락 전"
},
{
"shop_id": "la-belle-spa",
"email": "hanoilabelleviespa@gmail.com",
"phone": "+84 96 520 3851 (WhatsApp)",
"zalo": "+84 96 520 3851",
"kakao": "카카오톡 +84 96 520 3851",
"memo": "[연락처 시트 12/3] 연락 상태: 연락 전"
},
{
"shop_id": "la-maison-grand-spa",
"email": "booking@lamaisonspa.com.vn",
"memo": "[연락처 시트 12/3] 예약용 메일 · La Maison 체인 · 연락 상태: 연락 전"
},
{
"shop_id": "vinmec-view",
"email": "info@vinmec.com",
"memo": "[연락처 시트 12/3] 빈멕 병원 그룹 대표 메일 · 담당 부서 연결 필요 · 연락 상태: 연락 전"
},
{
"shop_id": "dong-a-beauty",
"memo": "[연락처 시트 12/3] 체인 · 연락 상태: 연락 전"
},
{
"shop_id": "white-spa-nail",
"zalo": "0967 861 380",
"memo": "[연락처 시트 12/3] 연락 상태: 연락 전"
},
{
"shop_id": "j-spa",
"email": "thuytran@victoriainvestmentgroup.com",
"memo": "[연락처 시트 12/3] ⚠ 채용 공고에 있던 메일 · 담당자 확인 필요 · 연락 상태: 연락 전"
},
{
"shop_id": "well-spa",
"memo": "[연락처 시트 12/3] 페이스북 메신저로 연락 · 연락 상태: 연락 전"
},
{
"shop_id": "grand-spa-nhatrang",
"email": "candc01company@gmail.com",
"memo": "[연락처 시트 12/3] ⚠ 채용 공고에 있던 메일 · 담당자 확인 필요 · 연락 상태: 연락 전"
},
{
"shop_id": "w-spa-nail",
"phone": "+84 876 172 676 (WhatsApp)",
"memo": "[연락처 시트 12/3] 연락 상태: 연락 전"
},
{
"shop_id": "lumi-lux-nail",
"memo": "[연락처 시트 12/3] 페이스북 메신저로 연락 · 연락 상태: 연락 전"
},
{
"shop_id": "aramsa-nails",
"email": "aramsaspa.nhatrang@gmail.com",
"memo": "[연락처 시트 12/3] 연락 상태: 연락 전"
},
{
"shop_id": "vinpearl-spa-nhatrang",
"email": "res.VPRSBYNT@vinpearl.com",
"memo": "[연락처 시트 12/3] 리조트 예약 메일 · 스파 담당 연결 필요 · 연락 상태: 연락 전"
},
{
"shop_id": "cho-ray-aesthetic",
"memo": "[연락처 시트 12/3] 공개 연락처 못 찾음 → 현장 방문 · 연락 상태: 현장 방문 필요"
},
{
"shop_id": "dr-dung-clinic",
"memo": "[연락처 시트 12/3] 공개 연락처 못 찾음 → 현장 방문 · 연락 상태: 현장 방문 필요"
},
{
"shop_id": "anna-huynh",
"memo": "[연락처 시트 12/3] 공개 연락처 못 찾음 → 현장 방문 · 연락 상태: 현장 방문 필요"
},
{
"shop_id": "vvs-nhatrang",
"email": "tuvanthammybacsison@gmail.com",
"memo": "[연락처 시트 12/3] ⚠ 블로그 글에서 찾은 메일 · 확인 필요 · 연락 상태: 연락 전"
},
{
"shop_id": "seras-spa",
"zalo": "0797 768 999",
"memo": "[연락처 시트 12/3] 연락 상태: 연락 전"
}
]$j$::jsonb) x
)
-- 1) 계약 정보 줄이 아직 없는 업체는 빈 줄부터 만들어요
, ins as (
  insert into public.shop_private (shop_id, notes)
  select s.shop_id, '{}'::jsonb from sheet s join public.shops sh on sh.id = s.shop_id
  on conflict (shop_id) do nothing
  returning shop_id
)
select count(*) as 새로_만든_계약정보 from ins;

with sheet as (
  select x->>'shop_id' as shop_id, x - 'shop_id' - 'memo' as ct, x->>'memo' as memo
    from jsonb_array_elements($j$[
{
"shop_id": "dahan-spa",
"email": "dahanspa12@gmail.com",
"phone": "+84 94 118 5762 (WhatsApp)",
"kakao": "카카오 pf.kakao.com/_xhcsYxl",
"memo": "[연락처 시트 12/3] 호이안 본점 체인 · 연락 상태: 연락 전"
},
{
"shop_id": "azit-spa",
"memo": "[연락처 시트 12/3] 공개 연락처 못 찾음 → 현장 방문 · 연락 상태: 현장 방문 필요"
},
{
"shop_id": "villa-de-spa",
"memo": "[연락처 시트 12/3] 페이스북 메신저로 연락 · 연락 상태: 연락 전"
},
{
"shop_id": "view-spa",
"email": "sun.kool0o0@gmail.com",
"memo": "[연락처 시트 12/3] 개인 메일로 보임 · 페이스북에 공개된 주소 · 연락 상태: 연락 전"
},
{
"shop_id": "rendezvous-spa",
"memo": "[연락처 시트 12/3] Charm Spa 체인 지점 · 페이스북 메신저로 연락 · 연락 상태: 연락 전"
},
{
"shop_id": "moringa-spa",
"email": "moringaspadanang@gmail.com",
"memo": "[연락처 시트 12/3] 연락 상태: 연락 전"
},
{
"shop_id": "herbal-spa",
"email": "herbalspadn@gmail.com",
"phone": "+84 901 825 789 (WhatsApp)",
"zalo": "+84 901 825 789",
"kakao": "Line herbalspa",
"memo": "[연락처 시트 12/3] 다낭 2개 지점 체인 · 연락 상태: 연락 전"
},
{
"shop_id": "sarangbang-spa",
"memo": "[연락처 시트 12/3] 공개 연락처 못 찾음 → 현장 방문 · 연락 상태: 현장 방문 필요"
},
{
"shop_id": "papaya-spa",
"memo": "[연락처 시트 12/3] 공개 연락처 못 찾음 → 현장 방문 · 연락 상태: 현장 방문 필요"
},
{
"shop_id": "clover-spa",
"email": "cloverspadanang@gmail.com",
"phone": "+84 909 433 086 (WhatsApp)",
"zalo": "0909 433 086",
"memo": "[연락처 시트 12/3] 여러 도시 체인 · 연락 상태: 연락 전"
},
{
"shop_id": "sform-clinic",
"kakao": "인스타그램 instagram.com/sformclinic.global",
"memo": "[연락처 시트 12/3] 홈페이지·메일 못 찾음 · 연락 상태: 연락 전"
},
{
"shop_id": "doctor-international",
"phone": "+84 935 412 283 (WhatsApp)",
"memo": "[연락처 시트 12/3] 연락 상태: 연락 전"
},
{
"shop_id": "seoul-plastic-danang",
"email": "cskh@seoulcenter.vn",
"memo": "[연락처 시트 12/3] 서울센터 체인 다낭점 · 고객센터 메일 · 연락 상태: 연락 전"
},
{
"shop_id": "dr-harvard",
"email": "doctorbeauty43@gmail.com",
"memo": "[연락처 시트 12/3] 연락 상태: 연락 전"
},
{
"shop_id": "linh-chau",
"email": "thammyvienlinhchau1973@gmail.com",
"memo": "[연락처 시트 12/3] 연락 상태: 연락 전"
},
{
"shop_id": "xuan-truong",
"email": "tuvan@thammyxuantruong.com",
"memo": "[연락처 시트 12/3] 체인 · 다낭점 152A 2/9 거리 · 연락 상태: 연락 전"
},
{
"shop_id": "golden-lotus-spa",
"email": "igoldenlotu6@gmail.com",
"memo": "[연락처 시트 12/3] Golden Lotus 그룹 · 연락 상태: 연락 전"
},
{
"shop_id": "ngo-massage-spa",
"memo": "[연락처 시트 12/3] 연락 상태: 연락 전"
},
{
"shop_id": "swan-spa",
"phone": "+84 869 745 586 (WhatsApp)",
"zalo": "+84 869 745 586",
"kakao": "카카오 pf.kakao.com/_xgFhBX · WeChat swanspavn",
"memo": "[연락처 시트 12/3] 연락 상태: 연락 전"
},
{
"shop_id": "jw-korea-hospital",
"email": "cskh.benhvienjw@gmail.com",
"phone": "+84 964 845 399 (WhatsApp)",
"zalo": "잘로 있음 (번호 확인 필요)",
"memo": "[연락처 시트 12/3] 연락 상태: 연락 전"
},
{
"shop_id": "dr-quang-tuan",
"email": "info@thammyquangtuan.com",
"phone": "+84 914 045 843 (WhatsApp)",
"memo": "[연락처 시트 12/3] 연락 상태: 연락 전"
},
{
"shop_id": "dr-thanh-hoa",
"memo": "[연락처 시트 12/3] 공개 연락처 못 찾음 → 현장 방문 · 연락 상태: 현장 방문 필요"
},
{
"shop_id": "villa-aesthetica",
"email": "sale@villaaesthetica.com",
"kakao": "인스타그램 instagram.com/villaaesthetica",
"memo": "[연락처 시트 12/3] 메일은 인스타그램에 공개된 것 · 연락 상태: 연락 전"
},
{
"shop_id": "paragon-spa",
"memo": "[연락처 시트 12/3] 페이스북 메신저로 연락 · 연락 상태: 연락 전"
},
{
"shop_id": "la-belle-spa",
"email": "hanoilabelleviespa@gmail.com",
"phone": "+84 96 520 3851 (WhatsApp)",
"zalo": "+84 96 520 3851",
"kakao": "카카오톡 +84 96 520 3851",
"memo": "[연락처 시트 12/3] 연락 상태: 연락 전"
},
{
"shop_id": "la-maison-grand-spa",
"email": "booking@lamaisonspa.com.vn",
"memo": "[연락처 시트 12/3] 예약용 메일 · La Maison 체인 · 연락 상태: 연락 전"
},
{
"shop_id": "vinmec-view",
"email": "info@vinmec.com",
"memo": "[연락처 시트 12/3] 빈멕 병원 그룹 대표 메일 · 담당 부서 연결 필요 · 연락 상태: 연락 전"
},
{
"shop_id": "dong-a-beauty",
"memo": "[연락처 시트 12/3] 체인 · 연락 상태: 연락 전"
},
{
"shop_id": "white-spa-nail",
"zalo": "0967 861 380",
"memo": "[연락처 시트 12/3] 연락 상태: 연락 전"
},
{
"shop_id": "j-spa",
"email": "thuytran@victoriainvestmentgroup.com",
"memo": "[연락처 시트 12/3] ⚠ 채용 공고에 있던 메일 · 담당자 확인 필요 · 연락 상태: 연락 전"
},
{
"shop_id": "well-spa",
"memo": "[연락처 시트 12/3] 페이스북 메신저로 연락 · 연락 상태: 연락 전"
},
{
"shop_id": "grand-spa-nhatrang",
"email": "candc01company@gmail.com",
"memo": "[연락처 시트 12/3] ⚠ 채용 공고에 있던 메일 · 담당자 확인 필요 · 연락 상태: 연락 전"
},
{
"shop_id": "w-spa-nail",
"phone": "+84 876 172 676 (WhatsApp)",
"memo": "[연락처 시트 12/3] 연락 상태: 연락 전"
},
{
"shop_id": "lumi-lux-nail",
"memo": "[연락처 시트 12/3] 페이스북 메신저로 연락 · 연락 상태: 연락 전"
},
{
"shop_id": "aramsa-nails",
"email": "aramsaspa.nhatrang@gmail.com",
"memo": "[연락처 시트 12/3] 연락 상태: 연락 전"
},
{
"shop_id": "vinpearl-spa-nhatrang",
"email": "res.VPRSBYNT@vinpearl.com",
"memo": "[연락처 시트 12/3] 리조트 예약 메일 · 스파 담당 연결 필요 · 연락 상태: 연락 전"
},
{
"shop_id": "cho-ray-aesthetic",
"memo": "[연락처 시트 12/3] 공개 연락처 못 찾음 → 현장 방문 · 연락 상태: 현장 방문 필요"
},
{
"shop_id": "dr-dung-clinic",
"memo": "[연락처 시트 12/3] 공개 연락처 못 찾음 → 현장 방문 · 연락 상태: 현장 방문 필요"
},
{
"shop_id": "anna-huynh",
"memo": "[연락처 시트 12/3] 공개 연락처 못 찾음 → 현장 방문 · 연락 상태: 현장 방문 필요"
},
{
"shop_id": "vvs-nhatrang",
"email": "tuvanthammybacsison@gmail.com",
"memo": "[연락처 시트 12/3] ⚠ 블로그 글에서 찾은 메일 · 확인 필요 · 연락 상태: 연락 전"
},
{
"shop_id": "seras-spa",
"zalo": "0797 768 999",
"memo": "[연락처 시트 12/3] 연락 상태: 연락 전"
}
]$j$::jsonb) x
)
-- 2) 빈칸만 채우기 + 메모 한 줄 붙이기
update public.shop_private p
   set contract = (
         select coalesce(p.contract, '{}'::jsonb) || coalesce(jsonb_object_agg(k, v), '{}'::jsonb)
           from jsonb_each(s.ct) e(k, v)
          where coalesce(p.contract->>k, '') = ''
       ) || case when coalesce(p.contract->>'memo', '') like '%[연락처 시트 12/3]%' then '{}'::jsonb
                 else jsonb_build_object('memo', concat_ws(E'\n', nullif(p.contract->>'memo', ''), s.memo)) end
  from sheet s
 where p.shop_id = s.shop_id;

-- 확인: 연락처가 들어간 업체 수 (관리자만 보는 표)
select count(*) filter (where contract->>'email' <> '') as 이메일,
       count(*) filter (where contract->>'phone' <> '') as 전화,
       count(*) filter (where contract->>'zalo' <> '') as 잘로,
       count(*) filter (where contract->>'kakao' <> '') as 기타메신저,
       count(*) filter (where contract->>'memo' like '%[연락처 시트 12/3]%') as 메모붙음
  from public.shop_private;

-- 되돌리기 (필요할 때만):
-- update public.shop_private p set contract = b.value->p.shop_id from public.settings b where b.key = 'backup_u85' and b.value ? p.shop_id;
