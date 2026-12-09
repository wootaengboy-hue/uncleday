-- ===============================================================
-- universe94: 업체 지도 위치(위도 · 경도) 정확하게 채우기 (2026-12-09)
--  · 구글 장소 번호(gplace)로 확인한 위치를 shop.geo 에 넣고, '대략 위치' 표시(geoApprox)를 지워요
--  · 위치 없던 업체 · 대략 위치였던 업체 · 이미 있던 위치(0.3km 안팎 차이)를 모두 맞춰요 · 51곳
--  · 사랑방 스파(sarangbang-spa)는 저장된 장소 번호가 하노이 가게를 가리켜서, 주소(42B Lâm Hoành)로 다시 찾아 장소 번호도 바로잡아요
--  · 지도 사진 · 후기는 저장하지 않아요 · 위도 · 경도 숫자만 저장
--  · 백업 settings.backup_u94 (바뀌는 업체 전체) · 실행 뒤 관리자 새로고침(F5)
-- ===============================================================
insert into public.settings (key, value)
select 'backup_u94', jsonb_object_agg(id, data) from public.shops where id in ('ada-tran-spa', 'an-spa', 'aramsa-nails', 'aura-beauty', 'clover-spa', 'coleni-beauty', 'dahan-spa', 'dany-style', 'doctor-international', 'dong-a-beauty', 'dr-harvard', 'dr-quang-tuan', 'emly-beauty', 'face-wash-fox', 'foxy-md-clinic', 'golden-lotus-spa', 'grand-spa-nhatrang', 'happy-skin', 'herbal-spa', 'hieu-dep', 'j-spa', 'jw-korea-hospital', 'la-belle-spa', 'la-maison-grand-spa', 'linh-chau', 'lumi-lux-nail', 'miti-nail-spa', 'moringa-spa', 'mouse-hair-salon', 'ngo-massage-spa', 'nguon-spa', 'nha-spa', 'nq-spa', 'paragon-spa', 'rendezvous-spa', 'sarangbang-spa', 'seoul-plastic-danang', 'sform-clinic', 'skin-bar', 'soon-spa', 'soul-skin-spa', 'swan-spa', 'the-tien-con2our', 'view-spa', 'villa-aesthetica', 'villa-de-spa', 'w-spa-nail', 'waxing-danang', 'well-spa', 'white-spa-nail', 'xuan-truong')
on conflict (key) do nothing;

