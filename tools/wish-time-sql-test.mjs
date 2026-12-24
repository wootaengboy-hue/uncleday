// universe137 시험 — 가짜 표(PGlite)에 올려 SQL 문법 · 칸 추가 · 시간 따라가기(트리거) 확인 (테스트 데이터)
import { createRequire } from "module"; import fs from "fs";
const require = createRequire(process.env.PW_DIR + "/"); const { PGlite } = require("@electric-sql/pglite");
const db = new PGlite(); let fail = 0; const R = (n, ok, x = "") => { console.log(ok ? "OK  " : "FAIL", n, x); if (!ok) fail++; };
await db.exec(`create table settings(key text primary key, value jsonb);
create table chat_notes(thread_id uuid primary key, wish_date date, wish_people int check (wish_people between 1 and 30), wish_menu text, wish_notify boolean not null default false);
create table inquiries(id uuid primary key default gen_random_uuid(), wish_date date, wish_people int, wish_menu text, wish_notify boolean not null default false);
create table customer_logs(id serial primary key, kind text, thread_id uuid, inquiry_id uuid, wish_date date, wish_people int, wish_menu text, wish_notify boolean not null default false);
create function crm_reflect(p_status text, p_thread uuid default null, p_booking uuid default null, p_reason text default null, p_inquiry uuid default null) returns jsonb language sql as $$ select '{}'::jsonb $$;
create function wish_sync() returns trigger language plpgsql as $$ begin return new; end $$;
create table chat_threads(id uuid primary key); create table bookings(id uuid primary key); create role authenticated; create role anon;
create schema if not exists public;`);
const sql = fs.readFileSync("supabase/universe137.sql", "utf8").replace(/^notify pgrst.*$/m, "");
// crm_reflect 본문은 다른 표를 많이 써서 만들기만 확인 (plpgsql 은 만들 때 표를 안 봐요)
try { await db.exec(sql); R("실행 1", true); await db.exec(sql); R("두 번째 실행도 같음", true); } catch (e) { R("실행", false, e.message); }
const cols = await db.query(`select table_name from information_schema.columns where column_name='wish_time' order by 1`);
R("세 표에 wish_time", cols.rows.map(r => r.table_name).join() === "chat_notes,customer_logs,inquiries", JSON.stringify(cols.rows));
await db.exec(`create trigger wish_sync after insert or update or delete on chat_notes for each row execute function wish_sync();
create trigger wish_sync after insert or update on inquiries for each row execute function wish_sync();`);
const T = "11111111-1111-1111-1111-111111111111";
await db.exec(`insert into customer_logs(kind, thread_id) values ('crm', '${T}')`);
await db.exec(`insert into chat_notes(thread_id, wish_date, wish_time) values ('${T}', '2026-12-30', '14:30')`);
let r = await db.query(`select wish_date::text d, wish_time t from customer_logs`); R("채팅 상담 기록 → 반영 기록으로 시간 따라감", r.rows[0].t === "14:30" && r.rows[0].d === "2026-12-30", JSON.stringify(r.rows[0]));
await db.exec(`update chat_notes set wish_time = '16:00' where thread_id = '${T}'`);
r = await db.query(`select wish_time t from customer_logs`); R("고치면 따라감", r.rows[0].t === "16:00");
await db.exec(`update chat_notes set wish_time = null, wish_date = null where thread_id = '${T}'`);
r = await db.query(`select wish_time t from customer_logs`); R("지우면 비워짐", r.rows[0].t === null);
try { await db.exec(`update chat_notes set wish_time = '25:99' where thread_id = '${T}'`); R("잘못된 시간 거부", false); } catch { R("잘못된 시간 거부", true); }
const I = "22222222-2222-2222-2222-222222222222";
await db.exec(`insert into customer_logs(kind, inquiry_id) values ('crm', '${I}')`);
await db.exec(`insert into inquiries(id, wish_time) values ('${I}', '09:05')`);
r = await db.query(`select wish_time t from customer_logs where inquiry_id='${I}'`); R("카톡 · 전화 문의 → 반영 기록으로 시간 따라감", r.rows[0].t === "09:05");
const def = (await db.query(`select pg_get_functiondef('public.crm_reflect(text,uuid,uuid,text,uuid)'::regprocedure) d`)).rows[0].d;
R("crm_reflect 가 시간을 읽고 옮김", /w_time := q\.wish_time/.test(def) && /wish_time into w_date|wish_time into/.test(def) && /wish_time = w_time/.test(def) && /wish_time, body/.test(def));
const bk = (await db.query(`select value->>'crm_reflect' d from settings where key='backup_u137'`)).rows;
R("백업 한 줄", bk.length === 1);
await db.close(); console.log(fail ? "FAILED " + fail : "ALL PASS"); process.exit(fail ? 1 : 0);
