-- ===============================================================
-- universe169: 업체별 '마지막 예약 시간' 서버 검사 (2026-12-29)
--  · 값은 shops.data 에 들어 있어요 (DB 구조 변경 없음): lastBook = "18:30" (기본) · lastBookWd = {"5":"17:00"} (요일별 예외 · 0=일 … 6=토)
--  · 사이트 손님 예약(create_booking)만 검사: 방문 시간이 마지막 예약 시간보다 늦으면 '마지막 예약 시간(HH:MM) 이후는 예약할 수 없어요'
--  · 값이 없거나 형식이 다르면 검사하지 않아요 (예전과 같음) · 관리자 직접 입력 · 상담 반영 · 시간 변경 안내 선택은 막지 않아요 (관리자 화면이 경고만 해요)
--  · 백업: settings.backup_u169 (create_booking 예전 정의) · 두 번 실행해도 한 번만 바뀌어요 · 연락처 · 개인정보 없음
--  · 되돌리기(맨 아래 주석)
insert into public.settings (key, value)
select 'backup_u169', jsonb_build_object('create_booking', pg_get_functiondef('public.create_booking(jsonb)'::regprocedure))
on conflict (key) do nothing;
do $$
declare def text; pat text; n int; add text;
begin
  def := pg_get_functiondef('public.create_booking(jsonb)'::regprocedure);
  if position('마지막 예약 시간' in def) = 0 then
    pat := E'  if nm = '''' or ct = '''' then raise exception ''이름과 연락처를 적어 주세요''; end if;';
    n := (length(def) - length(replace(def, pat, ''))) / length(pat);
    if n <> 1 then raise exception 'create_booking 정의가 예상과 달라요 (바꾸지 않았어요)'; end if;
    add := E'\n  declare lbk text;\n  begin\n'
        || E'    lbk := coalesce(nullif(s.data -> ''lastBookWd'' ->> (extract(dow from vd)::int)::text, ''''), nullif(s.data ->> ''lastBook'', ''''));\n'
        || E'    if lbk ~ ''^\\d{1,2}:\\d{2}$'' and tm ~ ''^\\d{1,2}:\\d{2}$'' and lpad(tm, 5, ''0'') > lpad(lbk, 5, ''0'') then\n'
        || E'      raise exception ''마지막 예약 시간(%) 이후는 예약할 수 없어요'', lpad(lbk, 5, ''0'');\n'
        || E'    end if;\n  end;';
    execute replace(def, pat, pat || add);
  end if;
end $$;
-- 되돌리기: select value->>'create_booking' from settings where key = 'backup_u169';  → 나온 글을 그대로 실행
