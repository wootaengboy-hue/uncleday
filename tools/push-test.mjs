// 사장님 휴대폰(Web Push) 알림 시험 · 실제 SQL(PGlite) + 모의 푸시 서버 + 서비스 워커(가짜 환경)
//   사용: PW_DIR=<pglite · playwright-core 가 있는 폴더> node tools/push-test.mjs
//   가짜 업체 · 예약만 써요 (연락처는 일부러 눈에 띄는 가짜 값을 넣고 알림 글에 새지 않는지 봐요)
import fs from "node:fs"; import path from "node:path"; import vm from "node:vm"; import { createRequire } from "node:module"; import { pathToFileURL } from "node:url";
const ROOT = path.resolve(import.meta.dirname, ".."), PW = process.env.PW_DIR;
const req = createRequire(path.join(PW, "x.js")); const { PGlite } = req("@electric-sql/pglite");
const rows = []; const R = (id, name, ok, note = "") => { rows.push(ok); console.log(`${ok ? "ok  " : "FAIL"} ${id} ${name}${note ? " · " + note : ""}`); };

// ── push-notify 함수 (Deno 가져오기 줄만 빼고 그대로) ──
const tsPath = path.join(ROOT, "supabase/functions/push-notify/index.ts");
let ts = fs.readFileSync(tsPath, "utf8").replace(/^import .*$/gm, "").replace(/if \(import\.meta\.main\) \{[\s\S]*$/, "");
const tmp = path.join(ROOT, "작업물/시험파일/push-notify-test.mts"); fs.writeFileSync(tmp, ts);
const FN = await import(pathToFileURL(tmp).href + "?" + Date.now());

const db = new PGlite();
await db.exec(`
create role anon; create role authenticated; create role service_role;
create schema net; create table net_calls (id bigserial primary key, url text, body jsonb, headers jsonb);
create function net.http_post(url text, body jsonb default '{}', headers jsonb default '{}') returns bigint language sql as $$ insert into net_calls (url, body, headers) values (url, body, headers) returning id $$;
create schema auth; create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
create table settings (key text primary key, value jsonb);
create table shops (id text primary key, data jsonb);
create table customers (id uuid primary key default gen_random_uuid(), is_test boolean default false);
create table bookings (id uuid primary key default gen_random_uuid(), shop_id text, code text, status text, shop_token text, visit_date date, visit_time text, people int,
  menu_name text, menu_min int, items jsonb, customer_id uuid, shop_name text, shop_replied_at timestamptz, customer_name text, customer_phone text, note text);
create table booking_events (id bigserial primary key, booking_id uuid, action text, detail jsonb);
create table test_bk (id uuid primary key);
create function booking_is_test(b uuid) returns boolean language sql stable as $$ select exists (select 1 from test_bk where id = b) $$;
create table shop_members (user_id uuid, shop_id text, role text, active boolean default true);
create function is_admin() returns boolean language sql stable as $$ select coalesce(current_setting('test.admin', true), '') = '1' $$;
create table zalo_notify_logs (id bigserial primary key, booking_id uuid, shop_id text, bot_slot int, event_type text, dedupe_key text unique, ok boolean default false, error_msg text, created_at timestamptz default now());
create table alerts (id bigserial primary key, msg text);
create function zalo_alert(msg text) returns void language sql as $$ insert into alerts (msg) values (msg) $$;
create function zalo_shop_open(sid text, at_ts timestamptz) returns boolean language sql as $$ select coalesce(current_setting('test.open', true), '1') = '1' $$;
`);
// owner.sql 의 owner_role · owner_check 와 같은 정의 (이 둘만 필요해서 그대로 옮김)
await db.exec(`create function public.owner_role(shop text) returns text language sql stable security definer set search_path = public as $$
  select role from shop_members where user_id = auth.uid() and shop_id = shop and active limit 1 $$;
create function public.owner_check(shop text, need_owner boolean default false) returns text language plpgsql stable security definer set search_path = public as $$
declare r text := owner_role(shop);
begin
  if auth.uid() is null then raise exception 'Please log in'; end if;
  if r is null and not is_admin() then raise exception 'No access to this shop'; end if;
  if need_owner and r = 'staff' and not is_admin() then raise exception 'Only the owner can change this'; end if;
  return coalesce(r, 'admin');
end $$;`);
await db.exec(fs.readFileSync(path.join(ROOT, "supabase/universe134.sql"), "utf8"));
R("s0", "universe134 가 두 번 실행돼도 같아요", await db.exec(fs.readFileSync(path.join(ROOT, "supabase/universe134.sql"), "utf8")).then(() => true, e => (console.log(e.message), false)));

const UA = "00000000-0000-0000-0000-00000000000a", UB = "00000000-0000-0000-0000-00000000000b";
await db.exec(`insert into shops values ('s1', '{"name":{"ko":"가짜 스파"},"menu":[{"name":{"ko":"발 마사지","vi":"Massage chân","en":"Foot massage"}}]}'), ('s2', '{"name":{"ko":"다른 스파"}}');
  insert into shop_members values ('${UA}', 's1', 'owner', true), ('${UB}', 's2', 'owner', true);`);
const as = async (uid, role, fn) => { await db.exec(`set test.uid = '${uid || ""}'; set test.admin = '${role === "admin" ? 1 : ""}'; set role ${role === "admin" ? "authenticated" : role || "authenticated"}`); try { return await fn(); } finally { await db.exec("reset role"); } };
const q = async (sql, p) => (await db.query(sql, p)).rows;
const sub = (n, shop = "s1") => [shop, `https://push.example/send/${n}`, "BPUB" + n, "AUTH" + n, "UA", "vi"];
const subscribe = (uid, a) => as(uid, "authenticated", () => db.query("select owner_push_subscribe($1,$2,$3,$4,$5,$6)", a)).then(() => true, e => e.message);

// 1. 구독 저장 · 권한
R("t1", "로그인한 사장님이 자기 업체 기기를 저장해요", (await subscribe(UA, sub(1))) === true);
R("t2", "로그인이 없으면 거절돼요", /log in/i.test(await subscribe(null, sub(2))));
R("t3", "다른 업체 사장님은 이 업체에 저장할 수 없어요", /No access/i.test(await subscribe(UB, sub(3))));
R("t4", "주소 · 키가 이상하면 거절돼요", /bad subscription/.test(await subscribe(UA, ["s1", "http://x", "a", "b", "u", "vi"])));
R("t5", "표를 직접 쓸 수 없어요 (insert · select · update)", await as(UA, "authenticated", async () => {
  const r = []; for (const s of ["insert into owner_push_subscriptions (shop_id, endpoint, p256dh, auth) values ('s1','https://x/1','a','b')", "update owner_push_subscriptions set shop_id='s2'", "delete from owner_push_subscriptions"]) { r.push(await db.query(s).then(() => "ok", e => e.message)); }
  return r.every(x => /permission denied/.test(x)); }));
R("t6", "사장님은 표를 읽을 수 없어요 (다른 업체 구독 포함)", await as(UA, "authenticated", async () => { const x = await db.query("select count(*)::int n from owner_push_subscriptions").then(r => r.rows[0].n, e => -1); return x === 0 || x === -1; }));
R("t7", "다른 업체 상태를 물어보면 거절돼요", await as(UA, "authenticated", () => db.query("select owner_push_status('s2', null)")).then(() => false, e => /No access/.test(e.message)));
R("t8", "관리자는 표를 읽어요", await as(null, "admin", async () => (await db.query("select count(*)::int n from owner_push_subscriptions")).rows[0].n === 1));
let lastErr = ""; for (let i = 0; i < 12; i++) { const r = await subscribe(UA, sub(100 + i)); if (r !== true) { lastErr = r; break; } }
R("t9", "기기는 업체당 10대까지예요", /too many devices/.test(lastErr));
await db.exec("delete from owner_push_subscriptions where endpoint <> 'https://push.example/send/1'");
await db.exec("delete from push_logs where event_type = 'subscribe'");
let lim = ""; for (let i = 0; i < 32; i++) { const r = await subscribe(UA, sub(1)); if (r !== true) { lim = r; break; } }
R("t10", "저장 시도는 한 시간에 30번까지예요", /too many tries/.test(lim));
await db.exec("delete from push_logs where event_type = 'subscribe'");

// 2. 예약 이벤트 → 알림 요청
await db.exec(`update settings set value = '{"enabled": true, "max_devices": 10, "fail_limit": 5}' where key = 'push_cfg';
  insert into settings values ('push_fn', '{"url":"https://fn.example/push-notify","secret":"S3CRET-TEST"}');`);
const calls = async () => (await q("select body, headers from net_calls order by id")).map(r => r.body);
const bk = async (extra = "") => (await q(`insert into bookings (shop_id, code, status, shop_token, visit_date, visit_time, people, menu_name, menu_min, customer_name, customer_phone, note ${extra ? ", customer_id" : ""})
  values ('s1', 'UD-' || floor(random()*90000+10000)::int, 'requested', 'TOKEN-' || gen_random_uuid(), '2026-12-30', '14:00', 2, '발 마사지', 60, '가짜손님', '+84 900 000 000', '요청사항 비밀' ${extra ? ", " + extra : ""}) returning id`))[0].id;
const ev = (b, action, detail) => db.query("insert into booking_events (booking_id, action, detail) values ($1, $2, $3) returning id", [b, action, JSON.stringify(detail)]).then(r => r.rows[0].id);
await db.exec("delete from net_calls");
const b1 = await bk();
R("e0", "업체 스위치가 꺼져 있으면 요청이 안 가요", (await ev(b1, "created", { status: "requested" }), (await calls()).length === 0));
await db.exec("insert into push_shops values ('s1', true) on conflict (shop_id) do update set notify_on = true");
const e1 = await ev(b1, "created", { status: "requested" });
let c = await calls(); R("e1", "새 예약 → 알림 요청 1건 (new)", c.length === 1 && c[0].event_type === "new" && c[0].event_id == e1);
R("e1b", "요청에 비밀값 헤더가 있어요", (await q("select headers from net_calls limit 1"))[0].headers["x-push-notify-secret"] === "S3CRET-TEST");

// 모의 푸시 서버 + 함수 handle
const sent = []; let nextStatus = 201;
const deps = (status) => ({
  rpc: async (fn, a) => { try { const r = await db.query(`select ${fn}(${Object.keys(a).map((k, i) => `${k} => $${i + 1}`).join(", ")}) as v`, Object.values(a).map(v => v === undefined ? null : v)); return { data: r.rows[0].v, error: null }; } catch (e) { return { data: null, error: e }; } },
  send: async (s, p) => { sent.push({ s, p }); const st = typeof status === "function" ? status() : nextStatus; return st < 300 ? { ok: true, status: st } : { ok: false, status: st, err: "http " + st }; },
  secret: "S3CRET-TEST",
});
const post = (body, secret = "S3CRET-TEST") => new Request("https://fn.example", { method: "POST", headers: { "x-push-notify-secret": secret }, body: JSON.stringify(body) });
const run = async (type, booking, event, extra = {}) => (await FN.handle(post({ event_type: type, booking_id: booking, event_id: event, ...extra }), deps())).json();
R("h0", "비밀값이 틀리면 401", (await FN.handle(post({ event_type: "new" }, "wrong"), deps())).status === 401);
let r = await run("new", b1, e1);
R("h1", "새 예약 알림이 모의 서버로 가요", r.sent === 1 && sent.length === 1 && sent[0].s.endpoint === "https://push.example/send/1", JSON.stringify(r));
const P = sent[0].p, ALL = JSON.stringify(P);
R("h2", "알림 글에 업체 이름 · 날짜 · 시간 · 인원 · 메뉴가 있어요", /가짜 스파/.test(P.body) && /30\/12\/2026/.test(P.body) && /14:00/.test(P.body) && /2/.test(P.body) && /Massage chân/.test(P.body), P.body.replace(/\n/g, " / "));
R("h3", "알림 글에 손님 이름 · 연락처 · 요청사항이 없어요", !/가짜손님|900 000|요청사항|비밀/.test(ALL));
R("h4", "tag 는 예약번호와 종류예요", /^UD-\d+:new$/.test(P.tag));
R("h5", "같은 이벤트를 다시 처리해도 두 번 안 가요", (await run("new", b1, e1)).skip === "no_recipient" && sent.length === 1);
// 확정 · 시간 변경 · 취소
const e2 = await ev(b1, "status", { status: ["requested", "confirmed"] });
c = await calls(); R("e2", "확정 → 요청 (confirmed)", c.some(x => x.event_type === "confirmed" && x.event_id == e2));
await run("confirmed", b1, e2); R("e2b", "확정 알림 글", /Lịch đã xác nhận/.test(sent.at(-1).p.title));
await db.exec(`update bookings set visit_time = '16:00', status = 'confirmed' where id = '${b1}'`);
const e3 = await ev(b1, "edit", { visit_time: ["14:00", "16:00"] });
c = await calls(); R("e3", "시간 변경 → 요청 (time)", c.some(x => x.event_type === "time" && x.event_id == e3));
await run("time", b1, e3); R("e3b", "변경 알림 글에 새 시간", /16:00/.test(sent.at(-1).p.body) && /Lịch đã thay đổi/.test(sent.at(-1).p.title));
await db.exec(`update bookings set status = 'cancelled' where id = '${b1}'`);
const e4 = await ev(b1, "status", { status: ["confirmed", "cancelled"] });
c = await calls(); R("e4", "취소 → 요청 (cancelled)", c.some(x => x.event_type === "cancelled" && x.event_id == e4));
await run("cancelled", b1, e4); R("e4b", "취소 알림 글에 메뉴 줄이 없어요", !/Massage/.test(sent.at(-1).p.body));
// 알린 적 없는 예약의 취소 · 편집은 안 가요
const b2 = await bk(); await db.exec("delete from net_calls");
await ev(b2, "status", { status: ["requested", "cancelled"] }); await ev(b2, "edit", { people: [2, 3] });
R("e5", "알린 적 없는 예약의 취소 · 변경은 요청이 안 가요", (await calls()).length === 0);
// 시험 예약 · 시험 손님 · 스위치
const b3 = await bk(); await db.exec(`insert into test_bk values ('${b3}')`); await db.exec("delete from net_calls");
const e6 = await ev(b3, "created", { status: "requested" });
R("e6", "🧪 시험 예약은 함수에서 건너뛰어요 (skip:test_booking)", (await run("new", b3, e6)).skip === "test_booking" && (await q("select 1 from push_logs where error_msg = 'skip:test_booking'")).length === 1);
const cu = (await q("insert into customers (is_test) values (true) returning id"))[0].id; const b4 = await bk(`'${cu}'`);
R("e7", "🧪 시험 손님 예약도 건너뛰어요", (await run("new", b4, await ev(b4, "created", { status: "requested" }))).skip === "test_customer");
await db.exec("update push_shops set notify_on = false where shop_id = 's1'"); await db.exec("delete from net_calls");
const b5 = await bk(); const e8 = await ev(b5, "created", { status: "requested" });
R("e8", "업체 스위치를 끄면 요청이 안 가고 함수도 건너뛰어요", (await calls()).length === 0 && (await run("new", b5, e8)).skip === "shop_off");
await db.exec("update push_shops set notify_on = true where shop_id = 's1'; update settings set value = jsonb_set(value, '{enabled}', 'false') where key = 'push_cfg'"); await db.exec("delete from net_calls");
const b6 = await bk(); await ev(b6, "created", { status: "requested" });
R("e9", "전체 스위치를 끄면 요청이 안 가요", (await calls()).length === 0 && (await run("new", b6, 1)).skip === "disabled");
await db.exec("update settings set value = jsonb_set(value, '{enabled}', 'true') where key = 'push_cfg'");

// 3. 410 · 실패 횟수
nextStatus = 410; const b7 = await bk(); const e10 = await ev(b7, "created", { status: "requested" }); r = await run("new", b7, e10);
R("g1", "410 이면 구독이 지워져요", r.failed === 1 && (await q("select 1 from owner_push_subscriptions")).length === 0, JSON.stringify(r));
R("g2", "발송 기록에 상태 번호가 남고 글 · 주소 · 키는 없어요", (await q("select status, error_msg from push_logs where status = 410")).length === 1
  && !(await q("select * from push_logs")).some(l => /push\.example|BPUB|AUTH1|TOKEN-|Massage/.test(JSON.stringify(l))));
await subscribe(UA, sub(1)); nextStatus = 404; await run("test", null, null, { shop_id: "s1" });
R("g3", "404 도 지워져요", (await q("select 1 from owner_push_subscriptions")).length === 0);
await subscribe(UA, sub(1)); nextStatus = 500; let left = 0;
for (let i = 0; i < 5; i++) { await run("test", null, null, { shop_id: "s1" }); left = (await q("select 1 from owner_push_subscriptions")).length; if (i < 4 && left !== 1) break; }
R("g4", "500 은 4번까지 두고 5번째 연속 실패에 지워져요", left === 0);
await subscribe(UA, sub(1)); nextStatus = 500; await run("test", null, null, { shop_id: "s1" }); nextStatus = 201; await run("test", null, null, { shop_id: "s1" });
R("g5", "성공하면 실패 횟수가 0 · 마지막 성공 시각이 찍혀요", (await q("select fail_count, last_ok_at from owner_push_subscriptions"))[0].fail_count === 0 && (await q("select last_ok_at from owner_push_subscriptions"))[0].last_ok_at !== null);
R("g6", "테스트 알림은 업체 스위치와 상관없이 가요", (await (async () => { await db.exec("update push_shops set notify_on = false"); const n = sent.length; await run("test", null, null, { shop_id: "s1" }); await db.exec("update push_shops set notify_on = true"); return sent.length === n + 1; })()));

// 4. 15분 · 30분
nextStatus = 201; await db.exec("delete from net_calls; delete from alerts; delete from zalo_notify_logs");
const b8 = await bk(); const e11 = await ev(b8, "created", { status: "requested" }); await run("new", b8, e11);
await db.exec(`update push_logs set created_at = now() - interval '20 minutes' where booking_id = '${b8}' and event_type = 'new'`); await db.exec("delete from net_calls");
let tk = (await q("select push_unanswered_tick() v"))[0].v;
R("m1", "15분 미응답이면 다시 알림 요청 1건", tk.r15 === 1 && (await calls()).length === 1 && (await calls())[0].event_type === "remind15", JSON.stringify(tk));
await run("remind15", b8, null); R("m1b", "다시 알림 글 (Nhắc)", /Nhắc/.test(sent.at(-1).p.title));
tk = (await q("select push_unanswered_tick() v"))[0].v; R("m2", "5분 뒤 점검에서는 또 안 보내요", tk.r15 === 0 && (await calls()).length === 1);
await db.exec(`update push_logs set created_at = now() - interval '35 minutes' where booking_id = '${b8}' and event_type = 'new'`);
tk = (await q("select push_unanswered_tick() v"))[0].v; R("m3", "30분 미응답이면 슬랙 경고 1번", tk.r30 === 1 && (await q("select 1 from alerts")).length === 1);
tk = (await q("select push_unanswered_tick() v"))[0].v; R("m4", "슬랙 경고는 두 번 안 가요", tk.r30 === 0 && (await q("select 1 from alerts")).length === 1);
// Zalo 가 먼저 30분 경고를 보냈으면 Web Push 는 또 보내지 않아요
await db.exec("delete from alerts"); const b9 = await bk(); await run("new", b9, await ev(b9, "created", { status: "requested" }));
await db.exec(`update push_logs set created_at = now() - interval '40 minutes' where booking_id = '${b9}'; insert into zalo_notify_logs (booking_id, shop_id, event_type, dedupe_key, error_msg) values ('${b9}','s1','slack30','slack30:${b9}','alert')`);
await q("select push_unanswered_tick()"); R("m5", "Zalo 가 이미 보낸 30분 경고는 Web Push 쪽에서 또 안 보내요", (await q("select 1 from alerts")).length === 0);
await db.exec(`update bookings set status = 'shop_ok', shop_replied_at = now() where id = '${b8}'`); await db.exec("delete from net_calls");
const b10 = await bk(); await run("new", b10, await ev(b10, "created", { status: "requested" })); await db.exec(`update push_logs set created_at = now() - interval '20 minutes' where booking_id = '${b10}'; update bookings set shop_replied_at = now() where id = '${b10}'`);
await db.exec("delete from net_calls"); await q("select push_unanswered_tick()");
R("m6", "업체가 답했으면 다시 알림이 안 가요 (그 예약만 봄)", !(await calls()).some(x => x.booking_id === b10));
await db.exec("delete from net_calls; update push_logs set created_at = now() - interval '20 minutes' where booking_id = '" + b10 + "'; update bookings set shop_replied_at = null where id = '" + b10 + "'; set test.open = '0'");
await q("select push_unanswered_tick()"); R("m7", "영업시간이 아니면 다시 알림을 건너뛰어요", (await calls()).length === 0); await db.exec("set test.open = '1'");

// 5. 서비스 워커 (가짜 환경에서 그대로 실행)
const swSrc = fs.readFileSync(path.join(ROOT, "owner-sw.js"), "utf8"); const H = {}, shown = [], opened = [], nav = [], focused = [];
const sandbox = { self: { addEventListener: (t, f) => (H[t] = f), skipWaiting() {}, clients: { claim() {}, matchAll: async () => wins, openWindow: async u => opened.push(u) }, registration: { showNotification: async (t, o) => shown.push({ t, o }) }, location: { origin: "https://www.uncleday.com" } }, URL, JSON, Promise };
let wins = []; vm.createContext(sandbox); vm.runInContext(swSrc, sandbox);
const fire = async (t, ev) => { let p; ev.waitUntil = x => (p = x); H[t](ev); await p; };
R("w0", "서비스 워커가 push · notificationclick 을 등록해요", typeof H.push === "function" && typeof H.notificationclick === "function");
await fire("push", { data: { json: () => ({ title: "T · UD-1", body: "B", tag: "UD-1:new", url: "https://www.uncleday.com/partner.html?v=2#tok" }) } });
R("w1", "push → 알림을 띄워요 (tag · 주소 · 아이콘)", shown.length === 1 && shown[0].t === "T · UD-1" && shown[0].o.tag === "UD-1:new" && shown[0].o.data.url.endsWith("#tok") && /owner-192/.test(shown[0].o.icon));
await fire("push", { data: { json: () => ({ title: "x", url: "https://evil.example/x" }) } }); R("w2", "엉클데이가 아닌 주소는 무시해요", shown[1].o.data.url === "/owner.html?app=1");
await fire("push", { data: { json: () => { throw new Error("bad"); }, text: () => "plain" } }); R("w3", "글이 깨져도 알림은 떠요", shown.length === 3);
let closed = 0; wins = []; await fire("notificationclick", { notification: { close() { closed++; }, data: { url: "https://www.uncleday.com/partner.html#tok" } } });
R("w4", "열린 창이 없으면 새 창으로 그 예약 화면을 열어요", closed === 1 && opened.length === 1 && opened[0].endsWith("#tok"));
wins = [{ url: "https://www.uncleday.com/owner.html", focus: async () => focused.push(1), navigate: async u => nav.push(u) }];
await fire("notificationclick", { notification: { close() {}, data: { url: "https://www.uncleday.com/partner.html#tok" } } });
R("w5", "열린 창이 있으면 그 창을 앞으로 가져와 이동해요", focused.length === 1 && nav.length === 1 && opened.length === 1);

const bad = rows.filter(x => !x).length; console.log(`\n${rows.length - bad} / ${rows.length} 통과${bad ? " · 실패 " + bad : ""}`); process.exit(bad ? 1 : 0);
