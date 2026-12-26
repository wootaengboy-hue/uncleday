// universe139 시험 — 가짜 표(PGlite)에 올려 요청 만들기 · 열쇠 · 금액 입력 · 이상 신호 · 정산서 걸러내기 확인 (테스트 데이터 · 가짜 값만)
import { createRequire } from "module"; import fs from "fs";
const require = createRequire(process.env.PW_DIR + "/"); const { PGlite } = require("@electric-sql/pglite");
const db = new PGlite(); let fail = 0; const R = (n, ok, x = "") => { console.log(ok ? "OK  " : "FAIL", n, x); if (!ok) fail++; };
await db.exec(`create role authenticated; create role anon; create role service_role;
create table posts(id serial primary key, url text, body jsonb);
create schema net; create function net.http_post(url text, body jsonb default null, headers jsonb default null) returns bigint language sql as $$ insert into posts(url, body) values (url, body) returning id::bigint $$;
create table alerts(id serial primary key, msg text);
create table settings(key text primary key, value jsonb);
create table shops(id text primary key, data jsonb);
create table customers(id uuid primary key default gen_random_uuid(), is_test boolean default false);
create table bookings(id uuid primary key default gen_random_uuid(), code text, shop_id text, shop_name text, status text, paid_amount bigint, list_price bigint, customer_id uuid, customer_name text,
  contact text, note text, visit_date date, visit_time text, people int default 1, menu_name text, menu_min int, items jsonb, settlement_id uuid, commission_rate numeric default 20, commission bigint generated always as (round(coalesce(paid_amount,0) * commission_rate / 100)) stored);
create table booking_events(id bigserial primary key, booking_id uuid not null references bookings(id) on delete cascade, at timestamptz default now(), actor text not null default 'system', action text not null, detail jsonb not null default '{}');
create table settlements(id uuid primary key default gen_random_uuid(), shop_id text, shop_name text, month text, booking_count int, total_paid bigint, total_commission bigint, memo text, created_by text);
create table shop_zalo(id serial primary key, shop_id text, notify_on boolean default true, active boolean default true, chat_id text, bot_slot int default 1, fail_count int default 0, last_error_at timestamptz);
create table zalo_notify_logs(id bigserial primary key, booking_id uuid, shop_id text, bot_slot int, event_type text, dedupe_key text, ok boolean default false, error_msg text, created_at timestamptz default now());
create table contract_fails(ip text primary key, n int, first_at timestamptz, locked_until timestamptz);
create function is_admin() returns boolean language sql stable as $$ select coalesce((select (value->>'on')::boolean from settings where key='t_admin'), false) $$;
create function actor_name() returns text language sql as $$ select '관리자(시험)' $$;
create function zalo_alert(msg text) returns void language sql as $$ insert into alerts(msg) values (msg) $$;
create function zalo_enabled() returns boolean language sql stable as $$ select coalesce((select (value->>'enabled')::boolean from settings where key='zalo_cfg'), false) $$;
create function contract_hdr() returns jsonb language plpgsql stable as $$ declare s text; begin s := nullif(current_setting('request.headers', true), ''); return coalesce(s::jsonb, '{}'::jsonb); exception when others then return '{}'::jsonb; end $$;
create function contract_ip(h jsonb) returns text language sql immutable as $$ select coalesce(nullif(btrim(h->>'cf-connecting-ip'), ''), 'unknown') $$;
create function contract_sha(t text) returns text language sql immutable as $$ select encode(sha256(convert_to(coalesce(t,''),'utf8')),'hex') $$;
create function contract_fail(p_ip text) returns void language plpgsql as $$ begin if p_ip='unknown' then return; end if;
  insert into contract_fails(ip,n,first_at) values (p_ip,1,now()) on conflict (ip) do update set n = contract_fails.n+1, locked_until = case when contract_fails.n+1 >= 8 then now()+interval '15 minutes' else contract_fails.locked_until end; end $$;
create function contract_locked(p_ip text) returns boolean language sql stable as $$ select p_ip is distinct from 'unknown' and exists (select 1 from contract_fails where ip=p_ip and locked_until>now()) $$;
create function booking_is_test(bid uuid) returns boolean language sql stable as $$ select coalesce((select action='test_on' from booking_events where booking_id=bid and action in ('test_on','test_off') order by id desc limit 1), false) $$;
-- 실제 예약처럼 상태가 바뀌면 이벤트가 쌓이게 (app.actor 사용)
create function t_bk_ev() returns trigger language plpgsql as $$ begin
  if new.status is distinct from old.status then insert into booking_events(booking_id, actor, action, detail) values (new.id, coalesce(nullif(current_setting('app.actor', true), ''), 'system'), 'status', jsonb_build_object('status', jsonb_build_array(old.status, new.status))); end if; return new; end $$;
create trigger t_bk_ev after update on bookings for each row execute function t_bk_ev();
insert into shops values ('massage-a', '{"cat":"massage","name":{"ko":"마사지A"},"menu":[{"name":{"ko":"발 마사지"}}]}'), ('skin-b', '{"cat":"skin","name":{"ko":"피부B"}}');`);
const sql = fs.readFileSync("supabase/universe139.sql", "utf8").replace(/^notify pgrst.*$/m, "");
try { await db.exec(sql); R("실행 1", true); await db.exec(sql); R("두 번째 실행도 같음", true); } catch (e) { R("실행", false, e.message); process.exit(1); }
const q = async (s, p) => (await db.query(s, p)).rows;
const mk = async (shop, price, extra = {}) => (await q(`insert into bookings(code, shop_id, status, list_price, customer_name, contact, note, visit_date, visit_time, people, menu_name)
  values ($1,$2,'confirmed',$3,'김민수','010-0000-0000','내 메모','2026-12-20','15:00',2,'발 마사지') returning id`, ["UD-" + Math.random().toString(36).slice(2, 8), shop, price]))[0].id;
