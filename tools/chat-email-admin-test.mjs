// universe142 시험 — 가짜 표(PGlite) · 테스트 데이터 · 가짜 주소(example.test)만
import { createRequire } from "module"; import fs from "fs";
const require = createRequire(process.env.PW_DIR + "/"); const { PGlite } = require("@electric-sql/pglite");
const db = new PGlite(); let fail = 0; const R = (n, ok, x = "") => { console.log(ok ? "OK  " : "FAIL", n, x); if (!ok) fail++; };
await db.exec(`create role authenticated; create role anon; create role service_role;
create schema net; create table posts(id serial primary key, body jsonb);
create function net.http_post(url text, body jsonb default null, headers jsonb default null) returns bigint language sql as $$ insert into posts(body) values (body) returning id::bigint $$;
create table settings(key text primary key, value jsonb);
create function is_admin() returns boolean language sql stable as $$ select coalesce((select (value->>'on')::boolean from settings where key='t_admin'), false) $$;
create function is_staff() returns boolean language sql stable as $$ select coalesce((select (value->>'on')::boolean from settings where key='t_staff'), false) or is_admin() $$;
create function actor_name() returns text language sql as $$ select '관리자(시험)' $$;
create table slacks(id serial primary key, msg text);
create function slack_send(k text, m text) returns void language sql as $$ insert into slacks(msg) values (m) $$;
create table chat_threads(id uuid primary key default gen_random_uuid(), name text, lang text, guest_seen_at timestamptz, token text);
create table chat_messages(id bigserial primary key, thread_id uuid references chat_threads(id) on delete cascade, sender text, body text, tr jsonb, orig text, author text, deleted_at timestamptz, created_at timestamptz default now());
create function chat_find(t text, bt text) returns uuid language sql as $$ select id from chat_threads where token = t $$;
`);
const strip = s => s.replace(/^notify pgrst.*$/m, "");
const u119 = strip(fs.readFileSync("supabase/universe119.sql", "utf8")), u142 = strip(fs.readFileSync("supabase/universe142.sql", "utf8"));
const q = async (s, p) => (await db.query(s, p)).rows;
const adm = async on => db.query(`insert into settings(key,value) values ('t_admin', $1::jsonb) on conflict (key) do update set value = excluded.value`, [JSON.stringify({ on })]);
try { await db.exec(u119); R("universe119 먼저 실행", true); } catch (e) { R("universe119 먼저 실행", false, e.message); }
try { await db.exec(u142); R("universe142 실행", true); await db.exec(u142); R("두 번째 실행도 같음", true); } catch (e) { R("universe142 실행", false, e.message); }
await db.exec(`insert into chat_mail_cfg(id,url,secret) values (1,'https://x.test/f','s') on conflict do nothing`);
const th = async () => (await q(`insert into chat_threads(name,lang,token) values ('테스트 손님','ko', gen_random_uuid()::text) returning id`))[0].id;
const msg = async (t, mins, o = {}) => (await q(`insert into chat_messages(thread_id,sender,body,author,created_at) values ($1,'admin',$2,$3, now() - ($4 || ' minutes')::interval) returning id`, [t, o.body || "답변 테스트", o.author || "관리자", String(mins)]))[0].id;
const err = async (sql, p) => { try { await db.query(sql, p); return null; } catch (e) { return e.message; } };
const EM = "kim.test@example.test";
// 권한
await adm(false);
let e = await err(`select chat_email_admin_set($1,$2,$2,'ko',true,true)`, [await th(), EM]);
R("관리자가 아니면 등록 거절", /관리자만/.test(e || ""), e);
await adm(true);
const t1 = await th();
e = await err(`select chat_email_admin_set($1,$2,$3,'ko',true,true)`, [t1, EM, "kim.tset@example.test"]); R("두 주소가 다르면 거절", /달라요/.test(e || ""), e);
e = await err(`select chat_email_admin_set($1,$2,$2,'ko',false,true)`, [t1, EM]); R("확인 체크가 없으면 거절", /확인 체크/.test(e || ""), e);
e = await err(`select chat_email_admin_set($1,'not-an-email','not-an-email','ko',true,true)`, [t1]); R("형식이 틀리면 거절", /확인해 주세요/.test(e || ""), e);
R("거절된 때는 아무것도 안 생김", (await q(`select count(*)::int n from chat_emails`))[0].n === 0);
// 읽지 않은 답변이 있는 대화
await msg(t1, 10); await msg(t1, 1);
R("읽지 않은 답변 개수(1분 전 글 포함 2개)", (await q(`select chat_email_backlog($1) n`, [t1]))[0].n === 2);
let r = (await q(`select chat_email_admin_set($1,$2,$2,'ko',true,true) j`, [t1, EM.toUpperCase()]))[0].j;
R("등록 성공 + 읽지 않은 답변 안내", r.ok === true && r.backlog === 2);
let row = (await q(`select * from chat_emails where thread_id=$1`, [t1]))[0];
R("주소는 소문자로 · src admin · 등록자 · 확인 메모", row.email === EM && row.src === "admin" && /관리자/.test(row.added_by) && /직접 알려/.test(row.consent_note));
R("등록 직후 보낼 것: 3분 지난 답변 1개(1분 전 글은 아직)", (await q(`select (chat_mail_run(false)->>'n')::int n`))[0].n === 1);
R("슬랙에는 주소가 없음", (await q(`select msg from slacks`)).every(x => !/@/.test(x.msg)) && (await q(`select count(*)::int n from slacks`))[0].n === 1);
// 이력은 해시만
let h = await q(`select * from chat_email_hist where thread_id=$1`, [t1]);
R("이력 1줄 register · 해시만", h.length === 1 && h[0].action === "register" && h[0].src === "admin" && h[0].email_h.length === 32 && !JSON.stringify(h).includes("@") && /읽지 않은/.test(h[0].note));
// 등록 뒤 답변부터
const t2 = await th(); await msg(t2, 20);
await db.query(`select chat_email_admin_set($1,'lee.test@example.test','lee.test@example.test','en',true,false)`, [t2]);
R("읽지 않은 답변은 건너뛰기 선택 → 이 대화는 안 보냄", (await q(`select last_mail_msg_id from chat_emails where thread_id=$1`, [t2]))[0].last_mail_msg_id > 0);
R("건너뛰기 선택 뒤엔 새 답변만 보냄 (이 대화 0개)", !(await q(`select chat_mail_run(false) j`))[0].j.payload?.some(p => p.to === "lee.test@example.test"));
await msg(t2, 5);
R("건너뛰기 선택 뒤 새 답변은 보냄", (await q(`select chat_mail_run(false) j`))[0].j.payload?.some(p => p.to === "lee.test@example.test"));
// 변경 · 같은 주소 갱신
await db.query(`select chat_email_admin_set($1,'kim2.test@example.test','kim2.test@example.test','ko',true,true)`, [t1]);
h = await q(`select action from chat_email_hist where thread_id=$1 order by id`, [t1]);
R("주소 변경은 이력 change 1줄", h.map(x => x.action).join() === "register,change");
// 손님이 직접 같은 주소 언어만 갱신 → 등록 방식 그대로 / 주소를 바꾸면 guest
await db.query(`update chat_emails set lang='vi' where thread_id=$1`, [t1]);
R("손님이 언어만 갱신하면 등록 방식 그대로", (await q(`select src from chat_emails where thread_id=$1`, [t1]))[0].src === "admin");
await db.query(`update chat_emails set email='kim3.test@example.test' where thread_id=$1`, [t1]);
row = (await q(`select * from chat_emails where thread_id=$1`, [t1]))[0];
R("손님이 직접 주소를 바꾸면 guest · 등록자 지움", row.src === "guest" && row.added_by === null);
// 해지 + 수신 거부
await adm(false); e = await err(`select chat_email_admin_clear($1,true)`, [t1]); R("관리자가 아니면 해지 거절", /관리자만/.test(e || ""), e);
await adm(true);
await db.query(`select chat_email_admin_clear($1,true)`, [t1]);
R("해지 + 수신 거부 기록(해시)", (await q(`select count(*)::int n from chat_emails where thread_id=$1`, [t1]))[0].n === 0 && (await q(`select count(*)::int n from chat_mail_optout where via='admin'`))[0].n === 1);
h = await q(`select action,actor,note from chat_email_hist where thread_id=$1 order by id desc limit 1`, [t1]);
R("해지 이력 clear · 행위자 · 수신 거부 메모", h[0].action === "clear" && /관리자/.test(h[0].actor) && /수신 거부/.test(h[0].note));
e = await err(`select chat_email_admin_set($1,'kim3.test@example.test','kim3.test@example.test','ko',true,true)`, [t1]);
R("수신 거부한 주소는 다시 등록 못 함", /거부한 주소/.test(e || ""), e);
R("거부 여부 확인 함수", (await q(`select chat_email_optout_check(' KIM3.test@example.test ') b`))[0].b === true);
// 해지(거부 없이)
await db.query(`select chat_email_admin_clear($1,false)`, [t2]);
R("거부 없이 해지하면 거부 기록 안 늘어남", (await q(`select count(*)::int n from chat_mail_optout`))[0].n === 1);
// 손님이 직접 다시 남기면 거부 풀림 (guest 경로)
await adm(false);
await db.query(`insert into chat_emails(thread_id,email,lang) values ($1,'kim3.test@example.test','ko')`, [t1]);
R("손님이 직접 다시 남기면 거부가 풀리고 guest", (await q(`select count(*)::int n from chat_mail_optout`))[0].n === 0 && (await q(`select src from chat_emails where thread_id=$1`, [t1]))[0].src === "guest");
await adm(true);
// 메일의 수신 거부 링크
const t3 = await th(); await db.query(`select chat_email_admin_set($1,'park.test@example.test','park.test@example.test','ko',true,true)`, [t3]);
const key = "ab".repeat(32);
await db.query(`insert into chat_mail_links(hash,thread_id,kind,expires_at) values (encode(sha256(convert_to($1,'utf8')),'hex'),$2,'unsub', now()+interval '1 day')`, [key, t3]);
R("수신 거부 링크 성공", (await q(`select chat_unsub($1) b`, [key]))[0].b === true);
R("링크로 거부하면 이메일 삭제 + 거부 기록 link", (await q(`select count(*)::int n from chat_emails where thread_id=$1`, [t3]))[0].n === 0 && (await q(`select count(*)::int n from chat_mail_optout where via='link'`))[0].n === 1);
h = await q(`select action,actor from chat_email_hist where thread_id=$1 order by id desc limit 1`, [t3]);
R("이력 unsub · 행위자 손님", h[0].action === "unsub" && h[0].actor === "손님");
R("잘못된 열쇠는 false", (await q(`select chat_unsub('zz') b`))[0].b === false);
// 보내기 규칙: 거부한 주소는 건너뜀 (행이 이미 있는 상태에서 거부가 생긴 경우)
const t4 = await th(); await msg(t4, 20);
await db.query(`select chat_email_admin_set($1,'choi.test@example.test','choi.test@example.test','ko',true,true)`, [t4]);
R("보낼 것 있음", (await q(`select (chat_mail_run(false)->>'n')::int n`))[0].n >= 1);
await db.query(`insert into chat_mail_optout(email_h,via,thread_id) values (md5('choi.test@example.test'),'link',$1)`, [t4]);
R("거부한 주소는 건너뜀", !(await q(`select chat_mail_run(false) j`))[0].j.payload?.some(p => p.to === "choi.test@example.test"));
// 규칙 유지: 읽음 · 자동 안내 · 3분
await db.query(`delete from chat_mail_optout`);
const t5 = await th(); await msg(t5, 20, { author: "자동 안내" }); await msg(t5, 2);
await db.query(`select chat_email_admin_set($1,'jung.test@example.test','jung.test@example.test','ko',true,true)`, [t5]);
R("자동 안내 · 3분 안 글만 있으면 안 보냄", !(await q(`select chat_mail_run(false) j`))[0].j.payload?.some(p => p.to === "jung.test@example.test"));
const t6 = await th(); await msg(t6, 20);
await db.query(`update chat_threads set guest_seen_at = now() - interval '10 minutes' where id=$1`, [t6]);
await db.query(`select chat_email_admin_set($1,'han.test@example.test','han.test@example.test','ko',true,true)`, [t6]);
R("이미 읽은 답변은 안 보냄 (읽음 뒤 기준)", !(await q(`select chat_mail_run(false) j`))[0].j.payload?.some(p => p.to === "han.test@example.test"));
// 관리자 화면 데이터
const d = (await q(`select chat_email_admin($1) j`, [t4]))[0]?.j; // 거부로 이메일은 남아 있음
R("chat_email_admin 이 등록 방식 · 이력을 줌", d && d.src === "admin" && Array.isArray(d.hist) && d.hist.length >= 1 && !JSON.stringify(d.hist).includes("@"));
await db.exec(`insert into settings(key,value) values ('t_staff','{"on":true}') on conflict (key) do update set value=excluded.value`); await adm(false);
const d2 = (await q(`select chat_email_admin($1) j`, [t4]))[0].j;
R("현장 영업(직원)은 이력을 못 봄", d2.hist.length === 0);
R("이력 · 거부 표는 관리자만 읽는 정책", (await q(`select count(*)::int n from pg_policies where tablename in ('chat_email_hist','chat_mail_optout')`))[0].n === 2);
R("백업 줄 수만 적힘(주소 없음)", !JSON.stringify((await q(`select value from settings where key='backup_u142'`))[0]).includes("@"));
console.log(fail ? `FAILED ${fail}` : "ALL PASS"); await new Promise(r => setTimeout(r, 80)); process.exit(fail ? 1 : 0);
