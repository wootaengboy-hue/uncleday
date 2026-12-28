-- ===============================================================
-- universe161: 지도 위치 · 장소 ID 정리 (2026-12-28)
--  · 12/28 지도 보기 점검: 저장된 위치(geo)와 구글 장소 ID(gplace)가 서로 다른 가게를 가리키는 업체 정리
--  · A. geo 를 장소 ID 의 위치로 맞춤 53곳 (장소 ID 는 이름 · 주소 검색과 맞고 geo 만 어긋난 곳 · geo 값 하나만 바뀜)
--  · B. gplace 를 다시 찾은 장소 ID 로 바꿈 6곳 (저장된 ID 가 다른 도시 · 다른 가게를 가리키던 곳 · geo 는 그대로)
--  · 바꾸는 값은 위치(위도 · 경도)와 장소 ID 뿐이에요 (구글 사진 · 후기 · 평점 저장 안 함 · 연락처 없음)
--  · 지금 값이 점검 때와 같을 때만 바꿔요 (그 사이 관리자가 고친 업체는 건드리지 않음 · 두 번 실행해도 같음)
--  · 자동 판단이 애매한 36곳은 이 파일에 없어요 (대표님 확인 뒤 따로)
--  · 백업 settings.backup_u161 (업체 id 별 바꾸기 전 geo · gplace)
-- ===============================================================
insert into public.settings (key, value)
select 'backup_u161', coalesce(jsonb_object_agg(id, jsonb_build_object('geo', data->'geo', 'gplace', data->'gplace')), '{}'::jsonb)
  from public.shops where id in ('2k-beauty-room-phu-quoc','an-an-yen-yen-spa','an-moc-hoa-spa','anh-duong-spa-ho-chi-minh','ansan-massage-bac-ninh','beach-bamboo-spa-nail','beyou-beauty-spa-nha-trang','bloom-spa-phu-quoc','blue-sky-spa-hanoi','chula-spa-danang','chula-spa-massage-danang','cloud-spa-da-nang','co-spa-dalat','comodo-spa-nhatrang','dr-j-j-korea-beauty-center-ho-chi-minh','dum-spa-goi-dau-duong-sinh-da-nang','enzym-spa-ho-chi-minh','eva-spa-bac-ninh','evy-spa-phu-quoc','hong-ny-massage-danang','lady-sabi-spa-bac-ninh','lami-massage-spa-ha-long','lami-spa-yen-phong','lavie-spa-goi-dau-duong-sinh-da-nang','lotus-spa-candle-spa-phu-quoc','lotus-spa-nhatrang','lua-spa-ho-chi-minh','maily-head-massage-ha-long','massage-flowers-ha-long','may-spa-tu-son','mee-skin-beauty-quy-nhon','mint-spa-phu-quoc','newlife-skinlab-yen-phong','ohara-spa-nail-phu-quoc','on-spa-ho-chi-minh','phaya-thai-spa-thao-dien-ho-chi-minh','queen-spa-nha-trang','rose-spa-dakao-quan-1','sanh-homestay-herbal-bath-sapa','sen-hoang-gia-spa','sinh-y-spa-ho-chi-minh','sorella-beauty-spa','spa-tuong-vy-ho-chi-minh','sunset-town-massage-nail-phu-quoc','the-day-kspa-ho-chi-minh','thu-ngan-spa-center-hue','thuy-moc-spa-dalat','tiki-beauty-spa','tranquility-spa-phu-quoc','ut-oi-spa-quan-4-ho-chi-minh','vedana-wellness-spa-hue','vincharm-spa-ha-long','yojung-spa-da-nang','hoang-gia-spa-dalat','la-belle-vie-spa-da-nang','nail-mi-spa-nguyen-hue-sapa','nana-spa-2-phu-quoc','spa-like-phu-quoc','sun-spa-phu-quoc')
on conflict (key) do nothing;