const ev = (id, action, actor = "system", detail = {}) => db.query(`insert into booking_events(booking_id, actor, action, detail) values ($1,$2,$3,$4)`, [id, actor, action, JSON.stringify(detail)]);
const visit = async (id, amt = null, actor = "관리자") => { await db.exec(`select set_config('app.actor', '${actor}', false)`); await db.query(`update bookings set status='visited', paid_amount=$2 where id=$1`, [id, amt]); await db.exec(`select set_config('app.actor','',false)`); };
const req = async id => (await q(`select * from booking_settle_req where booking_id=$1`, [id]))[0];
const asAnon = async f => { await db.exec(`select set_config('request.headers','{"cf-connecting-ip":"9.9.9.9"}',false)`); const r = await f(); return r; };
const mint = async id => (await q(`select settle_mint_token($1) t`, [id]))[0].t;
const view = async k => (await q(`select settle_view($1) v`, [k]))[0].v;
const submit = async (k, a, r = null, n = null) => (await q(`select settle_submit($1,$2,$3,$4) v`, [k, a, r, n]))[0].v;

// 1) 관리자 방문 완료 → 요청 1건 · 고정 가격 분야 → menu · Zalo 꺼짐 → no_zalo
let b1 = await mk("massage-a", 300000); await visit(b1);
let r1 = await req(b1);
R("방문 완료 → 요청 생성", r1 && r1.state === "requested" && r1.source === "admin" && Number(r1.expected_amount) === 300000 && r1.expected_src === "menu", JSON.stringify(r1 && [r1.state, r1.expected_amount, r1.expected_src]));
R("Zalo 연결 없음 → 직접 안내 필요 + 슬랙 줄", r1.notify_state === "no_zalo" && (await q(`select 1 from alerts where msg like '%Zalo 가 연결돼 있지 않아요%'`)).length === 1);
// 2) 손님 '다녀왔어요' 가 늦게 와도 요청 하나 · 다시 알리지 않음
await ev(b1, "customer_visited", "손님");
R("두 번째 신호 → 요청 그대로 1건", (await q(`select count(*)::int c from booking_settle_req where booking_id=$1`, [b1]))[0].c === 1 && (await q(`select count(*)::int c from alerts`))[0].c === 1);
// 3) 열쇠
const m = (await q(`select settle_mint_token($1) j`, [b1]))[0].j; const tk = m.token;
R("열쇠 64자 · 기대 금액 함께", /^[0-9a-f]{64}$/.test(tk) && Number(m.expected) === 300000);
r1 = await req(b1);
R("원문 저장 안 함(해시만)", r1.token_hash !== tk && r1.token_hash.length === 64 && !JSON.stringify(await q(`select * from booking_settle_req`)).includes(tk));
// 4) 업체 화면 값
const v = await view(tk);
R("열기 ok · 손님 연락처 · 메모 없음", v.ok === true && !("contact" in v) && !("note" in v) && !JSON.stringify(v).includes("010-") && !JSON.stringify(v).includes("내 메모") && v.guest === "김**", JSON.stringify(Object.keys(v)));
R("틀린 열쇠 → ok false", (await view("a".repeat(64))).ok === false && (await view("zz")).ok === false);
// 5) 금액 입력
let s = await submit(tk, 250000);
R("가격표보다 낮은데 이유 없음 → reason 오류", s.ok === false && s.err === "reason");
R("음수 · 너무 큼 거부", (await submit(tk, -1)).err === "amount" && (await submit(tk, 600000000)).err === "amount");
s = await submit(tk, 300000);
r1 = await req(b1);
R("맞아요 → agreed · 이상 없음", s.ok && r1.state === "agreed" && r1.flags.length === 0);
s = await submit(tk, 250000, "discount", "할인");
r1 = await req(b1);
R("고정 가격보다 낮게 + 이유 → amended · lower_fixed", s.ok && r1.state === "amended" && r1.flags.includes("lower_fixed") && !r1.flags.includes("far") && r1.shop_reason === "discount");
s = await submit(tk, 100000, "other");
r1 = await req(b1);
R("차이가 30% 넘으면 far", r1.flags.includes("far") && r1.flags.includes("lower_fixed"));
R("관리자 슬랙 줄(이상 신호)", (await q(`select 1 from alerts where msg like '%정산 금액 확인 필요%'`)).length >= 2);
// 6) 확정 전에는 정산서에 안 들어가요
await db.exec(`update settings set value='{"on":true}' where key='t_admin'`).catch(() => {}); await db.exec(`insert into settings(key,value) values ('t_admin','{"on":true}') on conflict (key) do update set value=excluded.value`);
let err = ""; try { await q(`select create_settlement('massage-a','2026-12')`); } catch (e) { err = e.message; }
R("확정 전 → 정산할 예약 없음", /정산할 방문 완료 예약이 없어요/.test(err), err);
const bOld = await mk("massage-a", 100000); await db.query(`update bookings set status='visited', paid_amount=100000 where id=$1`, [bOld]);   // 이벤트 없이(예전 예약) 직접
await db.exec(`delete from booking_events where booking_id='${bOld}'; delete from booking_settle_req where booking_id='${bOld}'`);
const sid = (await q(`select create_settlement('massage-a','2026-12') s`))[0].s;
R("요청 없는 예전 예약은 그대로 정산", (await q(`select count(*)::int c from bookings where settlement_id=$1`, [sid]))[0].c === 1 && (await q(`select settlement_id from bookings where id=$1`, [b1]))[0].settlement_id === null);
// 7) 관리자 확정
await db.exec(`update settings set value='{"on":false}' where key='t_admin'`);
err = ""; try { await q(`select settle_confirm($1, 250000)`, [r1.id]); } catch (e) { err = e.message; }
R("관리자가 아니면 확정 못 함", /관리자만/.test(err));
await db.exec(`update settings set value='{"on":true}' where key='t_admin'`);
await q(`select settle_confirm($1, 250000, '업체와 통화로 확인')`, [r1.id]);
r1 = await req(b1); const bk1 = (await q(`select status, paid_amount from bookings where id=$1`, [b1]))[0];
R("확정 → 결제 금액 반영 · 방문 완료", r1.state === "confirmed" && Number(r1.final_amount) === 250000 && Number(bk1.paid_amount) === 250000 && bk1.status === "visited");
R("확정 뒤 요청이 다시 안 생기고 상태 그대로", (await q(`select count(*)::int c from booking_settle_req where booking_id=$1`, [b1]))[0].c === 1);
s = await submit(tk, 1); R("확정 뒤 업체는 못 고침 (closed)", s.ok === false && s.err === "closed");
const sid2 = (await q(`select create_settlement('massage-a','2026-12') s`))[0].s;
R("확정되면 정산서에 들어감", (await q(`select settlement_id from bookings where id=$1`, [b1]))[0].settlement_id === sid2);
// 8) 이력
const h = await q(`select action from booking_settle_hist where req_id=$1 order by id`, [r1.id]);
R("이력: 생성 · 금액 · 확정", h.some(x => x.action === "created") && h.filter(x => x.action === "shop_amount").length >= 3 && h.some(x => x.action === "confirmed"), h.map(x => x.action).join());
// 9) 업체가 partner.html 로 직접 입력: 이상 없으면 자동 확정 · 이상하면 확인 대기
const b2 = await mk("massage-a", 200000); await visit(b2, 200000, "업체");
let r2 = await req(b2);
R("업체 직접 입력(가격표 그대로) → 자동 확정 · 알림 없음", r2.state === "confirmed" && r2.source === "shop" && Number(r2.final_amount) === 200000 && r2.notify_state === "manual", JSON.stringify([r2.state, r2.source]));
const b3 = await mk("massage-a", 200000); await visit(b3, 120000, "업체");
let r3 = await req(b3);
R("업체 직접 입력(낮음) → 확인 대기 · 정산서 제외", r3.state === "amended" && r3.flags.includes("far") && (() => true)());
err = ""; try { await q(`update bookings set status='settled' where id=$1`, [b3]); } catch (e) { err = e.message; }
R("확인 안 끝난 예약은 건별 정산(settled)으로도 못 넘어감", /업체 금액 확인이 끝나지 않은/.test(err), err);
err = ""; try { await q(`update bookings set settlement_id=gen_random_uuid() where id=$1`, [b3]); } catch (e) { err = e.message; }
R("정산서 연결도 막힘", /업체 금액 확인이 끝나지 않은/.test(err));
const b3x = (await q(`select count(*)::int c from bookings k where id=$1 and not exists (select 1 from booking_settle_req q where q.booking_id=k.id and q.state<>'confirmed')`, [b3]))[0].c;
R("그 건은 정산 대상에서 빠짐", b3x === 0);
const b3z = await mk("massage-a", 200000); await visit(b3z, 0, "업체");
R("0원 입력 → zero 표시", (await req(b3z)).flags.includes("zero"));
// 10) 방문 안 했어요 · 의견 충돌
const b4 = await mk("massage-a", 150000); await ev(b4, "customer_visited", "손님");
let r4 = await req(b4); R("손님 신호만으로도 요청 생성(source customer)", r4 && r4.source === "customer" && r4.state === "requested");
const k4 = (await q(`select settle_mint_token($1) j`, [b4]))[0].j.token;
let nv = (await q(`select settle_no_visit($1,'안 왔어요') v`, [k4]))[0].v; r4 = await req(b4);
R("손님은 갔다고 했는데 업체는 아니라고 → disputed", nv.ok && r4.state === "disputed" && r4.flags.includes("cust_visited") && r4.shop_amount === null);
const b5 = await mk("massage-a", 150000); await visit(b5); const k5 = (await q(`select settle_mint_token($1) j`, [b5]))[0].j.token;
nv = (await q(`select settle_no_visit($1) v`, [k5]))[0].v; R("업체가 방문 안 했어요 → no_visit (정산 요청 안 만듦)", (await req(b5)).state === "no_visit" && nv.ok);
await submit(k5, 150000); R("마음이 바뀌면 다시 금액 입력 가능", (await req(b5)).state === "agreed");
// 손님이 '가지 못했어요' + 업체가 금액을 이미 입력 → disputed
await ev(b5, "customer_not_visited", "손님"); R("업체가 금액을 낸 뒤 손님이 못 갔다 → disputed", (await req(b5)).state === "disputed");
// 11) 스킨 업체: 가격표는 참고
const b6 = await mk("skin-b", 500000); await visit(b6); let r6 = await req(b6);
R("피부관리 → 참고 가격(ref)", r6.expected_src === "ref" && Number(r6.expected_amount) === 500000);
const k6 = (await q(`select settle_mint_token($1) j`, [b6]))[0].j.token; await submit(k6, 450000, "discount");
r6 = await req(b6); R("참고 가격보다 낮아도 lower_fixed 는 없음(차이 10%)", r6.flags.length === 0 && r6.state === "amended");
// 관리자가 금액을 넣고 방문 완료 → 기대 금액 admin
const b7 = await mk("skin-b", 500000); await visit(b7, 420000); const r7 = await req(b7);
R("관리자가 업체와 확인한 금액 → expected admin", Number(r7.expected_amount) === 420000 && r7.expected_src === "admin");
// 12) 테스트 · 업체 없음
const bt = await mk("massage-a", 100000); await ev(bt, "test_on", "관리자"); await visit(bt);
R("🧪 테스트 예약은 요청 안 만듦", !(await req(bt)));
const bn = (await q(`insert into bookings(code, status) values ('UD-NOSHOP','confirmed') returning id`))[0].id; await visit(bn);
R("업체 없는 예약은 요청 안 만듦", !(await req(bn)));
// 13) Zalo 켜면 zalo-notify 호출
await db.exec(`insert into settings(key,value) values ('zalo_cfg','{"enabled":true}'),('zalo_fn','{"url":"https://example.invalid/fn","secret":"s"}') on conflict (key) do update set value=excluded.value; insert into shop_zalo(shop_id, chat_id) values ('massage-a','c1')`);
const b8 = await mk("massage-a", 90000); await visit(b8);
const posts = await q(`select body from posts`);
R("Zalo 연결 업체 → zalo-notify 호출(settle)", posts.length === 1 && posts[0].body.event_type === "settle" && posts[0].body.booking_id === b8, JSON.stringify(posts));
R("호출 본문에 연락처 · 열쇠 없음", !/token|010|contact/.test(JSON.stringify(posts[0].body)));
await q(`select settle_notify_done($1, true)`, [b8]); R("보냄 표시", (await req(b8)).notify_state === "sent");
await q(`select settle_notify_done($1, false)`, [b8]); R("실패 표시 + 슬랙", (await req(b8)).notify_state === "failed" && (await q(`select 1 from alerts where msg like '%Zalo 가 가지 않았어요%'`)).length === 1);
// 14) 관리자 링크 · 요청 없는 예약도 만들 수 있음 · 열쇠 새로 만들면 이전 링크 무효
const b9 = await mk("massage-a", 80000); await db.query(`update bookings set status='visited' where id=$1`, [b9]); await db.exec(`delete from booking_events where booking_id='${b9}'; delete from booking_settle_req where booking_id='${b9}'`);
const lk = (await q(`select settle_link($1) j`, [b9]))[0].j; const lk2 = (await q(`select settle_link($1) j`, [b9]))[0].j;
R("관리자 링크 · 이전 링크는 무효", (await view(lk.token)).ok === false && (await view(lk2.token)).ok === true && (await req(b9)).notify_state === "manual");
// 15) 잘못된 열쇠 반복 → 잠김
await asAnon(async () => 1);
for (let i = 0; i < 9; i++) await view(("b" + i).repeat(32).slice(0, 64));
R("틀린 열쇠를 반복하면 잠김(맞는 열쇠도 거부)", (await view(lk2.token)).ok === false);
// 16) void
await db.exec(`delete from contract_fails; select set_config('request.headers','{}',false)`);
const rv = await req(b9); await q(`select settle_void($1,'메모')`, [rv.id]); R("접기 → 열쇠 무효", (await req(b9)).state === "void" && (await view(lk2.token)).ok === false);
// 17) 만료
const b10 = await mk("massage-a", 70000); await visit(b10); const k10 = (await q(`select settle_mint_token($1) j`, [b10]))[0].j.token;
await db.exec(`update booking_settle_req set token_exp = now() - interval '1 day' where booking_id='${b10}'`); R("만료된 열쇠 거부", (await view(k10)).ok === false);
await db.close(); console.log(fail ? "FAILED " + fail : "ALL PASS"); await new Promise(r => setTimeout(r, 300)); process.exit(fail ? 1 : 0);
