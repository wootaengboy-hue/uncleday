/* 🗜️ 큰 사진 다시 줄이기 (사진 검수 화면)
   - 손님 화면에 쓰는 우리 저장소 JPG 중 250KB가 넘는 것을 긴 변 1200px 로 다시 만들어요.
   - 새 파일로 올리고 주소만 바꿔요. 원래 파일은 지우지 않아서 '되돌리기'가 돼요. */
const BIG = { list: [], done: false, busy: "", log: null };
const BIG_MIN = 250 * 1024, BIG_MAX = 1200, BIG_Q = 0.78, BIG_KEY = "img_shrink_log";
const bigOurs = u => typeof u === "string" && u.startsWith(SUPA.url + "/storage/v1/object/public/images/") && /\.jpe?g$/i.test(u);
const bigKB = n => Math.round(n / 1024).toLocaleString() + "KB";

// 객체 안의 모든 글자 칸을 돌면서 사진 주소를 찾거나 바꿔요
function bigWalk(o, fn) {
  if (!o || typeof o !== "object") return 0;
  let n = 0;
  for (const k of Object.keys(o)) {
    if (typeof o[k] === "string") { const v = fn(o[k]); if (v !== o[k]) { o[k] = v; n++; } }
    else n += bigWalk(o[k], fn);
  }
  return n;
}
function bigUrls() {
  const set = new Set();
  const see = v => { if (bigOurs(v)) set.add(v); return v; };
  shops.forEach(s => bigWalk(s, see));
  (MQ.list || []).forEach(m => see(m.work_url));
  return [...set];
}
async function bigLoadLog() {
  const r = await sb.from("settings").select("value").eq("key", BIG_KEY).maybeSingle();
  if (r.error) throw r.error;
  return (r.data && r.data.value) || [];
}
async function bigSaveLog(log) {
  const r = await sb.from("settings").upsert({ key: BIG_KEY, value: log });
  if (r.error) throw r.error;
}
// 주소 하나를 업체 정보와 사진 검수 기록에서 모두 바꿔요
async function bigSwap(from, to) {
  for (const s of shops) {
    const before = JSON.stringify(s);
    if (!bigWalk(s, v => v === from ? to : v)) continue;
    try { await dbSaveShop(s); }
    catch (e) { const old = JSON.parse(before); Object.keys(old).forEach(k => s[k] = old[k]); throw e; }
  }
  for (const m of MQ.list || []) {
    const patch = {};
    if (m.work_url === from) patch.work_url = to;
    if (m.orig_url === from) patch.orig_url = to;
    if (!Object.keys(patch).length) continue;
    const r = await sb.from("shop_media").update(patch).eq("id", m.id);
    if (r.error) throw r.error;
    Object.assign(m, patch);
  }
}
async function bigScan() {
  BIG.busy = "살펴보는 중…"; BIG.list = []; mqDraw();
  try {
    BIG.log = await bigLoadLog(); await ensureShopsFull();
    const urls = bigUrls(); let i = 0;
    for (const u of urls) {
      const r = await fetch(u, { method: "HEAD" }).catch(() => null);
      const size = r && r.ok ? +r.headers.get("content-length") || 0 : 0;
      if (size > BIG_MIN) BIG.list.push({ url: u, size });
      if (++i % 10 === 0) { BIG.busy = `살펴보는 중… ${i}/${urls.length}`; mqDraw(); }
    }
    BIG.list.sort((a, b) => b.size - a.size); BIG.done = true;
  } catch (e) { dbErr(e, "사진 살펴보기"); }
  BIG.busy = ""; mqDraw();
}
async function bigRun() {
  let ok = 0, skip = 0, bad = 0, saved = 0, k = 0;
  const list = BIG.list.slice();
  for (const x of list) {
    BIG.busy = `줄이는 중… ${++k}/${list.length}`; mqDraw();
    try {
      const r = await fetch(x.url); if (!r.ok) throw new Error("사진을 받지 못했어요 (" + r.status + ")");
      const old = await r.blob(), small = await shrink(old, BIG_MAX, BIG_Q);
      if (small.size > old.size * 0.75) { skip++; continue; }   // 25% 넘게 줄지 않으면 그대로 둬요
      const nu = await mqPut(small, x.url.split("/images/")[1].split("/").slice(0, -1).concat(`small-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}.jpg`).join("/"));
      // 바꾸기 전에 기록부터 남겨요 (중간에 끊겨도 되돌릴 수 있게)
      BIG.log.push({ from: x.url, to: nu, at: new Date().toISOString(), by: ME.email });
      await bigSaveLog(BIG.log);
      await bigSwap(x.url, nu);
      ok++; saved += old.size - small.size;
    } catch (e) { bad++; dbErr(e, "사진 줄이기"); break; }   // 문제가 생기면 멈춰요
  }
  BIG.busy = ""; BIG.done = false; BIG.list = []; mqDraw();
  toast(`사진 ${ok}장을 줄였어요 (${bigKB(saved)} 절약)${skip ? ` · ${skip}장은 더 줄지 않아 그대로` : ""}${bad ? " · 오류가 나서 멈췄어요" : ""}`, 6000);
}
async function bigUndo() {
  let n = 0;
  BIG.busy = "되돌리는 중…"; mqDraw();
  try {
    while (BIG.log.length) {
      const e = BIG.log[BIG.log.length - 1];
      await bigSwap(e.to, e.from);
      BIG.log.pop(); await bigSaveLog(BIG.log); n++;
    }
  } catch (e) { dbErr(e, "되돌리기"); }
  BIG.busy = ""; BIG.done = false; mqDraw();
  toast(`사진 ${n}장을 원래대로 돌렸어요`);
}
function bigImgBox() {
  if (typeof IS_FIELD === "function" && IS_FIELD()) return "";
  const n = BIG.list.length, total = BIG.list.reduce((a, x) => a + x.size, 0), undo = (BIG.log || []).length;
  const text = !BIG.done ? "250KB가 넘는 업체 사진을 긴 변 1200px 로 다시 만들어 손님 화면을 빠르게 해요. 원래 파일은 남아서 되돌릴 수 있어요."
    : n ? `${n}장이 커요 (모두 ${bigKB(total)} · 가장 큰 것 ${bigKB(BIG.list[0].size)})` : "250KB가 넘는 사진이 없어요 👍";
  const btn = BIG.busy ? `<button class="btn sm" disabled>${esc(BIG.busy)}</button>`
    : (n ? `<button class="btn sm main" id="bigRun">🗜️ ${n}장 다시 줄이기</button>` : `<button class="btn sm" id="bigScan">🔍 큰 사진 찾아보기</button>`)
      + (BIG.done && undo ? ` <button class="btn sm" id="bigUndo">↩ 줄인 사진 ${undo}장 되돌리기</button>` : "");
  return `<div class="mq-ext mq-cut"><b>🗜️ 큰 사진 다시 줄이기</b> <small>${text}</small>${btn}</div>`;
}
function bigImgBind(el) {
  const on = (id, f) => { const b = el.querySelector(id); if (b) b.onclick = f; };
  on("#bigScan", bigScan);
  on("#bigRun", () => confirmBox(`큰 사진 ${BIG.list.length}장을 다시 줄일까요?`, bigRun, "새 파일로 올리고 주소만 바꿔요. 원래 파일은 지우지 않아요. 끝날 때까지 이 화면을 닫지 마세요.", "줄이기", false));
  on("#bigUndo", () => confirmBox(`줄인 사진 ${BIG.log.length}장을 원래대로 돌릴까요?`, bigUndo, "", "되돌리기", false));
}