update public.shops set data = (jsonb_set(data, '{geo}', '[16.048226, 108.245687]'::jsonb, true) - 'geoApprox') where id = 'ada-tran-spa';
update public.shops set data = (jsonb_set(data, '{geo}', '[16.062381, 108.211858]'::jsonb, true) - 'geoApprox') where id = 'an-spa';
update public.shops set data = (jsonb_set(data, '{geo}', '[12.238717, 109.191483]'::jsonb, true) - 'geoApprox') where id = 'aramsa-nails';
update public.shops set data = (jsonb_set(data, '{geo}', '[16.074073, 108.17315]'::jsonb, true) - 'geoApprox') where id = 'aura-beauty';
update public.shops set data = (jsonb_set(data, '{geo}', '[16.062214, 108.223188]'::jsonb, true) - 'geoApprox') where id = 'clover-spa';
update public.shops set data = (jsonb_set(data, '{geo}', '[16.079113, 108.219967]'::jsonb, true) - 'geoApprox') where id = 'coleni-beauty';
update public.shops set data = (jsonb_set(data, '{geo}', '[16.038386, 108.249444]'::jsonb, true) - 'geoApprox') where id = 'dahan-spa';
update public.shops set data = (jsonb_set(data, '{geo}', '[16.030018, 108.222484]'::jsonb, true) - 'geoApprox') where id = 'dany-style';
update public.shops set data = (jsonb_set(data, '{geo}', '[16.059004, 108.210453]'::jsonb, true) - 'geoApprox') where id = 'doctor-international';
update public.shops set data = (jsonb_set(data, '{geo}', '[21.018444, 105.849409]'::jsonb, true) - 'geoApprox') where id = 'dong-a-beauty';
update public.shops set data = (jsonb_set(data, '{geo}', '[16.070033, 108.234702]'::jsonb, true) - 'geoApprox') where id = 'dr-harvard';
update public.shops set data = (jsonb_set(data, '{geo}', '[10.741017, 106.609125]'::jsonb, true) - 'geoApprox') where id = 'dr-quang-tuan';
update public.shops set data = (jsonb_set(data, '{geo}', '[16.063443, 108.208522]'::jsonb, true) - 'geoApprox') where id = 'emly-beauty';
update public.shops set data = (jsonb_set(data, '{geo}', '[16.066422, 108.223857]'::jsonb, true) - 'geoApprox') where id = 'face-wash-fox';
update public.shops set data = (jsonb_set(data, '{geo}', '[16.059821, 108.208676]'::jsonb, true) - 'geoApprox') where id = 'foxy-md-clinic';
update public.shops set data = (jsonb_set(data, '{geo}', '[10.779154, 106.704483]'::jsonb, true) - 'geoApprox') where id = 'golden-lotus-spa';
update public.shops set data = (jsonb_set(data, '{geo}', '[12.240105, 109.194828]'::jsonb, true) - 'geoApprox') where id = 'grand-spa-nhatrang';
update public.shops set data = (jsonb_set(data, '{geo}', '[16.055558, 108.221835]'::jsonb, true) - 'geoApprox') where id = 'happy-skin';
update public.shops set data = (jsonb_set(data, '{geo}', '[16.069025, 108.237026]'::jsonb, true) - 'geoApprox') where id = 'herbal-spa';
update public.shops set data = (jsonb_set(data, '{geo}', '[16.078291, 108.222181]'::jsonb, true) - 'geoApprox') where id = 'hieu-dep';
update public.shops set data = (jsonb_set(data, '{geo}', '[12.239651, 109.191404]'::jsonb, true) - 'geoApprox') where id = 'j-spa';
update public.shops set data = (jsonb_set(data, '{geo}', '[10.76955, 106.689152]'::jsonb, true) - 'geoApprox') where id = 'jw-korea-hospital';
update public.shops set data = (jsonb_set(data, '{geo}', '[21.032747, 105.850428]'::jsonb, true) - 'geoApprox') where id = 'la-belle-spa';
update public.shops set data = (jsonb_set(data, '{geo}', '[21.028396, 105.849644]'::jsonb, true) - 'geoApprox') where id = 'la-maison-grand-spa';
update public.shops set data = (jsonb_set(data, '{geo}', '[16.071683, 108.216608]'::jsonb, true) - 'geoApprox') where id = 'linh-chau';
update public.shops set data = (jsonb_set(data, '{geo}', '[12.239179, 109.191945]'::jsonb, true) - 'geoApprox') where id = 'lumi-lux-nail';
update public.shops set data = (jsonb_set(data, '{geo}', '[16.068055, 108.222973]'::jsonb, true) - 'geoApprox') where id = 'miti-nail-spa';
update public.shops set data = (jsonb_set(data, '{geo}', '[16.075997, 108.243418]'::jsonb, true) - 'geoApprox') where id = 'moringa-spa';
update public.shops set data = (jsonb_set(data, '{geo}', '[16.072571, 108.208627]'::jsonb, true) - 'geoApprox') where id = 'mouse-hair-salon';
update public.shops set data = (jsonb_set(data, '{geo}', '[10.810242, 106.667353]'::jsonb, true) - 'geoApprox') where id = 'ngo-massage-spa';
update public.shops set data = (jsonb_set(data, '{geo}', '[16.058869, 108.24481]'::jsonb, true) - 'geoApprox') where id = 'nguon-spa';
update public.shops set data = (jsonb_set(data, '{geo}', '[16.069689, 108.237043]'::jsonb, true) - 'geoApprox') where id = 'nha-spa';
update public.shops set data = (jsonb_set(data, '{geo}', '[16.075549, 108.220608]'::jsonb, true) - 'geoApprox') where id = 'nq-spa';
update public.shops set data = (jsonb_set(data, '{geo}', '[21.078733, 105.816344]'::jsonb, true) - 'geoApprox') where id = 'paragon-spa';
update public.shops set data = (jsonb_set(data, '{geo}', '[16.065148, 108.22273]'::jsonb, true) - 'geoApprox') where id = 'rendezvous-spa';
update public.shops set data = (jsonb_set(data, '{geo}', '[16.061612, 108.245268]'::jsonb, true) - 'geoApprox') || jsonb_build_object('gplace', 'ChIJIxvQZrbG64URr1P42ntOyIM') where id = 'sarangbang-spa';
update public.shops set data = (jsonb_set(data, '{geo}', '[16.056945, 108.206709]'::jsonb, true) - 'geoApprox') where id = 'seoul-plastic-danang';
update public.shops set data = (jsonb_set(data, '{geo}', '[16.058981, 108.211775]'::jsonb, true) - 'geoApprox') where id = 'sform-clinic';
update public.shops set data = (jsonb_set(data, '{geo}', '[16.062899, 108.221881]'::jsonb, true) - 'geoApprox') where id = 'skin-bar';
update public.shops set data = (jsonb_set(data, '{geo}', '[16.064357, 108.218889]'::jsonb, true) - 'geoApprox') where id = 'soon-spa';
update public.shops set data = (jsonb_set(data, '{geo}', '[16.079802, 108.218499]'::jsonb, true) - 'geoApprox') where id = 'soul-skin-spa';
update public.shops set data = (jsonb_set(data, '{geo}', '[10.786824, 106.694368]'::jsonb, true) - 'geoApprox') where id = 'swan-spa';
update public.shops set data = (jsonb_set(data, '{geo}', '[16.045424, 108.210963]'::jsonb, true) - 'geoApprox') where id = 'the-tien-con2our';
update public.shops set data = (jsonb_set(data, '{geo}', '[16.066022, 108.223161]'::jsonb, true) - 'geoApprox') where id = 'view-spa';
update public.shops set data = (jsonb_set(data, '{geo}', '[10.805043, 106.735779]'::jsonb, true) - 'geoApprox') where id = 'villa-aesthetica';
update public.shops set data = (jsonb_set(data, '{geo}', '[16.034504, 108.229748]'::jsonb, true) - 'geoApprox') where id = 'villa-de-spa';
update public.shops set data = (jsonb_set(data, '{geo}', '[12.240078, 109.192488]'::jsonb, true) - 'geoApprox') where id = 'w-spa-nail';
update public.shops set data = (jsonb_set(data, '{geo}', '[16.056368, 108.241793]'::jsonb, true) - 'geoApprox') where id = 'waxing-danang';
update public.shops set data = (jsonb_set(data, '{geo}', '[12.239508, 109.192339]'::jsonb, true) - 'geoApprox') where id = 'well-spa';
update public.shops set data = (jsonb_set(data, '{geo}', '[12.238922, 109.190014]'::jsonb, true) - 'geoApprox') where id = 'white-spa-nail';
update public.shops set data = (jsonb_set(data, '{geo}', '[16.026426, 108.221651]'::jsonb, true) - 'geoApprox') where id = 'xuan-truong';

