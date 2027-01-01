/* 🌐 다국어 번역 — 포털 안 (#ptI18n)
 * 손님 사이트의 일본어 · 중국어(간체/번체) · 러시아어 · 프랑스어 · 독일어 · 스페인어 · 힌디어 · 태국어 · 인도네시아어를
 * AI(Claude · Edge Function 'i18n-tr')로 번역해서 Supabase 'i18n_tr' 표에 저장해요 (SQL universe33).
 *  - 화면 문구(i18n.js) · 사이트 글(data.js: 지역 · 카테고리 · 배너 · 이용 방법 · FAQ) · 게시된 업체 내용
 *  - 원문이 바뀐 것만 다시 번역해요 (src_hash 비교) → 업체 정보를 고친 뒤 [빠진 번역 모두 만들기]만 누르면 돼요
 *  - 한국어 · 영어 · 베트남어는 직접 번역한 그대로 (여기서 안 건드려요)
 */
const I18N_ADM = { rows: null, err: "", busy: false, stop: false, log: [], done: 0, total: 0, src: null, plan: null, halt: "", calls: 0, conc: 4, cap: 60, scope: "pub" };
// 번역 범위: cert = 엉클 인증 업체(best)만 · pub = 공개 업체 전체(기본) · all = 비공개 · 초안 · 미입점 포함
const I18N_SCOPES = [["cert", "엉클 인증 업체만"], ["pub", "공개 업체 전체"], ["all", "비공개 · 초안 · 미입점 포함"]];
const I18N_TARGETS = () => (typeof LANGS !== "undefined" ? LANGS : []).map(l => l.id).filter(id => !["ko", "en", "vi"].includes(id));
const i18nHash = o => { const s = JSON.stringify(o); let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36) + "-" + s.length; };
// { ko, en, vi … } 처럼 언어별 글자 묶음인지
const i18nIsLoc = o => o && typeof o === "object" && !Array.isArray(o) && (typeof o.en === "string" || typeof o.ko === "string") &&
  Object.keys(o).every(k => /^[a-z]{2}(-[A-Z]{2})?$/.test(k) && (o[k] == null || typeof o[k] === "string"));