-- A. 위치만 맞춤
update public.shops s
   set data = jsonb_set(s.data, '{geo}', v.new_geo)
  from (values
  ('2k-beauty-room-phu-quoc', '[10.018235, 104.009822]'::jsonb, '[10.036302, 104.00919]'::jsonb),
  ('an-an-yen-yen-spa', '[21.029402, 106.192582]'::jsonb, '[21.013507, 106.199453]'::jsonb),
  ('an-moc-hoa-spa', '[21.172261, 106.074397]'::jsonb, '[21.165284, 106.053451]'::jsonb),
  ('anh-duong-spa-ho-chi-minh', '[10.758534, 106.700119]'::jsonb, '[10.754949, 106.70875]'::jsonb),
  ('ansan-massage-bac-ninh', '[21.172452, 106.058278]'::jsonb, '[21.079149, 105.965888]'::jsonb),
  ('beach-bamboo-spa-nail', '[16.051801, 108.246886]'::jsonb, '[16.055301, 108.244028]'::jsonb),
  ('beyou-beauty-spa-nha-trang', '[12.245842, 109.18691]'::jsonb, '[12.286288, 109.194569]'::jsonb),
  ('bloom-spa-phu-quoc', '[10.032502, 104.005834]'::jsonb, '[10.115937, 103.981563]'::jsonb),
  ('blue-sky-spa-hanoi', '[21.033388, 105.853869]'::jsonb, '[21.034992, 105.847442]'::jsonb),
  ('chula-spa-danang', '[16.061094, 108.237481]'::jsonb, '[16.081014, 108.229811]'::jsonb),
  ('chula-spa-massage-danang', '[16.062095, 108.237772]'::jsonb, '[16.043419, 108.221649]'::jsonb),
  ('cloud-spa-da-nang', '[16.050559, 108.246519]'::jsonb, '[16.000834, 108.267195]'::jsonb),
  ('co-spa-dalat', '[11.94263, 108.43481]'::jsonb, '[11.941119, 108.432047]'::jsonb),
  ('comodo-spa-nhatrang', '[12.211745, 109.212481]'::jsonb, '[12.230966, 109.19776]'::jsonb),
  ('dr-j-j-korea-beauty-center-ho-chi-minh', '[10.79329, 106.722514]'::jsonb, '[10.721951, 106.714401]'::jsonb),
  ('dum-spa-goi-dau-duong-sinh-da-nang', '[16.057567, 108.206363]'::jsonb, '[16.044445, 108.211782]'::jsonb),
  ('enzym-spa-ho-chi-minh', '[10.727502, 106.711145]'::jsonb, '[10.731788, 106.707974]'::jsonb),
  ('eva-spa-bac-ninh', '[21.1759, 106.061974]'::jsonb, '[21.178288, 106.064564]'::jsonb),
  ('evy-spa-phu-quoc', '[10.194938, 103.965688]'::jsonb, '[10.260864, 103.938423]'::jsonb),
  ('hong-ny-massage-danang', '[16.052566, 108.246926]'::jsonb, '[16.04969, 108.247816]'::jsonb),
  ('lady-sabi-spa-bac-ninh', '[21.172355, 106.057607]'::jsonb, '[21.165755, 106.072529]'::jsonb),
  ('lami-massage-spa-ha-long', '[20.947076, 107.032776]'::jsonb, '[20.950592, 107.099142]'::jsonb),
  ('lami-spa-yen-phong', '[21.201729, 105.953613]'::jsonb, '[21.176589, 106.071495]'::jsonb),
  ('lavie-spa-goi-dau-duong-sinh-da-nang', '[16.073329, 108.167917]'::jsonb, '[16.077758, 108.16533]'::jsonb),
  ('lotus-spa-candle-spa-phu-quoc', '[10.2156272, 103.9609338]'::jsonb, '[10.194525, 103.966662]'::jsonb),
  ('lotus-spa-nhatrang', '[12.233268, 109.195307]'::jsonb, '[12.239544, 109.192682]'::jsonb),
  ('lua-spa-ho-chi-minh', '[10.785089, 106.694532]'::jsonb, '[10.785244, 106.700101]'::jsonb),
  ('maily-head-massage-ha-long', '[20.960048, 107.020175]'::jsonb, '[20.959076, 107.048155]'::jsonb),
  ('massage-flowers-ha-long', '[20.95277, 107.04524]'::jsonb, '[20.945249, 107.035885]'::jsonb),
  ('may-spa-tu-son', '[21.122832, 105.970317]'::jsonb, '[21.119623, 105.964109]'::jsonb),
  ('mee-skin-beauty-quy-nhon', '[13.754881, 109.211444]'::jsonb, '[13.766964, 109.220191]'::jsonb),
  ('mint-spa-phu-quoc', '[10.131205, 103.984119]'::jsonb, '[10.127744, 103.982619]'::jsonb),
  ('newlife-skinlab-yen-phong', '[21.20969, 105.98936]'::jsonb, '[21.192056, 106.015564]'::jsonb),
  ('ohara-spa-nail-phu-quoc', '[10.214482, 103.95895]'::jsonb, '[10.203373, 103.964534]'::jsonb),
  ('on-spa-ho-chi-minh', '[10.76898, 106.697417]'::jsonb, '[10.807697, 106.646688]'::jsonb),
  ('phaya-thai-spa-thao-dien-ho-chi-minh', '[10.804471, 106.745152]'::jsonb, '[10.806431, 106.730992]'::jsonb),
  ('queen-spa-nha-trang', '[12.239014, 109.193436]'::jsonb, '[12.238222, 109.196084]'::jsonb),
  ('rose-spa-dakao-quan-1', '[10.790437, 106.699687]'::jsonb, '[10.792633, 106.694775]'::jsonb),
  ('sanh-homestay-herbal-bath-sapa', '[22.401149, 103.83655]'::jsonb, '[22.391896, 103.846091]'::jsonb),
  ('sen-hoang-gia-spa', '[21.173122, 106.05745]'::jsonb, '[21.176032, 106.064657]'::jsonb),
  ('sinh-y-spa-ho-chi-minh', '[10.74754, 106.71616]'::jsonb, '[10.721694, 106.727272]'::jsonb),
  ('sorella-beauty-spa', '[21.171772, 106.062447]'::jsonb, '[21.019691, 105.851786]'::jsonb),
  ('spa-tuong-vy-ho-chi-minh', '[10.713753, 106.735302]'::jsonb, '[10.71992, 106.732164]'::jsonb),
  ('sunset-town-massage-nail-phu-quoc', '[10.034923, 104.003546]'::jsonb, '[10.027639, 104.008483]'::jsonb),
  ('the-day-kspa-ho-chi-minh', '[10.839396, 106.841863]'::jsonb, '[10.847148, 106.843185]'::jsonb),
  ('thu-ngan-spa-center-hue', '[16.471981, 107.595102]'::jsonb, '[16.460894, 107.591535]'::jsonb),
  ('thuy-moc-spa-dalat', '[11.94001, 108.42868]'::jsonb, '[11.949138, 108.439076]'::jsonb),
  ('tiki-beauty-spa', '[16.069048, 108.234783]'::jsonb, '[16.051635, 108.243481]'::jsonb),
  ('tranquility-spa-phu-quoc', '[10.194605, 103.966671]'::jsonb, '[10.191796, 103.966698]'::jsonb),
  ('ut-oi-spa-quan-4-ho-chi-minh', '[10.756196, 106.70336]'::jsonb, '[10.753484, 106.71505]'::jsonb),
  ('vedana-wellness-spa-hue', '[16.42506, 107.579516]'::jsonb, '[16.288758, 107.860237]'::jsonb),
  ('vincharm-spa-ha-long', '[20.94215, 107.02545]'::jsonb, '[20.947545, 107.024662]'::jsonb),
  ('yojung-spa-da-nang', '[16.07130881, 108.23181262]'::jsonb, '[16.071762, 108.234678]'::jsonb)
  ) as v(id, old_geo, new_geo)
 where s.id = v.id and s.data->'geo' = v.old_geo;