select id, data->'geo' as geo, data ? 'geoApprox' as approx from public.shops where id in ('ada-tran-spa', 'an-spa', 'aramsa-nails', 'aura-beauty', 'clover-spa', 'coleni-beauty', 'dahan-spa', 'dany-style', 'doctor-international', 'dong-a-beauty', 'dr-harvard', 'dr-quang-tuan', 'emly-beauty', 'face-wash-fox', 'foxy-md-clinic', 'golden-lotus-spa', 'grand-spa-nhatrang', 'happy-skin', 'herbal-spa', 'hieu-dep', 'j-spa', 'jw-korea-hospital', 'la-belle-spa', 'la-maison-grand-spa', 'linh-chau', 'lumi-lux-nail', 'miti-nail-spa', 'moringa-spa', 'mouse-hair-salon', 'ngo-massage-spa', 'nguon-spa', 'nha-spa', 'nq-spa', 'paragon-spa', 'rendezvous-spa', 'sarangbang-spa', 'seoul-plastic-danang', 'sform-clinic', 'skin-bar', 'soon-spa', 'soul-skin-spa', 'swan-spa', 'the-tien-con2our', 'view-spa', 'villa-aesthetica', 'villa-de-spa', 'w-spa-nail', 'waxing-danang', 'well-spa', 'white-spa-nail', 'xuan-truong') order by id;

-- 되돌리기 (필요할 때만 주석을 풀고 실행)
-- update public.shops s set data = (select value -> s.id from public.settings where key = 'backup_u94') where s.id in ('ada-tran-spa', 'an-spa', 'aramsa-nails', 'aura-beauty', 'clover-spa', 'coleni-beauty', 'dahan-spa', 'dany-style', 'doctor-international', 'dong-a-beauty', 'dr-harvard', 'dr-quang-tuan', 'emly-beauty', 'face-wash-fox', 'foxy-md-clinic', 'golden-lotus-spa', 'grand-spa-nhatrang', 'happy-skin', 'herbal-spa', 'hieu-dep', 'j-spa', 'jw-korea-hospital', 'la-belle-spa', 'la-maison-grand-spa', 'linh-chau', 'lumi-lux-nail', 'miti-nail-spa', 'moringa-spa', 'mouse-hair-salon', 'ngo-massage-spa', 'nguon-spa', 'nha-spa', 'nq-spa', 'paragon-spa', 'rendezvous-spa', 'sarangbang-spa', 'seoul-plastic-danang', 'sform-clinic', 'skin-bar', 'soon-spa', 'soul-skin-spa', 'swan-spa', 'the-tien-con2our', 'view-spa', 'villa-aesthetica', 'villa-de-spa', 'w-spa-nail', 'waxing-danang', 'well-spa', 'white-spa-nail', 'xuan-truong');