const I18N_SKIP = /^(id|address|addr|img|imgs|photos?|gplace|map|maps?|lat|lng|url|link|phone|zalo|kakao|email|contact|price|prices|sort|best|verified|published|cat|city|icon|members)$/;
function i18nWalk(o, path, out) {
  if (i18nIsLoc(o)) { if ((o.en || o.ko || "").trim()) out[path] = { en: o.en || "", ko: o.ko || "" }; return; }
  if (Array.isArray(o)) o.forEach((x, i) => i18nWalk(x, path ? path + "." + i : String(i), out));
  else if (o && typeof o === "object") for (const [k, v] of Object.entries(o)) { if (!I18N_SKIP.test(k)) i18nWalk(v, path ? path + "." + k : k, out); }
}
// 번역할 원문 모으기
async function i18nSources() {
  // 화면 문구: 손님 사이트의 i18n.js 를 그대로 읽어 와요
  const code = await (await fetch("i18n.js?t=" + Date.now(), { cache: "no-store" })).text();
  const U = new Function("LANGS", code + "\n;return UI;")(typeof LANGS !== "undefined" ? LANGS : []);
  const ui = {};
  for (const k of new Set([...Object.keys(U.en || {}), ...Object.keys(U.ko || {})])) {
    const en = U.en[k], ko = U.ko[k];
    if (Array.isArray(en || ko)) (en || ko).forEach((_, i) => ui[k + "." + i] = { en: (en || [])[i] || "", ko: (ko || [])[i] || "" });
    else if (typeof (en ?? ko) === "string" && !/^lang_/.test(k)) ui[k] = { en: en || "", ko: ko || "" };
  }
  // 사이트 글: data.js (관리자 화면에도 같은 파일이 들어와 있어요)
  const site = {};
  const roots = { SITE, CITIES, CATEGORY_DETAIL, CATEGORIES, PLACES, STEPS, FAQ, ...(typeof SURVEY_Q !== "undefined" ? { SURVEY_Q } : {}) };   // 📋 방문 전 질문 기본 문구도
  for (const [name, root] of Object.entries(roots)) if (root) i18nWalk(root, name, site);
  ["SITE.rates"].forEach(p => Object.keys(site).filter(k => k.startsWith(p)).forEach(k => delete site[k]));
  // 업체: 공개 정보만 (비공개 메모 · 계약 정보는 안 보내요) · 비공개도 함께 읽어 두고 어디까지 보낼지는 범위(scope)로 골라요 — 기본은 공개 업체만
  const r = await fetchAll(() => sb.from("shops").select("id,data,published").order("id"));
  if (r.error) throw r.error;
  const shops = {}, meta = {};
  (r.data || []).forEach(x => { const o = {}; i18nWalk(x.data || {}, "", o); if (Object.keys(o).length) { shops[x.id] = o; meta[x.id] = { pub: x.published === true, best: !!(x.data && x.data.best) }; } });
  return { ui, site, shops, meta };
}
async function i18nLoad() {
  // 업체가 100곳을 넘으면 표가 1,000줄을 넘어요 → 한 번에 읽으면 뒤쪽 번역이 '없음'으로 보여 같은 번역을 또 보내요 (1/2 비용 급증 원인) — 끝까지 나눠 받아요
  const r = await fetchAll(() => sb.from("i18n_tr").select("key,lang,src_hash,updated_at").order("key").order("lang"));
  if (r.error) { I18N_ADM.err = /i18n_tr|42P01|PGRST20/.test((r.error.message || "") + (r.error.code || "")) ? "setup" : r.error.message; I18N_ADM.rows = []; }
  else { I18N_ADM.err = ""; I18N_ADM.rows = r.data || []; }
  if (!I18N_ADM.src) { try { I18N_ADM.src = await i18nSources(); } catch (e) { I18N_ADM.err = I18N_ADM.err || ("원문을 읽지 못했어요: " + e.message); } }
  i18nDraw();
}
// 해야 할 일 목록: [{ lang, key, items, hash, kind }]
// 범위에 드는 업체 id (meta 가 없는 옛 원문은 모두 공개로 봐요)
function i18nShopIds(scope) {
  const S = I18N_ADM.src; if (!S) return [];
  const m = S.meta || {};
  return Object.keys(S.shops).filter(id => { const x = m[id] || { pub: true, best: false }; return scope === "all" ? true : scope === "cert" ? x.pub && x.best : x.pub; });
}
function i18nJobs(onlyLang, scope) {
  const S = I18N_ADM.src; if (!S) return [];
  const ids = i18nShopIds(scope || "pub");
  const have = {}; (I18N_ADM.rows || []).forEach(r => have[r.key + "|" + r.lang] = r.src_hash);
  const jobs = [];
  for (const lang of I18N_TARGETS()) {
    if (onlyLang && lang !== onlyLang) continue;
    const add = (key, kind, items) => { const hash = i18nHash(items); if (have[key + "|" + lang] !== hash) jobs.push({ lang, key, kind, items, hash }); };
    add("ui", "ui", S.ui); add("site", "site", S.site);
    for (const id of ids) add("shop:" + id, "shop", S.shops[id]);
  }
  return jobs;
}
function i18nStatus() {
  const S = I18N_ADM.src, have = {}; (I18N_ADM.rows || []).forEach(r => have[r.key + "|" + r.lang] = r.src_hash);
  return I18N_TARGETS().map(lang => {
    const st = (key, items) => !have[key + "|" + lang] ? "none" : have[key + "|" + lang] === i18nHash(items) ? "ok" : "old";
    const shopIds = S ? i18nShopIds("pub") : [];
    return { lang, ui: S ? st("ui", S.ui) : "?", site: S ? st("site", S.site) : "?",
      shopsOk: shopIds.filter(id => st("shop:" + id, S.shops[id]) === "ok").length, shops: shopIds.length };
  });
}
async function i18nCall(lang, kind, items) {
  const { data: { session } } = await sb.auth.getSession();
  const r = await fetch(`${SUPA.url}/functions/v1/i18n-tr`, { method: "POST", headers: { "Content-Type": "application/json", apikey: SUPA.key, Authorization: "Bearer " + (session ? session.access_token : SUPA.key) }, body: JSON.stringify({ lang, kind, items }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error || j.ok === false) throw aiErr(j, r.status, "번역 실패 " + r.status);
  return j;
}
/* ===== 번역 실행 (비용 안전장치) =====
 *  - 시작 전에 '번역할 항목 · 호출 수'를 보여 주고 [시작]을 눌러야 해요 · 한 번에 정한 호출 수(기본 60)까지만 하고 다시 누르면 이어서 해요
 *  - 40개 조각마다 바로 저장해요 (i18n_tr_merge) → 중간에 멈춰도 끝난 조각은 다시 보내지 않아요
 *  - 새 항목 · 바뀐 항목만 보내요 · 다 끝나지 않은 묶음은 '최신'으로 표시하지 않아요 (빠진 항목은 다음에 다시)
 *  - 한도 · 키 오류는 바로 멈추고, 혼잡 · 속도 제한은 잠깐 쉬었다 몇 번만 다시 해요
 *  - 실행 중 표시(ai_lock)는 DB 에 있어서 탭을 두 개 열어도 한 번에 하나만 돌아요 (신호가 3분 끊기면 저절로 풀려요) */
const I18N_CHUNK = 40, I18N_CAPS = [60, 150, 400], I18N_WAIT = [5000, 15000, 30000];
const i18nSleep = ms => new Promise(r => setTimeout(r, ms));
// 이미 저장된 줄(tr · item_hash)을 보고 이번에 보낼 항목만 고르기 — 옛 줄(item_hash 없음)은 '있는 항목은 그대로 최신'으로 봐요 (업체는 원문이 바뀌었으면 통째로)
function i18nNeedKeys(job, ex) {
  const keys = Object.keys(job.items);
  if (!ex) return keys;
  const tr = ex.tr || {}, ih = ex.item_hash || null;
  if (job.kind === "shop" && !ih) return keys;
  return keys.filter(k => !(k in tr) || (ih && ih[k] && ih[k] !== i18nHash(job.items[k])));
}
// 호출 한 번 (세는 곳은 여기 하나 · await 앞에서 세어 일꾼들이 같이 써요 · 다시 시도도 포함)
async function i18nCounted(lang, kind, part) {
  const A = I18N_ADM;
  if (A.calls >= A.cap) { const e = new Error(`이번에는 ${A.cap}번까지만 했어요 · 다시 눌러 이어서 해 주세요`); e.code = "cap"; throw e; }
  A.calls++;
  return i18nCall(lang, kind, part);
}
async function i18nCallRetry(lang, kind, part) {
  for (let t = 0; ; t++) {
    if (I18N_ADM.stop) throw Object.assign(new Error("멈춤"), { code: "stop" });
    try { return await i18nCounted(lang, kind, part); }
    catch (e) {
      if (e.code === "rate") I18N_ADM.conc = Math.max(1, Math.floor(I18N_ADM.conc / 2));   // 429 는 동시에 보내는 수를 반으로
      if ((e.code === "rate" || e.code === "busy") && t < I18N_WAIT.length) { await i18nSleep(I18N_WAIT[t]); continue; }
      throw e;
    }
  }
}
// 한 묶음(ui · site · 업체 하나): 필요한 항목만 40개씩 → 조각마다 저장 → 빠진 게 없을 때만 최신 표시
async function i18nRunJob(job) {
  const ex = (await sb.from("i18n_tr").select("tr,item_hash").eq("key", job.key).eq("lang", job.lang).maybeSingle()).data || null;
  const need = i18nNeedKeys(job, ex), got = new Set();
  const all = Object.keys(job.items), chunks = Math.ceil(need.length / I18N_CHUNK);
  const finish = async (hash) => { const w = await sb.rpc("i18n_tr_merge", { p_key: job.key, p_lang: job.lang, p_tr: {}, p_ih: {}, p_hash: hash, p_model: null }); if (w.error) throw w.error; };
  for (let c = 0; c < chunks; c++) {
    const ks = need.slice(c * I18N_CHUNK, (c + 1) * I18N_CHUNK), part = {}; ks.forEach(k => part[k] = job.items[k]);
    const r = await i18nCallRetry(job.lang, job.kind, part);
    const trs = {}, ihs = {};
    for (const k of ks) { const v = (r.items || {})[k]; if (v != null && v !== "") { trs[k] = v; ihs[k] = i18nHash(job.items[k]); got.add(k); } }   // 서버가 주는 missing 숫자는 믿지 않고 항목으로 직접 확인해요
    const last = c === chunks - 1, doneAll = last && got.size === need.length;
    if (Object.keys(trs).length || doneAll) {
      const w = await sb.rpc("i18n_tr_merge", { p_key: job.key, p_lang: job.lang, p_tr: trs, p_ih: ihs, p_hash: doneAll ? job.hash : null, p_model: r.model || null });
      if (w.error) throw w.error;
    }
  }
  if (!need.length) { await finish(job.hash); return; }   // 이미 다 번역돼 있던 묶음(해시만 옛 방식) — 표시만 맞춰요
  if (got.size < need.length) throw new Error(`번역이 덜 왔어요 (${got.size}/${need.length}) · 온 것은 저장했어요 · 다시 누르면 빠진 것만 해요`);
}
// 시작 전 준비: 새 SQL(universe203)이 있는지 확인하고 '실행 중' 표시를 잡아요 — 첫 유료 호출 전에
async function i18nPreflight(holder) {
  const col = await sb.from("i18n_tr").select("item_hash").limit(1);
  if (col.error) throw new Error("먼저 Supabase SQL 편집기에서 universe203.sql 을 실행해 주세요 (번역 이어서 하기용 칸이 없어요)");
  const mg = await sb.rpc("i18n_tr_merge", { p_key: "_probe", p_lang: "zz", p_tr: {}, p_ih: {}, p_hash: null, p_model: null });   // 잘못된 언어라 저장은 안 되고, 함수가 있으면 '형식 오류'로 답해요
  if (mg.error && /function|42883|PGRST202/i.test((mg.error.message || "") + (mg.error.code || ""))) throw new Error("먼저 Supabase SQL 편집기에서 universe203.sql 을 실행해 주세요 (저장 함수가 없어요)");
  const t = await sb.rpc("ai_lock_take", { p_name: "i18n", p_holder: holder, p_ttl: 180 });
  if (t.error) throw new Error(/function|42883|PGRST202/i.test((t.error.message || "") + (t.error.code || "")) ? "먼저 Supabase SQL 편집기에서 universe203.sql 을 실행해 주세요" : ("실행 표시를 잡지 못했어요: " + t.error.message));
  if (t.data !== true) throw new Error("다른 창에서 번역이 돌아가는 중이에요 · 끝난 뒤(또는 3분 뒤) 다시 눌러 주세요");
}
// 계획(미리보기): 항목 수 · 호출 수 (호출 수는 위쪽 어림 — 이미 저장된 항목은 시작할 때 빼서 실제로는 더 적어요)
function i18nPlan(onlyLang, scope) {
  scope = scope || I18N_ADM.scope || "pub";
  const jobs = i18nJobs(onlyLang, scope); let items = 0, calls = 0; const langs = new Set(), shopSet = new Set();
  jobs.forEach(j => { const n = Object.keys(j.items).length; items += n; calls += Math.ceil(n / I18N_CHUNK); langs.add(j.lang); if (j.kind === "shop") shopSet.add(j.key); });
  const counts = Object.fromEntries(I18N_SCOPES.map(([k]) => [k, i18nShopIds(k).length]));   // 범위별 업체 수 (번역할 글이 있는 업체)
  return { jobs, items, calls, langs: langs.size, onlyLang: onlyLang || "", scope, counts, shops: shopSet.size };
}
async function i18nRun() {
  const A = I18N_ADM, plan = A.plan; if (A.busy || !plan) return;
  const holder = "i18n-" + Math.random().toString(36).slice(2, 10) + "-" + Date.now().toString(36);
  A.busy = true; A.stop = false; A.halt = ""; A.log = []; A.calls = 0; A.conc = 4; A.done = 0; A.total = plan.jobs.length; A.plan = null; i18nDraw();
  let beat = null;
  try { await i18nPreflight(holder); }
  catch (e) { A.busy = false; A.halt = e.message; i18nDraw(); return; }
  beat = setInterval(async () => { const r = await sb.rpc("ai_lock_beat", { p_name: "i18n", p_holder: holder }); if (r.data === false) { A.stop = true; A.halt = "다른 창이 번역을 이어받았어요 · 여기서는 멈춰요"; } }, 60000);
  const q = plan.jobs.slice(); let fails = 0, capHit = false, sameFail = 0;
  const worker = async idx => {
    while (q.length && !A.stop && idx < A.conc) {
      const j = q.shift();
      try { await i18nRunJob(j); sameFail = 0; }
      catch (e) {
        if (e.code === "stop") { q.unshift(j); break; }
        if (e.code === "cap") { capHit = true; A.stop = true; q.unshift(j); break; }
        fails++; A.log.unshift(`✖ ${j.lang} · ${j.key}: ${e.message}`);
        if (aiStopCode(e.code)) { A.halt = e.message; A.stop = true; }
        else if ((!e.code || e.code === "other") && ++sameFail >= 3) { A.halt = "같은 오류가 세 번 나서 멈췄어요 · " + e.message; A.stop = true; }
      }
      A.done++; i18nDraw();
    }
  };
  await Promise.all([0, 1, 2, 3].map(worker));   // 처음엔 4개씩 동시에 (429 가 나면 줄어요)
  clearInterval(beat);
  await sb.rpc("ai_lock_release", { p_name: "i18n", p_holder: holder });
  A.busy = false; await i18nLoad();
  const left = i18nJobs().length;
  toast(A.halt ? "번역이 멈췄어요 · 위쪽 안내를 확인해 주세요" : capHit ? `이번에는 ${A.cap}번까지 했어요 · 남은 ${left}묶음은 다시 눌러 이어서 해 주세요` : A.stop ? "멈췄어요" : fails ? `끝났어요 · 실패 ${fails}개 (다시 누르면 빠진 것만 해요)` : "🌐 번역을 모두 만들었어요 ✅", 6000);
}
function i18nPending() { try { return I18N_ADM.src ? i18nJobs().length : 0; } catch (e) { return 0; } }
function i18nDraw() {
  const el = document.getElementById("ptI18n"); if (!el) return;
  if (!I18N_ADM.rows) { el.innerHTML = `<div class="uni-empty">불러오는 중…</div>`; i18nLoad(); return; }
  if (I18N_ADM.err === "setup") { el.innerHTML = `<div class="uni-err">다국어 번역을 쓰려면 Supabase SQL 편집기에서 <b>supabase/universe33.sql</b> 을 한 번 실행하고, Edge Function <b>i18n-tr</b> 을 만들어 주세요.</div>`; return; }
  const LN = Object.fromEntries((typeof LANGS !== "undefined" ? LANGS : []).map(l => [l.id, l]));
  const chip = s => s === "ok" ? `<span class="uni-chip ok">✓ 최신</span>` : s === "old" ? `<span class="uni-chip warn">바뀜</span>` : s === "none" ? `<span class="uni-chip">없음</span>` : "-";
  const S = I18N_ADM.src, jobs = S ? i18nJobs() : [];   // 버튼의 숫자는 기본 범위(공개 업체 전체) 기준
  el.innerHTML = `${I18N_ADM.err ? `<div class="uni-err">${esc(I18N_ADM.err)}</div>` : ""}
    <p class="hint">한국어 · 영어 · 베트남어는 직접 번역한 그대로예요. 아래 10개 언어는 AI로 번역해서 손님 사이트 위쪽 🌐 언어 목록에 나와요. 번역이 없는 글은 영어로 보여요.<br>
      원문: 화면 문구 <b>${S ? Object.keys(S.ui).length : "?"}</b>개 · 사이트 글 <b>${S ? Object.keys(S.site).length : "?"}</b>개 · 게시된 업체 <b>${S ? i18nShopIds("pub").length : "?"}</b>곳 — 업체 정보를 고치면 그 업체만 '바뀜'이 돼요.</p>
    <div class="i18n-act">
      ${I18N_ADM.busy ? `<div class="i18n-prog"><b>번역 중… ${I18N_ADM.done} / ${I18N_ADM.total}</b><i><em style="width:${Math.round(I18N_ADM.done / Math.max(1, I18N_ADM.total) * 100)}%"></em></i></div><button class="btn sm" data-i18n="stop">멈추기</button>`
        : I18N_ADM.plan ? `<div class="i18n-plan"><div class="i18n-scope"><b>번역할 업체 범위</b>${I18N_SCOPES.map(([k, t]) => `<label style="display:block;margin:4px 0"><input type="radio" name="i18nScope" data-i18n="scope" value="${k}" ${I18N_ADM.plan.scope === k ? "checked" : ""}> ${t} · <b>${I18N_ADM.plan.counts[k]}</b>곳${k === "pub" ? " (기본)" : ""}</label>`).join("")}
            ${I18N_ADM.plan.scope === "all" ? `<div class="uni-err">비공개 업체는 손님에게 보이지 않아요. 공개하기 전이라면 번역은 나중에 해도 돼요 · 호출이 크게 늘 수 있어요.</div>` : ""}</div>
            <b>번역할 항목 ${I18N_ADM.plan.items}개 × 언어 ${I18N_ADM.plan.langs}개</b> · 업체 ${I18N_ADM.plan.shops}곳 · 호출 최대 약 ${I18N_ADM.plan.calls}번${I18N_ADM.plan.onlyLang ? ` (${esc(I18N_ADM.plan.onlyLang)} 만)` : ""}
            <div class="hint">한 번에 최대 <select data-i18n="cap">${I18N_CAPS.map(n => `<option value="${n}" ${n === I18N_ADM.cap ? "selected" : ""}>${n}</option>`).join("")}</select>번까지만 해요 · 다 못 하면 다시 눌러 이어서 해요 · 이미 저장된 항목은 빼고 보내서 실제로는 더 적을 수 있어요</div>
            <button class="btn main" data-i18n="go">시작</button> <button class="btn sm" data-i18n="cancel">취소</button></div>`
        : `<button class="btn main" data-i18n="all" ${jobs.length ? "" : "disabled"}>🌐 빠진 번역 모두 만들기 (${jobs.length}묶음)</button><button class="btn sm" data-i18n="reload">↻ 다시 확인</button>`}
    </div>
    ${I18N_ADM.halt ? `<div class="uni-err">${esc(I18N_ADM.halt)}</div>` : ""}
    <p class="hint">[시작]을 누르기 전에 번역할 항목 수와 호출 수를 보여 드려요. 한 번에 정한 호출 수까지만 하고, 다시 누르면 이어서 해요. 끝난 조각은 바로 저장돼서 다시 보내지 않아요.</p>
    <div class="i18n-tbl"><div class="th"><span>언어</span><span>화면 문구</span><span>사이트 글</span><span>업체</span><span></span></div>
      ${i18nStatus().map(s => `<div><span>${LN[s.lang] ? langFlag(LN[s.lang]) + " " + esc(LN[s.lang].label) : s.lang}</span><span>${chip(s.ui)}</span><span>${chip(s.site)}</span>
        <span><b>${s.shopsOk}</b> / ${s.shops}</span><span>${I18N_ADM.busy ? "" : `<button class="btn sm" data-i18nl="${s.lang}">이 언어만</button> <a class="btn sm" href="/?lang=${s.lang}" target="_blank" rel="noopener">보기 ↗</a>`}</span></div>`).join("")}</div>
    ${I18N_ADM.log.length ? `<details class="i18n-log" open><summary>실패 ${I18N_ADM.log.length}개</summary>${I18N_ADM.log.slice(0, 30).map(x => `<div>${esc(x)}</div>`).join("")}</details>` : ""}`;
  el.querySelectorAll('[data-i18n="all"]').forEach(b => b.onclick = () => { I18N_ADM.halt = ""; I18N_ADM.scope = "pub"; I18N_ADM.plan = i18nPlan("", "pub"); i18nDraw(); });
  el.querySelectorAll('input[data-i18n="scope"]').forEach(b => b.onchange = () => { I18N_ADM.scope = b.value; I18N_ADM.plan = i18nPlan(I18N_ADM.plan.onlyLang, b.value); i18nDraw(); });   // 범위를 바꾸면 숫자도 바뀌어요
  el.querySelectorAll('[data-i18n="go"]').forEach(b => b.onclick = () => i18nRun());
  el.querySelectorAll('[data-i18n="cancel"]').forEach(b => b.onclick = () => { I18N_ADM.plan = null; i18nDraw(); });
  el.querySelectorAll('select[data-i18n="cap"]').forEach(b => b.onchange = () => { I18N_ADM.cap = +b.value || 60; });
  el.querySelectorAll('[data-i18n="stop"]').forEach(b => b.onclick = () => { I18N_ADM.stop = true; toast("지금 하던 것까지만 하고 멈춰요"); });
  el.querySelectorAll('[data-i18n="reload"]').forEach(b => b.onclick = () => { I18N_ADM.rows = null; I18N_ADM.src = null; i18nDraw(); });
  el.querySelectorAll("[data-i18nl]").forEach(b => b.onclick = () => { I18N_ADM.halt = ""; I18N_ADM.scope = "pub"; I18N_ADM.plan = i18nPlan(b.dataset.i18nl, "pub"); i18nDraw(); });
}
