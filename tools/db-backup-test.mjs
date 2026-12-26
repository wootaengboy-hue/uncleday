// universe138 + tools/db-backup.mjs 시험 — 가짜 표(PGlite) + 가짜 REST 서버 (테스트 데이터만)
// 사용: PW_DIR=<pglite 가 있는 폴더> node tools/db-backup-test.mjs
import { createRequire } from "module"; import fs from "fs"; import http from "http"; import crypto from "crypto"; import { spawn } from "child_process";
const spawnSync = (cmd, args, o) => new Promise(res => { const c = spawn(cmd, args, { env: o.env }); let so = "", se = ""; c.stdout.on("data", d => so += d); c.stderr.on("data", d => se += d); c.on("close", code => res({ status: code, stdout: so, stderr: se })); });
const require = createRequire(process.env.PW_DIR + "/"); const { PGlite } = require("@electric-sql/pglite");
const db = new PGlite(); let fail = 0; const R = (n, ok, x = "") => { console.log(ok ? "OK  " : "FAIL", n, x); if (!ok) fail++; };
const TOKEN = "t".repeat(40), hash = crypto.createHash("sha256").update(TOKEN).digest("hex");
await db.exec(`create role anon; create role authenticated;
create table settings(key text primary key, value jsonb);
create table backup_keys(id int primary key default 1, token_hash text, created_at timestamptz, created_by text, last_run timestamptz, last_size int);
insert into backup_keys(id, token_hash) values (1, '${hash}');
create function backup_dump(t text) returns jsonb language sql as $$ select '{}'::jsonb $$;
create table shops(id text primary key, sort int, data jsonb);
create table bookings(id uuid primary key default gen_random_uuid(), code text);
create table chat_messages(id bigserial primary key, body text);
create table notes_nopk(a int, b text);
create table admins(email text primary key, name text, secret text, created_at timestamptz default now());
create table slack_cfg(id int primary key, hook text);
create table slack_log(id serial primary key, x text);
create table backup_u99(id int);
create table chat_mail_cfg(id int primary key, secret text);
insert into shops select 's'||g, g, '{}' from generate_series(1,45) g;
insert into bookings(code) select 'UD'||g from generate_series(1,5) g;
insert into chat_messages(body) select 'm'||g from generate_series(1,2600) g;
insert into notes_nopk select g, 'n' from generate_series(1,7) g;
insert into admins values ('a@test.example','관리자','SECRET','2026-01-01');
insert into slack_cfg values (1,'https://hooks.example/XXX'); insert into slack_log(x) select 'l' from generate_series(1,50);
insert into chat_mail_cfg values (1,'SECRET2');`);
const sql = fs.readFileSync("supabase/universe138.sql", "utf8").replace(/^notify pgrst.*$/m, "");
try { await db.exec(sql); R("실행 1", true); await db.exec(sql); R("두 번째 실행도 같음", true); } catch (e) { R("실행", false, e.message); process.exit(1); }
R("백업 표 settings.backup_u138 한 줄", (await db.query(`select count(*)::int n from settings where key='backup_u138'`)).rows[0].n === 1);
const call = async (q, ...a) => (await db.query(q, a)).rows[0];
const L = (await call(`select public.backup_tables($1) j`, TOKEN)).j;
R("표 목록: 쓸 표만", ["admins", "bookings", "chat_messages", "notes_nopk", "settings", "shops"].every(x => L.tables.includes(x)) && L.tables.length === 6, L.tables.join());
R("제외: 열쇠 · 비밀값 · 로그 · 임시 백업", ["backup_keys", "slack_cfg", "slack_log", "backup_u99", "chat_mail_cfg"].every(x => L.skipped.includes(x)), L.skipped.join());
R("제외 목록에 있지만 DB 에 없는 표를 알려 줌", L.stale_skip.includes("staff_tokens") && !L.stale_skip.includes("slack_log"));
let bad = null; try { await call(`select public.backup_tables($1)`, "x".repeat(40)); } catch (e) { bad = e.message; } R("틀린 열쇠는 거절", /backup key mismatch/.test(bad || ""));
bad = null; try { await call(`select public.backup_table($1,$2)`, TOKEN, "slack_cfg"); } catch (e) { bad = e.message; } R("제외 표는 못 받음", /not allowed/.test(bad || ""));
bad = null; try { await call(`select public.backup_table($1,$2)`, TOKEN, "shops; drop table shops"); } catch (e) { bad = e.message; } R("표 이름 끼워 넣기 거절", /not allowed/.test(bad || ""));
bad = null; try { await call(`select public.backup_table($1,'shops',0,999999)`, TOKEN); } catch (e) { bad = e.message; } R("쪽 크기 상한", /bad page/.test(bad || ""));
const p = (await call(`select public.backup_table($1,'admins') j`, TOKEN)).j;
R("admins 는 email·name·created_at 만", p.n === 1 && !("secret" in p.rows[0]) && p.rows[0].email, JSON.stringify(p.rows[0]));
const p2 = (await call(`select public.backup_table($1,'shops',40,10) j`, TOKEN)).j;
R("쪽 나누기 (시작 40 · 10줄 → 5줄)", p2.n === 5 && p2.total === 45 && p2.order === "id", JSON.stringify([p2.n, p2.total, p2.order]));
R("기본키 없으면 ctid", (await call(`select public.backup_table($1,'notes_nopk') j`, TOKEN)).j.order === "ctid");
await call(`select public.backup_done($1,123,6,'메모')`, TOKEN);
const k = await call(`select last_size, last_tables, last_note, last_run is not null r from backup_keys`);
R("backup_done 기록", k.last_size === 123 && k.last_tables === 6 && k.last_note === "메모" && k.r);
// 가짜 REST 서버로 tools/db-backup.mjs 끝까지 돌리기
let hits = 0, failOnce = 0;
const srv = http.createServer((req, res) => {
  let b = ""; req.on("data", c => b += c); req.on("end", async () => {
    const fn = req.url.split("/rpc/")[1]; const a = JSON.parse(b || "{}"); hits++;
    if (process.env.FLAKY && fn === "backup_table" && a.p_name === "bookings" && failOnce++ < 1) { res.writeHead(500); return res.end('{"code":"57014"}'); }
    try {
      const keys = { backup_tables: ["t"], backup_table: ["t", "p_name", "p_off", "p_lim"], backup_done: ["t", "p_size", "p_tables", "p_note"] }[fn];
      if (!keys) { res.writeHead(404); return res.end("{}"); }
      const r = await db.query(`select public.${fn}(${keys.map((_, i) => "$" + (i + 1)).join(",")}) j`, keys.map(x => a[x] ?? null));
      if (fn === "backup_done") { res.writeHead(204); return res.end(); }
      res.writeHead(200, { "Content-Type": "application/json" }); res.end(JSON.stringify(r.rows[0].j));
    } catch (e) { res.writeHead(400); res.end(JSON.stringify({ message: e.message })); }
  });
}).listen(0);
await new Promise(r => srv.on("listening", r));
const OUT = "작업물/시험파일/raw-test.json";
let lastOut = "";
for (const flaky of [false, true]) {
  hits = 0; failOnce = 0;
  const run = await spawnSync("node", ["tools/db-backup.mjs", OUT], { env: { ...process.env, ...(flaky ? { FLAKY: "1" } : {}), SUPA_URL: "http://127.0.0.1:" + srv.address().port, SUPA_KEY: "k", MIN_TABLES: "3", BACKUP_TOKEN: TOKEN }, encoding: "utf8" });
  lastOut = run.stdout; const o = JSON.parse(fs.readFileSync(OUT, "utf8"));
  R(`스크립트 성공 ${flaky ? "(중간에 500 한 번 → 다시 시도)" : ""}`, run.status === 0, run.stderr.slice(0, 200));
  R("  모든 줄 받음 (shops 45 · chat_messages 2600 · bookings 5 · 기본키 없는 표 7)", o.shops.length === 45 && o.chat_messages.length === 2600 && o.bookings.length === 5 && o.notes_nopk.length === 7, JSON.stringify(o.meta.counts));
  R("  비밀 표 · admins 비밀 칸 없음", !o.slack_cfg && !o.chat_mail_cfg && !o.slack_log && !("secret" in o.admins[0]) && !JSON.stringify(o).includes("SECRET"));
  R("  옛 모양(version · at · 표 이름 키)", o.version === 2 && !!o.at && Array.isArray(o.settings));
  R("  chat_messages 줄 순서 · 중복 없음", new Set(o.chat_messages.map(r => r.id)).size === 2600 && o.chat_messages[0].id === 1 && o.chat_messages[2599].id === 2600);
}
const k2 = await call(`select last_tables from backup_keys`); R("스크립트가 backup_done 호출", k2.last_tables === 6);
R("backup_done 빈 응답(204)에도 경고 없음", !/backup_done\) 실패/.test(lastOut), lastOut.slice(-300));
// universe138 전에는 예전 방식으로
const srv2 = http.createServer((req, res) => { res.writeHead(req.url.includes("backup_dump") ? 200 : 404, { "Content-Type": "application/json" }); res.end(req.url.includes("backup_dump") ? '{"version":1,"shops":[]}' : "{}"); }).listen(0);
await new Promise(r => srv2.on("listening", r));
const run2 = await spawnSync("node", ["tools/db-backup.mjs", OUT], { env: { ...process.env, SUPA_URL: "http://127.0.0.1:" + srv2.address().port, SUPA_KEY: "k", MIN_TABLES: "3", BACKUP_TOKEN: TOKEN }, encoding: "utf8" });
R("함수가 아직 없으면 예전 방식 + 경고", run2.status === 0 && /backup_tables 함수가 아직 없어요/.test(run2.stdout) && JSON.parse(fs.readFileSync(OUT, "utf8")).version === 1);
srv.close(); srv2.close(); fs.rmSync(OUT, { force: true });
console.log(fail ? `FAILED ${fail}` : "ALL PASS"); process.exit(fail ? 1 : 0);