-- B. 장소 ID 만 바꿈
update public.shops s
   set data = jsonb_set(s.data, '{gplace}', to_jsonb(v.new_pid::text))
  from (values
  ('hoang-gia-spa-dalat', 'ChIJn0eL4VzZdDERaJ7xaQbUYXg', 'ChIJc77GqZUTcTERWyk6nRD740I'),
  ('la-belle-vie-spa-da-nang', 'ChIJJ8OibsCrNTERHFrXRQlZ9UI', 'ChIJzfjlSpkXQjERRyqoS08clMs'),
  ('nail-mi-spa-nguyen-hue-sapa', 'ChIJmVWrewAXQjERDx3FfoeBwdo', 'ChIJGYtTQBBBzTYRW8Dz9OlRCvg'),
  ('nana-spa-2-phu-quoc', 'ChIJl3LEMwAvdTERxLaHGaTW1KU', 'ChIJ9TmYjeaNpzERoPClzLoengs'),
  ('spa-like-phu-quoc', 'ChIJmXehFX-sNTERiWh4XlrMoCk', 'ChIJj9OT8J2XpzERrgxfiL7jNa8'),
  ('sun-spa-phu-quoc', 'ChIJiyS0NtRQRzERYFVKzvjmTF4', 'ChIJdVflT-gfCDERsz2xRfNwsag')
  ) as v(id, old_pid, new_pid)
 where s.id = v.id and s.data->>'gplace' = v.old_pid;

-- 되돌리기 (필요할 때만 주석을 풀고 실행)
-- update public.shops s set data = jsonb_set(jsonb_set(s.data, '{geo}', b.value->s.id->'geo'), '{gplace}', b.value->s.id->'gplace') from public.settings b where b.key = 'backup_u161' and b.value ? s.id;
