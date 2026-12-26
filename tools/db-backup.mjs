// DB 자동 백업 받기 (표를 나눠서) — .github/workflows/db-backup.yml 이 부름
// 환경: SUPA_URL · SUPA_KEY(공개 anon 키) · BACKUP_TOKEN(백업 열쇠) · 출력 파일 인자 1개
// 결과 JSON 모양은 예전과 같아요: { version, at, <표이름>: [줄…], meta: {…} } → 관리자 '되돌리기'가 그대로 열어요
// 이 파일에는 데이터 · 열쇠가 없어요. 받은 데이터는 암호화 전까지 러너 안에만 있어요.
import fs from "fs";
const URL_ = process.env.SUPA_URL, KEY = process.env.SUPA_KEY, TOK = process.env.BACKUP_TOKEN, OUT = process.argv[2] || "raw.json";
if (!URL_ || !KEY || !TOK) { console.error("::error::SUPA_URL / SUPA_KEY / BACKUP_TOKEN 이 필요해요"); process.exit(1); }
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function rpc(fn, body, tries = 3) {
  let last;
  for (let i = 1; i <= tries; i++) {
    try {
      const r = await fetch(`${URL_}/rest/v1/rpc/${fn}`, { method: "POST", headers: { apikey: KEY, "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const txt = await r.text();
      if (r.ok) return txt.trim() ? JSON.parse(txt) : null;   // 값을 안 돌려주는 함수(backup_done)는 응답이 비어 있어요 (정상)
      last = { status: r.status, body: txt.slice(0, 300) };
      if (r.status === 404 || r.status === 401 || r.status === 403) break;   // 다시 해도 소용없는 오류
    } catch (e) { last = { status: 0, body: String(e.message || e) }; }
    if (i < tries) await sleep(1500 * i);
  }
  const e = new Error(`${fn} 실패 HTTP ${last.status} ${last.body}`); e.status = last.status; throw e;
}
const out = { version: 2, at: new Date().toISOString() };
const meta = { counts: {}, warnings: [] };
let list;
try { list = await rpc("backup_tables", { t: TOK }); }
catch (e) {
  if (e.status === 404) {   // universe138 를 아직 안 돌렸을 때: 예전 방식으로 받고 경고
    console.log("::warning::backup_tables 함수가 아직 없어요 (universe138 실행 전) — 예전 방식(backup_dump)으로 받아요. 일부 표는 빠져 있어요.");
    const old = await rpc("backup_dump", { t: TOK });
    fs.writeFileSync(OUT, JSON.stringify(old)); console.log("백업 크기:", fs.statSync(OUT).size, "바이트 (예전 방식)"); await sleep(300); process.exit(0);
  }
  console.error("::error::" + e.message); process.exit(1);
}
const names = list.tables || [];
if (names.length < +(process.env.MIN_TABLES || 10)) { console.error(`::error::백업할 표가 ${names.length}개뿐이에요 (너무 적음)`); process.exit(1); }
// 대조 점검: 제외한 표 · 제외 목록에만 있는 표를 알려 줘요
console.log(`백업할 표 ${names.length}개 · 제외한 표 ${(list.skipped || []).length}개: ${(list.skipped || []).join(", ")}`);
if ((list.stale_skip || []).length) { const m = "제외 목록에 있지만 DB 에 없는 표: " + list.stale_skip.join(", ") + " (이름이 바뀌었는지 확인)"; meta.warnings.push(m); console.log("::warning::" + m); }
meta.skipped = list.skipped || []; meta.stale_skip = list.stale_skip || [];
let rowsAll = 0;
for (const name of names) {
  let lim = 2000, off = 0, rows = [], total = null;
  for (;;) {
    let page;
    try { page = await rpc("backup_table", { t: TOK, p_name: name, p_off: off, p_lim: lim }); }
    catch (e) {
      if (lim > 200) { lim = Math.max(200, Math.floor(lim / 2)); console.log(`::notice::${name} 쪽 크기를 ${lim} 줄로 줄여 다시 받아요`); continue; }
      console.error(`::error::표 ${name} (시작 ${off}) 받기 실패 — ${e.message}`); process.exit(1);
    }
    total = page.total; for (const r of page.rows) rows.push(r);
    off += page.n;
    if (page.n < lim || off >= page.total) break;
    if (page.n === 0) break;
  }
  if (rows.length < total) { const m = `표 ${name}: 받은 ${rows.length}줄 < 전체 ${total}줄`; meta.warnings.push(m); console.log("::warning::" + m); }
  out[name] = rows; meta.counts[name] = rows.length; rowsAll += rows.length;
}
out.meta = meta;
const txt = JSON.stringify(out);
fs.writeFileSync(OUT, txt);
console.log(`백업 크기: ${txt.length} 글자 · 표 ${names.length}개 · ${rowsAll}줄`);
try { await rpc("backup_done", { t: TOK, p_size: Math.min(txt.length, 2147483647), p_tables: names.length, p_note: meta.warnings.join(" / ") || null }, 2); }
catch (e) { console.log("::warning::백업 기록(backup_done) 실패: " + e.message); }
